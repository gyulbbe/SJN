/**
 * The finishing steps of today's method (the model draws the fixtures too), after the backdrop is
 * back, with no AI call: the design's joints back on the faces whose joints the model moved
 * (joints.ts), walls and floor back to the render's colours (color.ts), then the white ceramics the
 * model drew much darker get their lightness back (fixture-light.ts).
 *
 * With `behind` (the render with its fixtures hidden and its regions) and `cuts` (fixture-outline.ts:
 * where the model drew its fixtures), every step uses the model's fixture outline instead of the
 * render's (docs/fixture-haze-20261116.md, F1), so no haze is left where the model drew wall, and the
 * fixture it drew (its taps included) keeps its edge. Without them, or when the model moved the
 * framing, the steps run on the render's outline as before.
 *
 * On the model's outline (docs/fixture-shadows-20261118.md, 2026-11-18) the faces are also restored
 * up to the fixtures, the backdrop and each other (joints.ts OUTLINE_RIMS), so the model's contact
 * shadows, the white it left by the backdrop and its lines along the corners do not stay as outlines;
 * then the ceramics' edges are mixed again over the finished wall (fixture-edge.ts) and their shading
 * narrowed toward the render's (fixture-body.ts).
 *
 * Since 2026-11-20 (docs/fixture-shape-20261120.md, fixture-shape.ts) a thin piece the model drew
 * sticking up out of a fixture (an invented tap) leaves its cut-out (T1), and a ceramic the model drew
 * as metal (a thin side-on basin drawn as a towel bar) goes back as the render's fixture: the steps run
 * again without its cut-out and the render's pixels go on, in the model's light (P1). Since 2026-11-21
 * (docs/photo-shape-20261121.md, T2) a shorter or wider tap the model drew on a basin leaves it too,
 * with its stem down to the basin's rim.
 *
 * Since 2026-11-21 (docs/wall-glare-20261121.md) the joints step takes the walls' light from `soft`
 * (the room drawn with less gloss) and cuts the glow left on a glossy wall (joints.ts).
 */
import {
  framing,
  projectCapture,
  projectMask,
  reviewResultColors,
  shiftMask,
  type ColorReview,
  type Pixels,
  type RegionMask,
} from './color';
import type { FluxInputLayout } from './contract';
import { finishFixtureBodies, type FixtureBody } from './fixture-body';
import { finishFixtureEdges, keepRimLines } from './fixture-edge';
import { restoreFixtureLightness } from './fixture-light';
import {
  ATTACHED,
  BATH_WALL_LIKE,
  CUT_PARTIAL,
  CUT_RESCUE,
  cutoutMask,
  liftSpecks,
  SPECK_DARK,
  type Cut,
  type FixtureOutline,
} from './fixture-outline';
import {
  metalCeramics,
  metalScores,
  outlineScores,
  moveBoxes,
  pasteRenderFixtures,
  recolouredCeramics,
  TAP_RISE,
  TAP_THIN,
  trimBasinTaps,
  trimCarried,
  carriedZone,
  DETACHED_CARRY,
  type CarriedExtra,
  fillPasteSpecks,
  trimProtrusions,
  type TrimmedPiece,
} from './fixture-shape';
import { finishHoses, type HoseMode } from './hose-finish';
import { OUTLINE_RIMS, restoreResultJoints, type JointRestore } from './joints';
import { placeMoved, type MovedGroup } from './moved-product';
import type { FluxFixture } from './scene-contract';

/**
 * The cut-out rescue options for cutoutMask: CUT_RESCUE unless tuning turns it off or gives its own
 * (the step-43 trial c12m5 is clipCuts and minIou without a guard).
 */
function rescueOptions(tuning: RefineTuning) {
  if (tuning.rescue === false) return {};
  if (tuning.clipCuts === undefined && tuning.minIou === undefined && tuning.rescueGuard === undefined)
    return { ...CUT_RESCUE, rescueGuard: { ...CUT_RESCUE.rescueGuard } };
  return {
    ...(tuning.clipCuts ? { clipCuts: tuning.clipCuts } : {}),
    ...(tuning.minIou !== undefined ? { minIou: tuning.minIou } : {}),
    ...(tuning.rescueGuard ? { rescueGuard: tuning.rescueGuard } : {}),
  };
}

export type CurrentRefine = {
  joints?: JointRestore;
  review: ColorReview;
  ceramics?: ReturnType<typeof restoreFixtureLightness>;
  /** The picture to show (absent when nothing changed). */
  shown?: Pixels;
  /** The model's fixture outline, when it was used. */
  outline?: FixtureOutline;
  /** The ceramics whose shading was narrowed toward the render's (on the model's outline only). */
  bodies?: FixtureBody[];
  /** The picture after the edge step (fixture-edge.ts), before the bodies step: for stage pictures. */
  edged?: Pixels;
  /** Thin pieces taken out of the cut-outs (T1). */
  trimmed?: TrimmedPiece[];
  /** tuning.carried 'carried2': where the pieces found (not taken out) lie (fixture-shape.ts trimCarried). */
  carriedZone?: Uint8Array;
  /**
   * 'carried2': the pieces the second refine took out within that zone. Not in `trimmed`, so the notice's
   * count stays the one of ad16551 (its words fit risen taps, not loose loops; backlog 46). For tests.
   */
  carriedTaken?: TrimmedPiece[];
  /** The ceramics the model drew as metal, put back as the render's (P1). */
  metal?: number[];
  /** Of those, the basins put back for the shape the model drew (S2). */
  reshaped?: number[];
  /** The fixtures the model drew beside their place, put back (moved-product.ts). */
  moved?: MovedGroup[];
  /** With `tuning.hose` on: the pixels that took the model's hose (①) and the render's (②, in groups). */
  hoses?: {
    revived: number;
    joined: number;
    gaps: number;
    plain: number;
    walls: { wallL: number; done: boolean }[];
    /** step 158 (`dark2-gN` only): the dark wall's second line turned to wall. */
    erased?: number;
    pasted?: number;
  };
};

/**
 * The walls' and floor's LIGHTNESS_BAND in today's method (backlog item 4, 2026-11-25): none, so every
 * face's mean lightness change goes back by LIGHTNESS_RETURN. With color.ts's 8 the olive brick wall
 * stayed about +10 L* lighter than the design (grey floors +8–10, white walls −4); band 0 won the
 * supervisor's blind set 6 / 0 / 0 (band 4: 4 / 0 / 2), docs/olive-light-20261125.md. The ceramics' rule
 * (fixture-light.ts) and the other methods keep LIGHTNESS_BAND.
 */
export const FACE_LIGHTNESS_BAND = 0;

/**
 * How much of the model's own light shape a restored face keeps in today's method (joints.ts
 * restoreResultJoints `lightKeep`): none since 2026-12-05 (backlog item 4-b, the user's choice B,
 * docs/olive-spot-20261205.md 7절). With RESTORE_LIGHT_KEEP's quarter the olive front wall kept a broad
 * light patch the model drew (blind set step-103: K2 > K1 > L0 on all four olive places). Only the
 * model's overall level stays, on the render's light; GLARE_LIGHT_CAP still applies. The empty-room
 * composite keeps RESTORE_LIGHT_KEEP.
 */
export const REFINE_LIGHT_KEEP = 0;

/**
 * How far the steps take the model's picture back toward the design (docs/refine-level-20261120.md);
 * every field absent keeps the app's own values.
 */
export type RefineTuning = {
  /**
   * Absent: 'b1', the app since step 180 (backlog 50, docs/basin-band-20261223.md): the ceramics put back as
   * the render's also cover the pixels the model's shift moved out of every fixture's box (fixture-shape.ts
   * pasteRenderFixtures `boxes`); before, a grey band of the model's basin stayed along the bottom. Pixels
   * left out 64,681 → 0 in 199 pasted pictures, blind sheet 23 16/0/0; no pasted bath was seen.
   * false: not (the app of 03923c3).
   */
  pasteBoxes?: false | 'b1';
  /** A restored face's share of the model's light shape (REFINE_LIGHT_KEEP). */
  lightKeep?: number;
  /**
   * Absent: 'g2' and 't1', the app since step 184 (backlog 54, 55; docs/grout-colour-20261223.md, joints.ts
   * FaceColour). `groutColour`: the design's fine colour on a restored face; before, a grout that differs from
   * its tile in colour only ended as the wall's (faces that lost over half of it 750 → 4 of 794 in 432 pictures;
   * blind sheet 25 13/0/3). `lightTint`: the design's broad colour in place of the model's, whose reflections
   * left bluish blotches (faces with one 449 → 10 of 1,728; blind sheet 26 11/0/1). Left: faint ones on ten
   * beige walls. Both false: the app of 9d69167.
   */
  groutColour?: 'g2' | false;
  lightTint?: 't1' | false;
  /** A restored face's share of the model's own fine detail (joints.ts restoreJoints, 0). */
  aiDetail?: number;
  /**
   * A render fixture pixel no box holds takes its fixture from the boxes moved by the model's shift
   * (fixture-outline.ts `movedFixtures`); default on (2026-11-24), false: off.
   */
  moveBoxes?: boolean;
  /**
   * Trial only (backlog 49, 52, 53; docs/real-scenes-20261223.md 5절): these places take the fixtures' boxes
   * moved by the model's shift, as the mask they read is. Absent: none, the app.
   */
  boxesAt?: readonly BoxPlace[];
  /**
   * Faces the model painted with another tile (joints.ts FarFaces, R2 of docs/band-wall-20261224.md). Absent: on
   * (the app since step 190); false: off. With `movedProducts: false` too: the app of 115b651, byte for byte.
   */
  farFaces?: false;
  /** A fixture the model drew beside its place (moved-product.ts, M1s). Absent: on (step 190); false: off. */
  movedProducts?: false;
  /** Pieces of these fixtures this near the model's wall colour are wall (fixture-outline.ts BATH_WALL_LIKE; false: off). */
  wallLike?: { kinds: readonly FluxFixture['kind'][]; near: number } | false;
  /** The least a ceramic's shading below and above its median is narrowed to (fixture-body.ts). */
  bodyDark?: number;
  bodyBright?: number;
  /** How much of a darker ceramic median is raised to the render's (fixture-body.ts, 1). */
  bodyRaise?: number;
  /** How much of the lightness the walls' rule gives back a ceramic gets (fixture-light.ts, 1). */
  ceramicShare?: number;
  /** The lumps of a restored face's finished broad light, at most (joints.ts GLARE_LIGHT_CAP; Infinity: none). */
  lightCap?: number;
  /** How far the render's detail may lighten a restored face's light, at most (joints.ts DETAIL_MAX). */
  detailMax?: number;
  /** The walls' and floor's lightness band instead of FACE_LIGHTNESS_BAND (8: color.ts LIGHTNESS_BAND, before 2026-11-25). */
  lightnessBand?: number;
  /** Off: no rescue of a cut-out that fails MIN_IOU (before 2026-11-26). Absent: CUT_RESCUE. */
  rescue?: false;
  /** Trial (item 10): clip each cut-out to this many px around the render's own fixture before scoring it (fixture-outline.ts). */
  clipCuts?: number;
  /** Trial (item 10): the cut-outs' overlap threshold instead of MIN_IOU (fixture-outline.ts). */
  minIou?: number;
  /** Trial (item 10, step 44): checks a rescued (clipped) cut-out must also pass (fixture-outline.ts). */
  rescueGuard?: { recall: number; top: number; ratio: number };
  /**
   * A ceramic whose cut-outs all fail keeps the render outline plus its cut-out within `clip` px
   * (fixture-outline.ts `partial`). Absent: CUT_PARTIAL (the app since step 110); false: off (before).
   */
  partial?: { clip: number; ratio: number } | false;
  /**
   * docs/photo-shape-20261121.md (S2): a basin whose outline score (fixture-shape.ts outlineScores)
   * is under this goes back as the render's, as P1 does. `shapeFallback`: also when its cut-out was
   * not used (the render's outline). Absent: BASIN_RESHAPE (the app since item 7, 2026-12-03);
   * `shapeBelow: false`: none (the app before).
   */
  shapeBelow?: number | false;
  shapeFallback?: boolean;
  /** Absent: PASTE_E12 on the basins C2 puts back (the app since step 126); false: the paste before. */
  paste?: false;
  /**
   * Absent: K1 on a used cut-out's rim (open issue 9-b, docs/edge-line-20261206.md; the app since step
   * 129): rim pixels that ended far darker go back to the colour stage (fixture-edge.ts keepRimLines).
   * false: the rim before.
   */
  edgeLine?: false;
  /**
   * docs/photo-shape-20261121.md (T2): taps the model drew on a basin leave its cut-out with their
   * stem (fixture-shape.ts trimBasinTaps); absent: TAP_RISE / TAP_THIN, false: T1 only.
   */
  taps?: { rise: number; thin: number } | false;
  /**
   * Item 6-a (docs/attached-object-20261205.md): dark pieces a used cut-out adds outside the render
   * fixtures, beside a toilet, stay wall. Absent: ATTACHED (the app since step 117); false: off (before).
   */
  attached?: false;
  /**
   * Open issue 6-a (D1n, docs/remain-ideas-20261207.md 8·9절): lone fixture pixels on a wall whose ring
   * is this much darker than the wall go back to the wall (fixture-outline.ts liftSpecks). Absent:
   * SPECK_DARK (the app since step 145); false: off (before).
   */
  specks?: { dark: number } | false;
  /**
   * Open issue 9-a (docs/limits-ideas-20261206.md 9절): a basin whose cut-out added nothing goes back as
   * the render's with PASTE_E12 (EMPTY_CUT_BASIN). Absent: on (the app since step 134); false: off (before).
   */
  emptyCutPaste?: false;
  /**
   * Open issue 2-d (docs/limits-ideas-20261206.md 9절): the dark points along a pasted basin's underside
   * are filled (fixture-shape.ts fillPasteSpecks). Absent: on (the app since step 134); false: off (before).
   */
  pasteSpeck?: false;
  /**
   * Shower hoses after every other step (hose-finish.ts, docs/hose-3d-20261208.md 8–35절, steps 146–178).
   * Absent: 'body4', the app since step 182 (shower-body.ts, docs/shower-body-20261223.md): 'paste5' below, plus a
   * standard shower that lost a thick part (head, handle, mixer) pasted whole from the render, and the model's
   * leftovers within 24 px turned to wall, the design's grout kept. Pictures with under half of the thick parts
   * shown 152 → 0 of 218; blind sheets 24 ('body3' against the app 16/0/0) and 24b ('body4' against 'body3'
   * 4/1/3). Left (4.1절): a shower whose every part shows a little over half stays, the model's dark dots where
   * the render's part is as the wall behind it, its faint shadows. Photo showers are byte for byte 'paste5'.
   * 'paste5', the app of a2e4f42 (step 178): 'paste3' below, plus the pixels of another fixture beside the shower
   * (a basin in its box) put back to what they were before the hose step (34절: painted px on basins 1,329 → 5 in
   * 368 pictures; blind sheet 22 15/0/1). Left: where the hose runs right behind a basin's tap of a like colour, a
   * part of the hose is taken for the basin. Pictures whose shower's box meets no other fixture are byte for byte
   * 'paste3'. 'paste3-o3' is 'paste5'; 'paste3-o1' / 'o2' were not picked (o1 also puts some of the hose back) and
   * stay for tests.
   * 'paste3', the app of d5b63f7 (step 172): 'paste2' below, plus on a light-wall photo shower the dark 1–6 px
   * dots left on the wall around it (most of them the model's round-mixer edge revived by ①) filled with the
   * median colour of the wall within 2 px (w3, 30절: wall dots 326 → 15 px on the tuning set, blotches 0; blind
   * sheet 19 9/0/1). Pictures with no light-wall photo shower are byte for byte 'paste2'. 'paste3-w3' is
   * 'paste3'; 'paste3-t1' / 't2' / 'r1' / 'w1' / 'w2' / 'w4' failed the number criteria (29.2, 30.2) and stay for
   * tests.
   * 'paste2', the app of d51350d (step 169): 'paste' below, plus on a light-wall photo shower (L* 55 or more,
   * grey side walls of L* 56–57 too) the model's drawing over the render photo pasted from the render (e1, d3 on
   * light walls) and the dark pieces 1–3 px around the render photo turned to wall after l1 (e2, l3 after l1).
   * Tuning set 75 (27절): drawn over 2251 → 0, double rims 484 → 468, fixed-definition blotch 0 %; blind sheet
   * 17 6/0/0 (the 3D input's lever mixer back instead of the model's round discs). Pictures with no light-wall
   * photo shower are byte for byte 'paste'. 'paste2-e1' / 'paste2-e2' are each alone; 'paste2-c2',
   * 'paste2-c2b' and 'paste2-full' (dark-spot fill, 35) were dropped on the supervisor's picture verdict (27.5)
   * and stay for tests.
   * 'paste', the app of 263a9dc (step 167): 'photo-tap' below, plus on a dark-wall photo shower the pasted
   * render pixels' a*, b* moved to the model's chrome around them, L* kept (k3, 25절: the warm photo beside the
   * cool AI chrome looked brown; black side walls ΔC_ai 23.1 → 3.6, other walls not more, rims, white spots
   * and photo hose shown unchanged; blind sheet 16 4/0/5). c1–c3 (grain, 35) and k1, k2 dropped (25.2), kept
   * for tests as 'paste-c1' … 'paste-k2'; 'paste-k3' is 'paste'. Pictures with no dark-wall photo shower are
   * byte for byte 'photo-tap'.
   * 'photo-tap', the app of 2767865 (step 163): 'photo-dark' below, plus on a photo shower the doubled
   * mixer fixed (22절): on a light wall (L* 55 or more) ① revives only on the render photo and its lost
   * pieces are pasted from the render (l1: dark rim 2460 → 78 px, photo hose shown 0.33 → 1.00); on a dark
   * wall the pieces the model drew over the photo far off the render's contrast are pasted from the render
   * (d3: 587 → 4 px). New scenes 162162: rim 513 → 14, drawn-over 67 → 0; blind sheet 14 10/1/5 (left: black
   * dots on a pasted mixer, a brownish pasted piece on black side walls, a dotted rim over a stone-wall
   * mixer, grey walls nearly unchanged). Pictures with no photo shower are byte for byte 'photo-dark'.
   * 'photo-dark', the app of 416f89f (step 161): 'rest-light' below, plus on a dark-wall (L* < 55) photo
   * shower the lost pieces of the render photo's hose, handset and mixer pasted whole from the render (P3;
   * the model redraws a dark-wall photo shower elsewhere, 19.0). Tuning set 20: photo hose shown 0.19 →
   * 0.99; new scenes 160160: 0.28 → 0.98, white spots and bright lines off the design unchanged, +0.34 s;
   * blind sheet 13 14/0/0 (left: the pasted photo is soft and coarse, a mixer can show twice, side walls stay
   * faint). Every other picture is byte for byte 'rest-light'.
   * 'rest-light', the app of c466bf5 (step 157): 'dark-d3s' below, plus on a light-wall standard shower the
   * model's hose ① revived 2–16 px beside a join, running its way, goes back (the second line; F1, 15–16절).
   * Tuning set 55: two lines on light walls 7185 → 1873 px, white spots off the render 56 → 33; new light
   * scenes 156156: 8577 → 3167, 71 → 49; blind sheet 11 13/1/2 (the loss: a spray's thin arm to the mixer).
   * Dark walls, photo showers and pictures with no shower are byte for byte 'dark-d3s'.
   * 'dark-d3s':
   * - On a shower whose design wall around has L* 55 or more it is 'mix-light' (step 151): the model's hose
   *   drawn beside the render's is kept and, on a standard model, the longer breaks are joined with the
   *   render's, recoloured to the model's hose (new local light-wall scenes: lost 0.704 → 0.48, hose kept
   *   along its path 0.655 → 0.987; blind sheet 8 16/0/0).
   * - Under 55 (olive, black, grey 66517) a standard model's breaks, grout across the path included, are
   *   joined with the render's own pixels (L* moved by the wall difference), unless the model drew its own
   *   hose beside the break; nothing of the model's is revived there (13.0: its bright rims made two lines).
   *   A photo shower only revives the model's pixels on the render's not brighter than its hose + 10.
   *   Tuning set 27: hose kept 0.884 → 0.997, white spots off the render shower 3 → 2; new dark scenes 19:
   *   0.883 → 0.996; blind sheet 9 10/0/6.
   * 'dark-d3s': the app of 064965c (steps 154–156); 'mix-light': the app of 07efd15 (dark walls left as the
   * refine left them); 'off': the app before 8cc9c07; 'band', 'mix', 'dark-d3' and 'grey-45' (dropped, 13.2),
   * 'rest', 'rest-f1' … 'rest-f4' (dropped, 15.6), 'dark2-g1' … 'g4' (dropped, 18.4) and 'photo-dark-p1',
   * 'p2', 'p4' (not chosen, 20.2), 'photo-tap-l2', 'photo-tap-d1', 'photo-tap-d2' (dropped, 22.2) and
   * 'photo-tap-l3' (passed, not chosen, 22.2) stay for tests; 'photo-dark-p3' is 'photo-dark';
   * 'photo-tap-l1' / 'photo-tap-d3' are 'photo-tap' on one side only.
   */
  hose?: HoseMode;
  /**
   * Objects the cut-out carried along (fixture-shape.ts trimCarried; backlog 42, docs/carried-hose-20261220.md).
   * Absent: 'carried2', the app since step 174: the 'detached' picture, and only where a thin piece lies apart
   * from its fixture in a cut-out the outline used (two pixels thick or so and 15 px long, 'thin' below;
   * + CARRIED_ZONE, outside every render fixture + 3 px) the picture refined with 'thin' (a second refine, only
   * when there is such a piece). Pieces left 440 → 10 px, 0 px changed in fixture + 3, 326/328 pictures byte
   * for byte 'detached'; blind sheet 20 2/0/0 (the AI hose loop beside a toilet gone). The notice's count does
   * not take those pieces (carriedTaken).
   * 'detached', the app of ad16551 (since 2026-11-26): DETACHED_CARRY only. false: none (before); an object:
   * these rules (trials). 'thin' / 'all' / 'mask' (DETACHED_CARRY plus that trial, fixture-shape.ts
   * CarriedExtra) failed: a changed cut-out moves the face and fixture statistics (2.1절), mask 7,803 px in
   * fixture + 3; 'carried2-all' is 'carried2' with 'all' (not chosen). They stay for tests.
   */
  carried?:
    | false
    | CarriedExtra
    | 'carried2'
    | 'carried2-all'
    | 'detached'
    | {
        detached?: { near: number; min: number; side: number } | false;
        side?: { thin: number; min: number; wide: number } | false;
      };
};

/** The places that read the moved mask with the unmoved boxes. */
export const BOX_PLACES = [
  'metalScores',
  'recolouredCeramics',
  'restoreFixtureLightness',
  'finishFixtureBodies',
  'trimProtrusions',
  'trimCarried',
  'trimBasinTaps',
  'outlineScores',
] as const;
export type BoxPlace = (typeof BOX_PLACES)[number];

/** `boxesAt`: the fixtures a place gets, moved by (dx, dy) result pixels where the trial names it. */
function fixturesFor(
  input: RefineInput,
  frame: { aligned: boolean; dx: number; dy: number } | undefined,
): (place: BoxPlace) => readonly FluxFixture[] {
  const places = input.tuning?.boxesAt;
  if (!places?.length || !frame?.aligned || !(frame.dx || frame.dy)) return () => input.fixtures;
  const moved = moveBoxes(input.fixtures, frame.dx / input.raw.width, frame.dy / input.raw.height);
  return (place) => (places.includes(place) ? moved : input.fixtures);
}

type RefineInput = {
  /** The model's picture, its backdrop restored. */
  raw: Pixels;
  capture: Pixels;
  mask: RegionMask;
  layout: FluxInputLayout;
  /** The capture with widened joints (none: no joints put back). */
  joints?: Pixels;
  fixtures: readonly FluxFixture[];
  /** The capture with the fixtures hidden (their shadows kept) and its regions. */
  behind?: { image: Pixels; mask: RegionMask };
  /**
   * The capture with the fixtures hidden, drawn with less gloss (joints.ts GLARE_SOFT_ROUGHNESS): the
   * walls' light and detail come from it, without the glossy tiles' reflection of the ceiling light.
   */
  soft?: Pixels;
  cuts?: readonly Cut[];
  /**
   * The walls' region keys in a room with a region or walls of different tiles (scene.ts mixedWallKeys): only there
   * does a painted place of a wall give no light (joints.ts FarFaces). Absent: none.
   */
  mixedWalls?: readonly string[];
  /** The model's shift when it is already known (moved-product.ts: the one of the picture as it came). */
  frame?: ReturnType<typeof framing>;
  /** The fixtures put back to their place (moved-product.ts; fixture-outline.ts `placed`). */
  placed?: ReadonlySet<number>;
  tuning?: RefineTuning;
};

/**
 * A basin the model redrew as another shape goes back as the render's (S2, 11-21 a trial; the app since
 * item 7, 2026-12-03, docs/basin-photo-20261203.md): its outline score under 0.85, also when its cut-out
 * was not used. The 11-21 trial's 0.92 / 0.88 changed most basins and read as pasted in; 0.85 takes only
 * the strongly redrawn ones (a round pedestal for an angled stand, invented taps): blind 8 / 0 / 0.
 */
export const BASIN_RESHAPE = { below: 0.85, fallback: true } as const;

/**
 * A basin whose cut-out was not used and whose partial outline (CUT_PARTIAL) is at most `ratio` of the
 * render's, so the render's outline is all the steps had, goes back as the render's with PASTE_E12, as C2
 * puts back a redrawn basin (open issue 9-a, F9, docs/limits-ideas-20261206.md; the app since step 134).
 * Before, such a thin basin kept the model's own blurred basin inside the render's outline (haze, another
 * shape); on a photo-product basin it kept the photo's panel. Blind step 133: better 9 / same 0 / worse 0.
 * Only when no other ceramic went back, so the other fixtures stay as they were.
 */
export const EMPTY_CUT_BASIN = { ratio: 1.05 } as const;

export function refineCurrentResult(input: RefineInput): CurrentRefine {
  if (input.tuning?.movedProducts === false || !input.cuts?.length || !input.behind)
    return refineCarried(input);
  const { raw, capture, layout } = input;
  const frame = framing(projectCapture(capture, layout, raw), raw);
  const { input: put, groups } = placeMoved(input, frame);
  const placed = new Set(groups.flatMap((g) => g.fixtures));
  return groups.length
    ? { ...refineCarried({ ...put, frame, placed }), moved: groups }
    : refineCarried({ ...input, frame });
}

function refineCarried(input: RefineInput): CurrentRefine {
  const refined = refineWithHoses(input);
  const carried = input.tuning?.carried ?? 'carried2';
  if ((carried !== 'carried2' && carried !== 'carried2-all') || !refined.carriedZone || !refined.shown)
    return refined;
  // 'carried2' (2.1절): the pieces' zone takes the picture refined without them; the rest stays the app's.
  const extra = carried === 'carried2' ? 'thin' : 'all';
  const second = refineWithHoses({ ...input, tuning: { ...input.tuning, carried: extra } });
  const zone = refined.carriedZone;
  const { width, height } = refined.shown;
  if (!second.shown || second.shown.width !== width || second.shown.height !== height) return refined;
  const data = Uint8ClampedArray.from(refined.shown.data);
  for (let i = 0; i < zone.length; i++)
    if (zone[i]) data.set(second.shown.data.subarray(i * 4, i * 4 + 4), i * 4);
  const taken = (second.trimmed ?? []).filter((t) => 'why' in t && t.why === extra);
  return { ...refined, shown: { width, height, data }, ...(taken.length ? { carriedTaken: taken } : {}) };
}

function refineWithHoses(input: RefineInput): CurrentRefine {
  const refined = refineResult(input);
  const mode = input.tuning?.hose ?? 'body4';
  if (mode === 'off' || !refined.shown || !input.behind || !refined.review.framing.aligned) return refined;
  const { dx, dy } = refined.review.framing;
  const hoses = finishHoses({
    raw: input.raw,
    shown: refined.shown,
    capture: input.capture,
    behind: input.behind.image,
    mask: input.mask,
    layout: input.layout,
    fixtures: input.fixtures,
    frame: { dx, dy },
    mode,
  });
  return {
    ...refined,
    shown: hoses.image,
    hoses: {
      revived: hoses.revived,
      joined: hoses.joined,
      gaps: hoses.gaps,
      plain: hoses.plain,
      walls: hoses.walls,
      ...(hoses.erased === undefined ? {} : { erased: hoses.erased }),
      ...(hoses.pasted === undefined ? {} : { pasted: hoses.pasted }),
    },
  };
}

function refineResult(input: RefineInput): CurrentRefine {
  const ready = outlineSteps(input);
  const known =
    ready.firstOutline && ready.frame?.aligned && input.cuts
      ? knownBack(input, ready.firstOutline, ready.frame)
      : undefined;
  const once = known && refineOnce(input, ready.firstOutline!, known);
  if (once) return once;
  const first = refineSteps(input, ready);
  if (!first.outline || !first.shown || !input.cuts) return first;
  const metal = metalIn(input, first);
  // The outline without its dark specks (liftSpecks) is another one.
  const { recoloured, reshaped } =
    known && first.outline === ready.firstOutline
      ? known
      : knownBack(input, first.outline, first.review.framing);
  for (const k of recoloured) metal.add(k);
  for (const k of reshaped) metal.add(k);
  if (!metal.size) return pasteEmptyBasins(input, first);
  const again = refineSteps({ ...input, cuts: input.cuts.filter((cut) => !metal.has(cut.fixture)) });
  if (!again.shown || !again.review.framing.aligned) return first;
  return {
    ...again,
    shown: pasteBack(input, again, metal, reshaped),
    metal: [...metal],
    ...(reshaped.size ? { reshaped: [...reshaped] } : {}),
  };
}

/** The ceramics that look metal in a finished picture (P1). */
function metalIn(input: RefineInput, refined: CurrentRefine): Set<number> {
  return metalCeramics(
    metalScores({
      ...input,
      fixtures: fixturesFor(input, refined.review.framing)('metalScores'),
      shown: refined.shown!,
      colourMask: refined.outline!.colourMask,
    }),
  );
}

type KnownBack = { recoloured: Set<number>; reshaped: Set<number> };

/**
 * What goes back as the render's by the outline alone: the white ceramics the model drew in another
 * colour (black), and the basins it redrew as another shape (S2).
 */
function knownBack(
  input: RefineInput,
  outline: FixtureOutline,
  frame: { aligned: boolean; dx: number; dy: number },
): KnownBack {
  const at = fixturesFor(input, frame);
  const recoloured = recolouredCeramics({
    ...input,
    fixtures: at('recolouredCeramics'),
    colourMask: outline.colourMask,
  });
  const reshaped = new Set<number>();
  const below =
    input.tuning?.shapeBelow === false ? undefined : (input.tuning?.shapeBelow ?? BASIN_RESHAPE.below);
  const fallback = input.tuning?.shapeFallback ?? BASIN_RESHAPE.fallback;
  if (below !== undefined && frame.aligned) {
    const { width, height } = input.raw;
    const renderMask = shiftMask(
      projectMask(input.mask, input.layout, { width, height }),
      frame.dx,
      frame.dy,
    );
    const { cuts } = trimProtrusions({ cuts: input.cuts!, renderMask, fixtures: at('trimProtrusions') });
    const used = new Set(outline.verdicts.filter((v) => v.used).map((v) => v.fixture));
    for (const score of outlineScores({ cuts, renderMask, fixtures: at('outlineScores') }))
      if (score.kind === 'basin' && score.shape < below && (used.has(score.fixture) || fallback))
        reshaped.add(score.fixture);
  }
  return { recoloured, reshaped };
}

/**
 * Only the second pass, where the outline already tells what goes back as the render's (step 191:
 * about half the time of those pictures). undefined: both passes, also when the finished
 * picture shows a metal ceramic the outline did not tell of.
 */
function refineOnce(
  input: RefineInput,
  outline: FixtureOutline,
  { recoloured, reshaped }: KnownBack,
): CurrentRefine | undefined {
  if (!input.behind) return undefined;
  const back = new Set([...recoloured, ...reshaped]);
  const empty = back.size ? new Set<number>() : emptyBasins(input, outline);
  const drop = back.size ? back : empty;
  if (!drop.size) return undefined;
  const again = refineSteps({ ...input, cuts: input.cuts!.filter((cut) => !drop.has(cut.fixture)) });
  if (!again.shown || !again.outline || !again.review.framing.aligned) return undefined;
  for (const k of metalIn(input, again)) if (!drop.has(k)) return undefined;
  const marks = back.size ? reshaped : empty;
  return {
    ...again,
    shown: pasteBack(input, again, drop, marks),
    metal: [...drop],
    ...(marks.size ? { reshaped: [...marks] } : {}),
  };
}

/** EMPTY_CUT_BASIN: the basins whose cut-out added nothing. */
function emptyBasins(input: RefineInput, outline: FixtureOutline): Set<number> {
  if (input.tuning?.emptyCutPaste === false) return new Set();
  return new Set(
    outline.verdicts
      .filter(
        (v) =>
          input.fixtures[v.fixture]?.kind === 'basin' &&
          !v.used &&
          (v.partial?.ratio ?? 0) <= EMPTY_CUT_BASIN.ratio,
      )
      .map((v) => v.fixture),
  );
}

/** The empty basins (emptyBasins) go back as the render's. */
function pasteEmptyBasins(input: RefineInput, first: CurrentRefine): CurrentRefine {
  if (!first.outline || !input.cuts) return first;
  const empty = emptyBasins(input, first.outline);
  if (!empty.size) return first;
  const again = refineResult({
    ...input,
    cuts: input.cuts.filter((cut) => !empty.has(cut.fixture)),
    tuning: { ...input.tuning, emptyCutPaste: false },
  });
  if (!again.shown || !again.review.framing.aligned) return first;
  return {
    ...again,
    shown: pasteBack(input, again, empty, empty),
    metal: [...empty],
    reshaped: [...empty],
  };
}

/** The render's pixels of `metal` on `again`'s picture (pasteRenderFixtures), then PASTE_SPECK. */
function pasteBack(
  input: RefineInput,
  again: CurrentRefine,
  metal: ReadonlySet<number>,
  reshaped: ReadonlySet<number>,
): Pixels {
  const { dx, dy } = again.review.framing;
  const { tuning, ...paste } = input;
  const boxes = tuning?.pasteBoxes ?? 'b1';
  const base = { ...paste, shown: again.shown!, metal, dx, dy, reshaped, ...(boxes ? { boxes } : {}) };
  const shown = pasteRenderFixtures({ ...base, ...(tuning?.paste === false ? { old: true } : {}) });
  if (tuning?.paste === false || tuning?.pasteSpeck === false || !again.outline) return shown;
  return fillPasteSpecks({
    shown,
    before: pasteRenderFixtures({ ...base, old: true }),
    outline: again.outline.mask,
  }).image;
}

/** The first half of refineSteps: the frame, the trimmed cut-outs and the outline they give. */
function outlineSteps(input: RefineInput) {
  const { raw, capture, mask, layout, fixtures } = input;
  const tuning = input.tuning ?? {};
  const size = { width: raw.width, height: raw.height };
  const frame =
    input.frame ??
    (input.joints || input.behind ? framing(projectCapture(capture, layout, size), raw) : undefined);
  const renderMask = frame?.aligned
    ? shiftMask(projectMask(mask, layout, size), frame.dx, frame.dy)
    : undefined;
  // The fixtures' boxes moved by the model's shift, as the render mask is: a band of a moved fixture
  // outside every box otherwise belongs to no fixture and keeps the model's pixels (a grey bar behind a
  // bath the model drew lower, docs/big-fixture-edges-20261124.md). Only for pixels no box holds: moving
  // every box flips the owner where two boxes overlap (a toilet before a bath).
  const moved =
    (tuning.moveBoxes ?? true) && frame?.aligned && (frame.dx || frame.dy)
      ? moveBoxes(fixtures, frame.dx / size.width, frame.dy / size.height)
      : undefined;
  const at = fixturesFor(input, frame);
  const tapLimits = tuning.taps ?? { rise: TAP_RISE, thin: TAP_THIN };
  const taps =
    tapLimits && input.behind && input.cuts && renderMask
      ? trimBasinTaps({ cuts: input.cuts, renderMask, fixtures: at('trimBasinTaps'), ...tapLimits })
      : undefined;
  const trim =
    input.behind && input.cuts && renderMask
      ? trimProtrusions({ cuts: taps?.cuts ?? input.cuts, renderMask, fixtures: at('trimProtrusions') })
      : undefined;
  if (trim && taps?.trimmed.length) trim.trimmed.unshift(...taps.trimmed);
  const carry =
    tuning.carried === 'detached'
      ? { detached: { ...DETACHED_CARRY }, side: false as const }
      : tuning.carried === undefined || tuning.carried === 'carried2' || tuning.carried === 'carried2-all'
        ? {
            detached: { ...DETACHED_CARRY },
            side: false as const,
            extra: tuning.carried === 'carried2-all' ? ('all' as const) : ('thin' as const),
            find: true,
          }
        : typeof tuning.carried === 'string'
          ? { detached: { ...DETACHED_CARRY }, side: false as const, extra: tuning.carried }
          : tuning.carried;
  const carried =
    carry && trim && renderMask
      ? trimCarried({
          cuts: trim.cuts,
          renderMask,
          fixtures: at('trimCarried'),
          ...carry,
          ...('extra' in carry && carry.extra === 'mask' && frame
            ? { model: raw, render: shiftPixels(projectCapture(capture, layout, size), frame.dx, frame.dy) }
            : {}),
        })
      : undefined;
  if (trim && carried?.trimmed.length) trim.trimmed.push(...carried.trimmed);
  const cuts = carried?.cuts ?? trim?.cuts ?? input.cuts;
  const firstOutline =
    input.behind && cuts && frame?.aligned && renderMask
      ? cutoutMask({
          model: raw,
          renderMask,
          behindMask: shiftMask(projectMask(input.behind.mask, layout, size), frame.dx, frame.dy),
          fixtures,
          ...(moved ? { movedFixtures: moved } : {}),
          cuts,
          ...(tuning.wallLike !== false ? { wallLike: tuning.wallLike ?? BATH_WALL_LIKE } : {}),
          ...rescueOptions(tuning),
          ...(tuning.partial !== false ? { partial: tuning.partial ?? CUT_PARTIAL } : {}),
          ...(tuning.attached !== false ? { attached: ATTACHED } : {}),
          ...(input.placed ? { placed: input.placed } : {}),
        })
      : undefined;
  return { frame, renderMask, at, trim, carried, cuts, firstOutline };
}

function refineSteps(input: RefineInput, ready = outlineSteps(input)): CurrentRefine {
  const { raw, capture, mask, layout, fixtures } = input;
  const tuning = input.tuning ?? {};
  const { frame, renderMask, at, trim, carried, cuts, firstOutline } = ready;
  const jointsWith = (outline: FixtureOutline | undefined) =>
    input.joints && frame?.aligned
      ? restoreResultJoints({
          capture,
          joints: input.joints,
          mask,
          layout,
          result: raw,
          frame,
          ...(outline ? { behind: input.behind!.image, resultMask: outline.mask, rims: OUTLINE_RIMS } : {}),
          lightKeep: tuning.lightKeep ?? REFINE_LIGHT_KEEP,
          ...(tuning.aiDetail ? { aiDetail: tuning.aiDetail } : {}),
          ...(tuning.lightCap !== undefined ? { lightCap: tuning.lightCap } : {}),
          ...(tuning.detailMax !== undefined ? { detailMax: tuning.detailMax } : {}),
          ...(input.soft ? { reference: input.soft } : {}),
          ...(tuning.farFaces !== false ? { far: { keys: input.mixedWalls ?? [] } } : {}),
          colour: {
            ...(tuning.groutColour !== false ? { groutColour: tuning.groutColour ?? 'g2' } : {}),
            ...(tuning.lightTint !== false ? { lightTint: tuning.lightTint ?? 't1' } : {}),
          },
        })
      : undefined;
  const reviewWith = (outline: FixtureOutline | undefined, joints: ReturnType<typeof jointsWith>) =>
    reviewResultColors({
      capture,
      mask,
      layout,
      result: joints?.image ?? raw,
      // The same shift the joints were put back at (the search would only find it again).
      ...((joints?.image || outline) && frame ? { alignment: { dx: frame.dx, dy: frame.dy } } : {}),
      ...(outline ? { resultMask: outline.colourMask } : {}),
      lightnessBand: tuning.lightnessBand ?? FACE_LIGHTNESS_BAND,
    });
  let outline = firstOutline;
  let joints = jointsWith(outline);
  let review = reviewWith(outline, joints);
  // D1n (tuning.specks, SPECK_DARK): a lone fixture pixel whose ring the colour step left dark goes back
  // to the wall, and the joints and colour steps run again (only when there is one).
  const specks = tuning.specks ?? { dark: SPECK_DARK };
  const lifted =
    specks && outline && review.corrected ? liftSpecks(review.corrected, outline, specks.dark) : undefined;
  if (lifted) {
    outline = lifted;
    joints = jointsWith(outline);
    review = reviewWith(outline, joints);
  }
  const corrected = review.corrected ?? joints?.image;
  const ceramics = review.framing.aligned
    ? restoreFixtureLightness({
        capture,
        mask,
        layout,
        fixtures: at('restoreFixtureLightness'),
        result: corrected ?? raw,
        frame: review.framing,
        ...(outline ? { resultMask: outline.colourMask } : {}),
        ...(tuning.ceramicShare !== undefined ? { share: tuning.ceramicShare } : {}),
      })
    : undefined;
  const finished = ceramics?.image ?? corrected;
  const trimmed = {
    ...(trim?.trimmed.length ? { trimmed: trim.trimmed } : {}),
    ...carriedAt(carried?.found, outline, renderMask),
  };
  if (!outline || !finished || !cuts)
    return { joints, review, ceramics, shown: finished, ...(outline ? { outline } : {}), ...trimmed };
  const edges = finishFixtureEdges({ shown: finished, outline, cuts, fixtures });
  const bodies = finishFixtureBodies({
    result: edges.image,
    capture,
    mask,
    layout,
    fixtures: at('finishFixtureBodies'),
    resultMask: outline.colourMask,
    ...(tuning.bodyDark !== undefined ? { dark: tuning.bodyDark } : {}),
    ...(tuning.bodyBright !== undefined ? { bright: tuning.bodyBright } : {}),
    ...(tuning.bodyRaise !== undefined ? { raise: tuning.bodyRaise } : {}),
  });
  const body = bodies.image ?? edges.image;
  const kept =
    tuning.edgeLine !== false && corrected
      ? keepRimLines({ shown: body, before: corrected, outline, cuts, fixtures }).image
      : body;
  return {
    joints,
    review,
    ceramics,
    shown: kept,
    edged: edges.image,
    outline,
    bodies: bodies.fixtures,
    ...trimmed,
  };
}

/** 'carried2': the zone of the pieces found in cut-outs the outline used (none: nothing). */
function carriedAt(
  found: { fixture: number; at: number[] }[] | undefined,
  outline: FixtureOutline | undefined,
  renderMask: RegionMask | undefined,
): { carriedZone?: Uint8Array } {
  if (!found || !outline || !renderMask) return {};
  const used = new Set(outline.verdicts.filter((v) => v.used).map((v) => v.fixture));
  const pieces = found.filter((p) => used.has(p.fixture)).map((p) => p.at);
  return pieces.length ? { carriedZone: carriedZone(pieces, renderMask) } : {};
}

/** `image` moved by (dx, dy) as shiftMask moves a mask (step 173 'mask'); outside: transparent black. */
function shiftPixels(image: Pixels, dx: number, dy: number): Pixels {
  const { width, height } = image;
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y++) {
    const sy = y - dy;
    if (sy < 0 || sy >= height) continue;
    for (let x = 0; x < width; x++) {
      const sx = x - dx;
      if (sx >= 0 && sx < width)
        data.set(image.data.subarray((sy * width + sx) * 4, (sy * width + sx) * 4 + 4), (y * width + x) * 4);
    }
  }
  return { width, height, data };
}
