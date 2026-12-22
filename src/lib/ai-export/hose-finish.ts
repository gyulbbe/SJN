/**
 * Shower hoses after the refine (docs/hose-3d-20261208.md 6–14절, steps 146–154; the app runs `dark-d3s`
 * since step 154 and `mix-light` from 151 to 153, refine tuning.hose). The model draws a thin fitting (a shower rail, its hose) a pixel or three beside the render's; the
 * outline step turns the render's pixels the model drew as wall back to wall, and what it drew beside them
 * no cut-out holds, so the joints step paints wall over it too: the hose breaks up or goes (Cloudflare,
 * 9 standard scenes: 0.575 of what the model drew went back to wall; the photo shower 0.57–0.62).
 *
 * - `band` (①): in a shower's box, a pixel within HOSE_FINISH.band px of the render's fixtures that the
 *   model drew (L* more than `drawn` from its wall around), where the finished picture shows wall (within
 *   `wall`) and the design has no line within 1 px, takes the model's pixel.
 * - `mix` (① + ②): after ①, on a standard-model shower only (not a photo product's), the thin parts of the
 *   render's shower (no 7 × 7 square fits, nor 3 px around where one does: no mixer box or head) still
 *   showing wall are grouped; a group whose longer side is at least `gap` px takes the render's pixels,
 *   their colour moved to the model's hose drawn nearby, off the design's lines (a*, b* its median; L* the
 *   render's shading around the model's median L*; step 148: grout no longer counts as hose). Shorter
 *   breaks stay.
 *
 * - `mix-light` (step 150): `mix` on a shower whose design wall around (outside its grown box by
 *   `ringFrom`–`ringTo` px, wall pixels off fixtures and the design's lines, behind) has a median L* of
 *   `lightWall` or more; a shower on a darker wall is left alone (olive and black walls, where the
 *   dense or bright grout made both band and mix lose in the blind sheets 6–7).
 *
 * - step 152 (13.1): `mix-light` on a light wall, and under `lightWall`:
 *   - `dark-d3` (dropped, 13.2: a second hose beside the model's): on a standard model no ①; the thin part's pixels showing wall or within 1 px of a design line
 *     (grout the refine put back across the path) are the breaks, joined (`gap` px or longer) with the
 *     render's pixels, L* moved by the refined wall around minus the render's; on a photo shower ① only on
 *     the render's shower pixels and only where the model's L* is at most the render hose's + `darkPhotoL`.
 *   - `dark-d3s` (the app of steps 154–156, blind sheet 9 10/0/6): `dark-d3`, but a break with the model's own hose beside it (`asideFrom`–`asideTo` px,
 *     drawn, off the design's lines and the render's shower) of at least `aside` × its pixels is not joined.
 *   - `grey-45` (dropped, 13.2: white blotches on the rail): `mix-light` with the light wall at `greyWall`.
 *
 * - step 155 (15.1, trial; dropped 15.6, blind sheet 10 8/5/3): `rest-f1` … `rest-f4` are `dark-d3s` with
 *   one fix below; `rest` has those that passed the tuning set (15.2: F1 and F3; F2 left one more white spot,
 *   F4 erased only 0.05 less).
 *   - F1 (two lines): on a light wall, ①'s pixels off the render's shower lying beside a joined pixel
 *     (`besideFrom`–`besideTo` px, the offset at least `besideAngle` off the join's way, running the same way
 *     within `sameWay`) go back to the picture before ①; on a dark wall the model's hose `asideTo`+1–`besideTo`
 *     px beside a break running the same way also counts toward dark-d3s's `aside`.
 *   - F2 (coiled hose): a break whose box (grown 2 px) already shows the model's drawn hose (off the design's
 *     lines and the break) of at least `crossK` × its pixels is not joined (light and dark walls).
 *   - F3 (photo mixer rims): on a light wall a photo shower's ① keeps only the render's shower pixels.
 *   - F4 (dark-wall photo shower): after its ①, its thin part's breaks are joined as a standard model's (D3s).
 * - step 156–157 (16–17절): `rest-light`, the app of c466bf5 (step 157), is `dark-d3s` with F1's light-wall part
 *   only, on standard showers (blind sheet 10: F1 on light walls 6/1/1; on dark walls 1/2/2 and F3 1/2/0 were
 *   dropped). Two lines on light walls: tuning set 7185 → 1873 px, new scenes 156156 8577 → 3167; white spots
 *   off the render 56 → 33 and 71 → 49; hose kept unchanged; blind sheet 11 13/1/2.
 * - step 158 (18절, dropped 18.4: blind sheet 12 1/4/10): `dark2-g1` … `dark2-g4`, the dark wall's second line.
 * - steps 159–161 (19–21절): `photo-dark`, the app since step 161, is `rest-light` plus, on a dark-wall
 *   (L* < 55) photo shower, P3: the lost pieces of the render photo's thin part (judged by half the render's
 *   contrast, its soft 1 px rim not counted) pasted whole from the render, and a thick part (mixer, head)
 *   whose judged core lost more than half pasted whole (`photo-dark-p3`, the same). The model redraws a
 *   dark-wall photo shower elsewhere in its own shape (19.0: 86 % of the lost photo pixels never drawn there),
 *   so the design's hose and handset went. Tuning set 20: photo hose shown 0.19 → 0.99; new scenes 160160:
 *   0.28 → 0.98, white spots and bright lines off the design 0 = 0, blotches 0.5 % of changed, +0.34 s;
 *   blind sheet 13 14/0/0. `photo-dark-p1` (thin pieces only), `-p2` (P1 skipping a piece with the model's
 *   hose beside it) and `-p4` (P3 plus the model's traces beside to wall) were not chosen (20.2).
 *
 * Only pixels inside a shower's box (grown `grow` px) change, so a picture with no shower is the same.
 */
import {
  FIXTURE_REGION,
  labToRgb,
  projectCapture,
  projectMask,
  rgbToLab,
  shiftMask,
  type Pixels,
  type RegionMask,
} from './color';
import type { FluxInputLayout } from './contract';
import type { FluxFixture } from './scene-contract';
import { pasteShowerBody, type BodyMode } from './shower-body';

export type HoseMode =
  | 'off'
  | 'band'
  | 'mix'
  | 'mix-light'
  | 'dark-d3'
  | 'dark-d3s'
  | 'grey-45'
  | 'rest'
  | 'rest-f1'
  | 'rest-f2'
  | 'rest-f3'
  | 'rest-f4'
  | 'rest-light'
  | 'photo-dark'
  | 'dark2-g1'
  | 'dark2-g2'
  | 'dark2-g3'
  | 'dark2-g4'
  | 'photo-dark-p1'
  | 'photo-dark-p2'
  | 'photo-dark-p3'
  | 'photo-dark-p4'
  | 'photo-tap'
  | 'photo-tap-l1'
  | 'photo-tap-l2'
  | 'photo-tap-l3'
  | 'photo-tap-d1'
  | 'photo-tap-d2'
  | 'photo-tap-d3'
  | 'paste-c1'
  | 'paste-c2'
  | 'paste-c3'
  | 'paste-k1'
  | 'paste-k2'
  | 'paste-k3'
  | 'paste'
  | 'paste2-c2'
  | 'paste2-c2b'
  | 'paste2-e1'
  | 'paste2-e2'
  | 'paste2'
  | 'paste2-full'
  | 'paste3-t1'
  | 'paste3-t2'
  | 'paste3-r1'
  | 'paste3-w1'
  | 'paste3-w2'
  | 'paste3-w3'
  | 'paste3-w4'
  | 'paste3'
  | 'paste3-o1'
  | 'paste3-o2'
  | 'paste3-o3'
  | 'paste5'
  | BodyMode;

/** Written before the results (docs/hose-3d-20261208.md 8.1). */
export const HOSE_FINISH = {
  /** px the shower's box is grown by. */
  grow: 8,
  /** ①: px around the render's fixtures where the model's drawing is kept. */
  band: 3,
  /** L* from its wall around above which a pixel is drawn (the model's hose). */
  drawn: 10,
  /** L* from its wall around under which the finished picture shows wall. */
  wall: 5,
  /** L* from its wall around above which the design (behind) has a line (grout, vein). */
  line: 4,
  /** A channel difference above which capture and behind differ (the render's shower). */
  differ: 6,
  /** Half the square that marks a thick part (7 × 7), and the px around it that are thick too. */
  thin: 3,
  /** ②: the shortest break (longer side, px) joined with the render. */
  gap: 5,
  /** px around a joined pixel where the model's hose colour is taken; at least `min` pixels. */
  near: 24,
  min: 8,
  /** A shower this deep or less (mm), or one with a facing, is a photo product's. */
  photoDepthMm: 20,
  /**
   * `mix-light` (step 150, 11.1, set by the supervisor before the results): a shower whose wall around is
   * at least this L* (the design's wall, median) gets `mix`; a darker one is left as the refine left it.
   */
  lightWall: 55,
  /** The wall around a shower: px outside its grown box, from `ringFrom` to `ringTo`. */
  ringFrom: 3,
  ringTo: 10,
  /** step 152 (13.1): dark-wall photo shower, the model's L* kept up to the render hose's plus this. */
  darkPhotoL: 10,
  /** dark-d3s: the model's hose this far beside a break (px), at least `aside` × the break's pixels. */
  asideFrom: 3,
  asideTo: 8,
  aside: 0.5,
  /** grey-45: the light wall. */
  greyWall: 45,
  /** step 155 (15.1) F1: px beside a join (from, to), the offset's least angle off its way, the same way. */
  besideFrom: 2,
  besideTo: 16,
  besideAngle: Math.PI / 4,
  sameWay: Math.PI / 6,
  /** px around a pixel whose set's principal way is its local way. */
  wayReach: 5,
  /** F2: the model's hose shown in a break's box (grown 2 px), at least this × its pixels. */
  crossK: 1,
  /**
   * step 158 (18.1) dark2: the model's hose shown `secondFrom` (G3 `secondFarFrom`)–`secondTo` px beside a
   * join on a dark wall goes to wall; its pieces link pixels `secondLink` px apart; G2/G3 keep a piece within
   * `secondKeep` px of the render's fixtures or shorter than `secondMin` px; at least `secondSamples` wall
   * samples around.
   */
  secondFrom: 2,
  secondFarFrom: 9,
  secondTo: 24,
  secondLink: 3,
  secondKeep: 2,
  secondMin: 12,
  secondSamples: 8,
  /**
   * step 159 (19.1) photo-dark: a dark-wall photo shower's thin part (its 1 px rim off) is lost where the
   * picture after ① shows less than `photoKeep` of the render's contrast to its wall (render pixels under
   * `photoFlat` off their wall are not judged); P2 skips a lost piece with the model's hose shown
   * `asideFrom`–`secondTo` px beside it (the same way within `sameWay`) of at least `aside` × its pixels; P3
   * pastes a thick part whose core lost more than `photoThick`.
   */
  photoKeep: 0.5,
  photoFlat: 2,
  photoThick: 0.5,
  /**
   * step 160 (20.1) P4: the model's traces left beside a pasted piece (`besideFrom`–`besideTo` px, running
   * its way within `sameWay`, the offset at least `besideAngle` off it) go to wall by whole 8-connected
   * pieces, a piece when at least `photoTrace` of its pixels lie beside; a piece with a pixel on a fixture
   * of the 3D input, or one without `secondSamples` wall samples somewhere, stays whole.
   */
  photoTrace: 0.5,
  /**
   * step 162 (22.1) photo-tap: d1 opens the drawing apart from a dark-wall render photo by `tapOpen` px and
   * takes a piece `tapAreaFrom`–`tapAreaTo` × the nearest thick part's area touching `besideFrom`–`secondTo`
   * px off the thick part; d2 looks for the model's redrawn shower up to `tapShift` px away, used when it
   * covers at least `tapMatch` of the render photo (and more than in place); l3's ring is 1–`tapRim` px off a
   * light-wall render photo.
   */
  tapOpen: 1,
  tapAreaFrom: 0.3,
  tapAreaTo: 3,
  tapShift: 40,
  tapMatch: 0.3,
  tapRim: 3,
  /**
   * step 166 (25.1) paste-*: a dark spot is a pasted pixel more than `spotL` L* darker than the median of the
   * pasted pixels within `spotReach` px (at least `spotMin`), in 8-connected pieces of up to `spotMax` px; k3
   * takes the model's colour where it drew more than `drawn` L* off its wall over the pasted pixels, at least
   * `colourMin` of them.
   */
  spotL: 15,
  spotReach: 2,
  spotMin: 4,
  spotMax: 4,
  colourMin: 8,
  // step 168 (27.1) c2b: the rounds of c2.
  spotRounds: 3,
  // step 170 (29.0) the thick part of a render photo: deeper than `thickCore` px, grown `thickReach` px (tuning
  // set 75: the thin part lies at most 3 px deep; core 3, reach 3 covers 0 hose px and 87 % / 76 % of the rest
  // on light / dark walls).
  thickCore: 3,
  thickReach: 3,
  // step 170 (29.1) r1: the largest dark piece on the render photo's edge it fills.
  rimSpotMax: 2,
  // step 171 (30.1) w1, w3: the largest piece of ①'s pixels (w1) or of wall dots (w3).
  wallDotMax: 6,
} as const;

/** Principal way (radians, 0–π) of points, or NaN under three. */
export function principalWay(points: readonly (readonly [number, number])[]): number {
  if (points.length < 3) return NaN;
  let mx = 0,
    my = 0;
  for (const [x, y] of points) {
    mx += x;
    my += y;
  }
  mx /= points.length;
  my /= points.length;
  let sxx = 0,
    syy = 0,
    sxy = 0;
  for (const [x, y] of points) {
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
    sxy += (x - mx) * (y - my);
  }
  const a = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return a < 0 ? a + Math.PI : a;
}

/** The angle (0–π/2) between two ways. */
export function wayOff(a: number, b: number): number {
  const d = Math.abs(a - b) % Math.PI;
  return Math.min(d, Math.PI - d);
}

/** A photo product's shower (a flat picture): the grounding gives it a facing, or it is a few mm deep. */
export function isPhotoShower(fixture: FluxFixture): boolean {
  return fixture.facing !== undefined || fixture.sizeMm[2] <= HOSE_FINISH.photoDepthMm;
}

/** The pixels of `set` where no (2·half + 1)² square of `set` fits, nor `half` px around where one does. */
export function thinPart(
  set: Uint8Array,
  width: number,
  height: number,
  half = HOSE_FINISH.thin,
): Uint8Array {
  const side = half * 2 + 1;
  // A square of `set` whose top-left is (x, y): run lengths right, then down.
  const right = new Uint16Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      right[i] = set[i] ? 1 + (x + 1 < width ? right[i + 1] : 0) : 0;
    }
  const down = new Uint16Array(width * height);
  for (let x = 0; x < width; x++)
    for (let y = height - 1; y >= 0; y--) {
      const i = y * width + x;
      down[i] = right[i] >= side ? 1 + (y + 1 < height ? down[i + width] : 0) : 0;
    }
  // Thick: covered by such a square, grown `half` px.
  const reach = side - 1 + half;
  const thick = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (down[y * width + x] < side) continue;
      for (let ty = Math.max(0, y - half); ty <= Math.min(height - 1, y + reach); ty++)
        for (let tx = Math.max(0, x - half); tx <= Math.min(width - 1, x + reach); tx++)
          thick[ty * width + tx] = 1;
    }
  const out = new Uint8Array(width * height);
  for (let i = 0; i < out.length; i++) out[i] = set[i] && !thick[i] ? 1 : 0;
  return out;
}

/**
 * step 170 (29.0): how deep each `set` pixel lies: the chessboard distance to the nearest pixel outside `set`
 * (or outside the grid), 1 on its edge, 0 off it.
 */
export function insideDepth(set: Uint8Array, width: number, height: number): Uint8Array {
  const big = 255;
  const d = new Uint8Array(width * height);
  for (let i = 0; i < d.length; i++) d[i] = set[i] ? big : 0;
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= width || y >= height ? 0 : d[y * width + x]);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!d[i]) continue;
      d[i] = Math.min(d[i], at(x - 1, y) + 1, at(x - 1, y - 1) + 1, at(x, y - 1) + 1, at(x + 1, y - 1) + 1);
    }
  for (let y = height - 1; y >= 0; y--)
    for (let x = width - 1; x >= 0; x--) {
      const i = y * width + x;
      if (!d[i]) continue;
      d[i] = Math.min(d[i], at(x + 1, y) + 1, at(x + 1, y + 1) + 1, at(x, y + 1) + 1, at(x - 1, y + 1) + 1);
    }
  return d;
}

/**
 * step 170 (29.0): the thick part of a render photo (mixer body, holder): its pixels deeper than `core` px
 * (`insideDepth`), grown `reach` px (chessboard) within `set`. A thin hose lies outside it.
 */
export function thickPart(
  set: Uint8Array,
  width: number,
  height: number,
  core: number = HOSE_FINISH.thickCore,
  reach: number = HOSE_FINISH.thickReach,
): Uint8Array {
  const d = insideDepth(set, width, height);
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      if (d[y * width + x] <= core) continue;
      for (let ty = Math.max(0, y - reach); ty <= Math.min(height - 1, y + reach); ty++)
        for (let tx = Math.max(0, x - reach); tx <= Math.min(width - 1, x + reach); tx++)
          if (set[ty * width + tx]) out[ty * width + tx] = 1;
    }
  return out;
}

/** The 8-connected groups of `set` whose box's longer side is at least `min` px. */
export function longGaps(set: Uint8Array, width: number, height: number, min = HOSE_FINISH.gap): Uint8Array {
  const out = new Uint8Array(width * height);
  const seen = new Uint8Array(width * height);
  for (let s = 0; s < set.length; s++) {
    if (!set[s] || seen[s]) continue;
    const group = [s];
    seen[s] = 1;
    let x0 = width,
      y0 = height,
      x1 = -1,
      y1 = -1;
    for (let k = 0; k < group.length; k++) {
      const p = group[k];
      const x = p % width,
        y = (p / width) | 0;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx,
            ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const q = ny * width + nx;
          if (set[q] && !seen[q]) {
            seen[q] = 1;
            group.push(q);
          }
        }
    }
    if (Math.max(x1 - x0, y1 - y0) + 1 >= min) for (const p of group) out[p] = 1;
  }
  return out;
}

const median = (values: number[]) => {
  if (!values.length) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[sorted.length >> 1];
};

export type HoseFinish = {
  image: Pixels;
  /** ①: pixels that took the model's. */
  revived: number;
  /** ②: pixels that took the render's, and their groups. */
  joined: number;
  gaps: number;
  /** Of the joined pixels, those left the render's colour (fewer than `min` samples of the model's hose). */
  plain: number;
  /** Per shower (`mix-light` only): its design wall's median L* around, and whether it was finished. */
  walls: { wallL: number; done: boolean }[];
  /** step 158 (`dark2-gN`): the second line's pixels turned to wall; step 160 (`photo-dark-p4`): the traces. */
  erased?: number;
  /** step 159 (`photo-dark-pN` only): the render photo's pixels pasted. */
  pasted?: number;
  /** step 166 (`trace` only, measuring tools): the pasted pixels (picture index), in the order written. */
  pastedAt?: number[];
  /** step 171 (`trace` only, measuring tools): ①'s pixels on a light-wall photo shower (picture index). */
  revivedAt?: number[];
  /** step 166 (`paste-*` only): pixels the paste fix changed. */
  pasteFixed?: number;
  /** step 181 (`body*` only): pixels of a standard shower pasted from the render, and turned to wall. */
  body?: { pasted: number; erased: number };
};

/** Left, top, right, bottom (px, inclusive). */
export type Rect = readonly [number, number, number, number];

/**
 * step 177 (34.1): the pixels of `drawn` (where the 3D input shows a fixture) that are another fixture than a
 * shower. A pixel in another fixture's box and off every shower's box (each grown 1 px) is surely another
 * fixture, the reverse surely a shower; the pixels in both boxes go with the nearest sure one along their
 * 8-connected piece (a shower's at the same distance, and in a piece without a sure one). A step counts 1, or
 * 1 + `step(from, to)` (a whole number).
 */
export function otherFixtures(
  drawn: Uint8Array,
  width: number,
  height: number,
  showers: readonly Rect[],
  others: readonly Rect[],
  step?: (from: number, to: number) => number,
): Uint8Array {
  const kind = new Uint8Array(width * height); // 1 a shower, 2 another fixture
  const inside = (rects: readonly Rect[]) => {
    const set = new Uint8Array(width * height);
    for (const [l, t, r, b] of rects)
      for (let y = Math.max(0, t - 1); y <= Math.min(height - 1, b + 1); y++)
        for (let x = Math.max(0, l - 1); x <= Math.min(width - 1, r + 1); x++) set[y * width + x] = 1;
    return set;
  };
  const inShower = inside(showers),
    inOther = inside(others);
  const first: number[] = [],
    second: number[] = [];
  for (let i = 0; i < kind.length; i++) {
    if (!drawn[i] || inShower[i] === inOther[i]) continue;
    kind[i] = inShower[i] ? 1 : 2;
    (inShower[i] ? first : second).push(i);
  }
  // Dijkstra by whole-number cost: at[c] the pixels reached at cost c.
  const cost = new Float64Array(width * height).fill(Infinity);
  const at: number[][] = [[...first, ...second]];
  for (const i of at[0]) cost[i] = 0;
  for (let c = 0; c < at.length; c++)
    for (const i of at[c] ?? []) {
      if (cost[i] !== c) continue;
      const x = i % width,
        y = (i / width) | 0;
      for (let ty = Math.max(0, y - 1); ty <= Math.min(height - 1, y + 1); ty++)
        for (let tx = Math.max(0, x - 1); tx <= Math.min(width - 1, x + 1); tx++) {
          const k = ty * width + tx;
          if (!drawn[k] || !inShower[k] || !inOther[k]) continue;
          const reach = c + 1 + (step ? step(i, k) : 0);
          if (reach >= cost[k]) continue;
          cost[k] = reach;
          kind[k] = kind[i];
          (at[reach] ??= []).push(k);
        }
    }
  return kind.map((v) => (v === 2 ? 1 : 0));
}

/** `data` (a w × h picture) moved by the model's shift, alpha 0 where nothing lands. */
function movedBy(
  data: Uint8ClampedArray,
  { dx, dy }: { dx: number; dy: number },
  width: number,
  height: number,
): Pixels {
  const to = new Uint8ClampedArray(width * height * 4);
  for (let y = Math.max(0, dy); y < Math.min(height, height + dy); y++)
    for (let x = Math.max(0, dx); x < Math.min(width, width + dx); x++) {
      const u = ((y - dy) * width + x - dx) * 4,
        i = (y * width + x) * 4;
      to[i] = data[u];
      to[i + 1] = data[u + 1];
      to[i + 2] = data[u + 2];
      to[i + 3] = 255;
    }
  return { width, height, data: to };
}

export function finishHoses(input: {
  /** The model's picture (backdrop restored). */
  raw: Pixels;
  /** The refined picture. */
  shown: Pixels;
  capture: Pixels;
  /** The capture with the fixtures hidden. */
  behind: Pixels;
  mask: RegionMask;
  layout: FluxInputLayout;
  fixtures: readonly FluxFixture[];
  /** The model's shift: result pixel (x, y) shows render pixel (x − dx, y − dy). */
  frame: { dx: number; dy: number };
  mode: Exclude<HoseMode, 'off'>;
  /** step 166: also list the pasted pixels (`pastedAt`); the picture is the same. */
  trace?: boolean;
}): HoseFinish {
  const { raw, shown, fixtures, frame } = input;
  // `body4` (the app since step 182, docs/shower-body-20261223.md) and `body3` are `paste5`, then a standard
  // shower that lost a thick part pasted from the render (shower-body.ts).
  const bodyMode = input.mode === 'body3' || input.mode === 'body4' ? input.mode : undefined;
  const mode = bodyMode ? 'paste5' : input.mode;
  const { width: w, height: h } = shown;
  const n = w * h;
  const out = new Uint8ClampedArray(shown.data);
  const result: HoseFinish = {
    image: { width: w, height: h, data: out },
    revived: 0,
    joined: 0,
    gaps: 0,
    plain: 0,
    walls: [],
  };
  const showers = fixtures.filter((f) => f.kind === 'shower');
  if (!showers.length) return result;
  const size = { width: w, height: h };
  const projected = shiftMask(projectMask(input.mask, input.layout, size), frame.dx, frame.dy);
  const fixtureMask = projected.data;
  const isWall = (i: number) => input.mask.regions[fixtureMask[i] - 1]?.kind === 'wall';
  const render = projectCapture(input.capture, input.layout, size).data;
  const design = projectCapture(input.behind, input.layout, size).data;
  // Render pixel under result pixel i (the shift), or -1.
  const under = (i: number) => {
    const x = (i % w) - frame.dx,
      y = ((i / w) | 0) - frame.dy;
    return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1;
  };
  const lightness = (data: Uint8ClampedArray | Uint8Array, i: number) =>
    rgbToLab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2])[0];
  const Lraw = new Float32Array(n),
    Ldesign = new Float32Array(n),
    Lshown = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    Lraw[i] = lightness(raw.data, i);
    Lshown[i] = lightness(out, i);
    const u = under(i);
    Ldesign[i] = u < 0 ? NaN : lightness(design, u);
  }
  // step 155: `rest` and `rest-fN` are `dark-d3s` with some of F1–F4.
  const rest = mode === 'rest' || mode.startsWith('rest-');
  // step 158: `dark2-gN` is `rest-light` with the dark wall's second line erased (18.1).
  const dark2 = mode.startsWith('dark2-') ? (mode.slice(6) as 'g1' | 'g2' | 'g3' | 'g4') : undefined;
  // step 159: `photo-dark-pN` is `rest-light` with a dark-wall photo shower's lost pieces pasted (19.1);
  // `photo-dark` (the app since step 161) is P3 (20.2, blind sheet 13 14/0/0).
  // step 162: `photo-tap-lN` (light wall) / `-dN` (dark wall) is `photo-dark` with one fix of a photo
  // shower's doubled mixer (22.1).
  // `photo-tap` (the app since step 163) is l1 + d3, the two chosen on the tuning set (22.2; blind sheet 14
  // 10/1/5). l2, d1, d2 dropped and l3 passed but not chosen (22.2): kept for tests.
  // step 166: `paste-cN` / `paste-kN` are `photo-tap` with one fix of the pasted render photo's grain (35) or
  // colour (36) (25.1).
  // `paste` (the app since step 167) is the ones that passed the tuning set (25.2: k3 only, black side walls
  // ΔC_ai 23.1 → 3.6; blind sheet 16 4/0/5). c1, c2, c3 and k1, k2 dropped (25.2): kept for tests.
  // step 168: `paste2-*` are `paste` with one fix of a pasted mixer's dark spots (35: c2, c2b, every photo
  // shower) or of what is left on a light-wall photo shower after l1 (37: e1 drawn over pasted as d3, e2 l3
  // after l1) (27.1).
  // `paste2` (the app since step 169) is `paste` with e1 and e2 (they change no pixel in common on the tuning
  // set; 27.4: e1, e2 taken on the supervisor's picture verdict; blind sheet 17 6/0/0). `paste2-full` adds c2b:
  // c2, c2b and `paste2-full` dropped on the supervisor's picture verdict (27.5), kept for tests.
  // step 170: `paste3-*` are `paste2` with one fix of the dark spots on a pasted render photo (29.1): t1 c2 on
  // the photo's thick part only (`thickPart`, not its thin hose; 35), t2 c2b there, r1 (light walls) the 1–2 px
  // dark spots on the photo's edge from its inner pixels only (41).
  // step 171: `paste3-w*` are `paste2` with one fix of what ① left on the wall beside a light-wall photo
  // shower (41, 30.1): w1 ①'s 1–6 px pieces off the render's shower and the pasted pixels to the picture before
  // the hose step, w2 ①'s pixels 1 px off the render photo's mask, w3 the wall dots to their wall, w4 ①'s
  // pixels 1 px off the render's shower shown strongly and the pasted pixels.
  // `paste3` (the app of step 172–177, = d5b63f7) is `paste2` with w3, the one that passed the tuning set (30.2: wall dots
  // 326 → 15, blotches 0; blind sheet 19 9/0/1). w1, w2, w4 and t1, t2, r1 failed the number criteria (30.2, 29.2)
  // and stay for tests; `paste3-w3` is `paste3`.
  // step 177 (34.1, backlog 47): `paste3-o1` is `paste3` with what the hose step wrote on another fixture (a
  // basin beside the shower, `otherFixtures`) put back; `-o2` also 1 px around it. `-o3` (34.2) is `-o1` where a step
  // across an edge of the 3D input counts as longer (a hose touching the basin stays the shower's).
  // `paste5` (the app since step 178) is `-o3`: painted px on basins 1,329 → 5, blind sheet 22 15/0/1. `-o1` (it also
  // put some of the hose back) and `-o2` were not picked and stay for tests.
  const byEdge = mode === 'paste3-o3' || mode === 'paste5';
  const others = mode === 'paste3-o1' || byEdge ? 0 : mode === 'paste3-o2' ? 1 : undefined;
  const paste3 =
    mode === 'paste3' || others !== undefined
      ? 'w3'
      : mode.startsWith('paste3-')
        ? (mode.slice(7) as 't1' | 't2' | 'r1' | 'w1' | 'w2' | 'w3' | 'w4')
        : undefined;
  const wallFix =
    paste3 === 'w1' || paste3 === 'w2' || paste3 === 'w3' || paste3 === 'w4' ? paste3 : undefined;
  const paste2 =
    mode === 'paste2' || mode === 'paste2-full' || paste3
      ? paste3
        ? 'paste2'
        : mode
      : mode.startsWith('paste2-')
        ? (mode.slice(7) as 'c2' | 'c2b' | 'e1' | 'e2')
        : undefined;
  const e1 = paste2 === 'e1' || paste2 === 'paste2' || paste2 === 'paste2-full';
  const e2 = paste2 === 'e2' || paste2 === 'paste2' || paste2 === 'paste2-full';
  // c2b: c2 again on what c2 left, up to `spotRounds` rounds (27.0: what c2 leaves is the pixels beside a filled
  // spot that turn spots once it is filled).
  const spotFix: readonly ('c2' | 'c2t' | 'r1')[] =
    paste2 === 'c2'
      ? ['c2']
      : paste2 === 'c2b' || paste2 === 'paste2-full'
        ? Array(HOSE_FINISH.spotRounds).fill('c2')
        : paste3 === 't1'
          ? ['c2t']
          : paste3 === 't2'
            ? Array(HOSE_FINISH.spotRounds).fill('c2t')
            : paste3 === 'r1'
              ? ['r1']
              : [];
  const pasteFix =
    mode === 'paste' || paste2
      ? 'k3'
      : mode.startsWith('paste-')
        ? (mode.slice(6) as 'c1' | 'c2' | 'c3' | 'k1' | 'k2' | 'k3')
        : undefined;
  const tap =
    mode === 'photo-tap' || pasteFix ? 'l1d3' : mode.startsWith('photo-tap-') ? mode.slice(10) : undefined;
  const tapL = tap === 'l1d3' ? 'l1' : tap === 'l1' || tap === 'l2' || tap === 'l3' ? tap : undefined;
  const tapD = tap === 'l1d3' ? 'd3' : tap === 'd1' || tap === 'd2' || tap === 'd3' ? tap : undefined;
  const photoDark =
    mode === 'photo-dark' || tap !== undefined
      ? 'p3'
      : mode.startsWith('photo-dark-')
        ? (mode.slice(11) as 'p1' | 'p2' | 'p3' | 'p4')
        : undefined;
  // `rest`: the fixes that passed the tuning set (15.2: F1 and F3).
  const fix = (f: 'f1' | 'f2' | 'f3' | 'f4') =>
    (mode === 'rest' && (f === 'f1' || f === 'f3')) || mode === `rest-${f}`;
  // `rest-light` (step 156): F1's light-wall part only, on a standard shower (blind sheet 10: light 6/1/1,
  // dark 1/2/2, F3 1/2/0); a photo shower stays as `dark-d3s`.
  const f1Light = (shower: FluxFixture) =>
    fix('f1') ||
    ((mode === 'rest-light' || dark2 !== undefined || photoDark !== undefined) && !isPhotoShower(shower));
  const base = rest || dark2 || photoDark ? 'dark-d3s' : mode;
  const lightModes = base === 'mix-light' || base === 'dark-d3' || base === 'dark-d3s' || base === 'grey-45';
  const darkMode = base === 'dark-d3' || base === 'dark-d3s';
  // The median L* 7–15 px around (sampled every 3 px), per picture, computed once per pixel.
  const ringOf = (L: Float32Array) => {
    const cache = new Float32Array(n).fill(NaN);
    return (i: number) => {
      if (!Number.isNaN(cache[i])) return cache[i];
      const x = i % w,
        y = (i / w) | 0;
      const values: number[] = [];
      for (let dy = -15; dy <= 15; dy += 3)
        for (let dx = -15; dx <= 15; dx += 3) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) continue;
          const nx = x + dx,
            ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && !Number.isNaN(L[ny * w + nx]))
            values.push(L[ny * w + nx]);
        }
      return (cache[i] = median(values));
    };
  };
  // The wall around is read on the refined picture before ① (Lshown changes as ① writes).
  const ringRaw = ringOf(Lraw),
    ringDesign = ringOf(Ldesign),
    ringShown = ringOf(Float32Array.from(Lshown));
  const near = (x: number, y: number, r: number, test: (i: number) => boolean) => {
    for (let dy = -r; dy <= r; dy++)
      for (let dx = -r; dx <= r; dx++) {
        const nx = x + dx,
          ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h && test(ny * w + nx)) return true;
      }
    return false;
  };
  const isFixture = (i: number) => fixtureMask[i] === FIXTURE_REGION;
  const isLine = (i: number) => Math.abs(Ldesign[i] - ringDesign(i)) > HOSE_FINISH.line;
  const isDrawn = (i: number) => Math.abs(Lraw[i] - ringRaw(i)) > HOSE_FINISH.drawn;
  const showsWall = (i: number) => Math.abs(Lshown[i] - ringShown(i)) < HOSE_FINISH.wall;
  // step 155: the local way of a box-local set around (lx, ly), and a group's 8-connected members.
  const wayAt = (set: Uint8Array, bw: number, bh: number, lx: number, ly: number) => {
    const r = HOSE_FINISH.wayReach;
    const points: [number, number][] = [];
    for (let ty = Math.max(0, ly - r); ty <= Math.min(bh - 1, ly + r); ty++)
      for (let tx = Math.max(0, lx - r); tx <= Math.min(bw - 1, lx + r); tx++)
        if (set[ty * bw + tx]) points.push([tx, ty]);
    return principalWay(points);
  };
  const groupsOf = (set: Uint8Array, bw: number, bh: number) => {
    const seen = new Uint8Array(bw * bh);
    const groups: number[][] = [];
    for (let s0 = 0; s0 < set.length; s0++) {
      if (!set[s0] || seen[s0]) continue;
      const group = [s0];
      seen[s0] = 1;
      for (let g = 0; g < group.length; g++) {
        const p = group[g];
        const px = p % bw,
          py = (p / bw) | 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = px + dx,
              ny = py + dy;
            if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue;
            const q = ny * bw + nx;
            if (set[q] && !seen[q]) {
              seen[q] = 1;
              group.push(q);
            }
          }
      }
      groups.push(group);
    }
    return groups;
  };
  // F2: the model's drawn hose already shown in a break's box (grown 2 px), off the design's lines.
  const crossed = (group: number[], bw: number, bh: number, x0: number, y0: number) => {
    let lx0 = bw,
      ly0 = bh,
      lx1 = -1,
      ly1 = -1;
    const inGroup = new Set(group);
    for (const p of group) {
      lx0 = Math.min(lx0, p % bw);
      lx1 = Math.max(lx1, p % bw);
      ly0 = Math.min(ly0, (p / bw) | 0);
      ly1 = Math.max(ly1, (p / bw) | 0);
    }
    let shownHose = 0;
    for (let ty = Math.max(0, ly0 - 2); ty <= Math.min(bh - 1, ly1 + 2); ty++)
      for (let tx = Math.max(0, lx0 - 2); tx <= Math.min(bw - 1, lx1 + 2); tx++) {
        if (inGroup.has(ty * bw + tx)) continue;
        const i = (y0 + ty) * w + x0 + tx;
        if (!isDrawn(i) || Math.abs(Lshown[i] - ringShown(i)) <= HOSE_FINISH.drawn) continue;
        if (near(x0 + tx, y0 + ty, 1, isLine)) continue;
        shownHose++;
      }
    return shownHose >= HOSE_FINISH.crossK * group.length;
  };
  // The render's shower in a box (its own grid): where capture and behind differ, its thin part, and the
  // render's L* there (median).
  const renderShower = (x0: number, y0: number, x1: number, y1: number) => {
    const bw = x1 - x0 + 1,
      bh = y1 - y0 + 1;
    const local = new Uint8Array(bw * bh);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const u = under(y * w + x);
        if (u < 0) continue;
        let differs = false;
        for (let c = 0; c < 3; c++)
          if (Math.abs(render[u * 4 + c] - design[u * 4 + c]) > HOSE_FINISH.differ) differs = true;
        if (differs) local[(y - y0) * bw + (x - x0)] = 1;
      }
    const thin = thinPart(local, bw, bh);
    const renderL: number[] = [];
    for (let k = 0; k < thin.length; k++) {
      if (!thin[k]) continue;
      const u = under((y0 + ((k / bw) | 0)) * w + x0 + (k % bw));
      if (u >= 0) renderL.push(lightness(render, u));
    }
    return { bw, bh, local, thin, renderMid: median(renderL) };
  };
  // step 158 (18.1): the model's hose left beside a dark wall's join (the second line) goes to wall.
  const eraseSecond = (
    g: 'g1' | 'g2' | 'g3' | 'g4',
    x0: number,
    y0: number,
    bw: number,
    bh: number,
    local: Uint8Array,
    thin: Uint8Array,
    joinedHere: Uint8Array,
  ) => {
    if (!joinedHere.some((v) => v)) return;
    const at = (k: number) => (y0 + ((k / bw) | 0)) * w + x0 + (k % bw);
    // The picture after the joins: its L* and the median L* 7–15 px around (as 15.0 reads the final picture).
    const Lnow = new Float32Array(n).fill(NaN);
    const nowL = (i: number) => (Number.isNaN(Lnow[i]) ? (Lnow[i] = lightness(out, i)) : Lnow[i]);
    const ringNow = (i: number) => {
      const x = i % w,
        y = (i / w) | 0;
      const values: number[] = [];
      for (let dy = -15; dy <= 15; dy += 3)
        for (let dx = -15; dx <= 15; dx += 3) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) continue;
          const nx = x + dx,
            ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h) values.push(nowL(ny * w + nx));
        }
      return median(values);
    };
    // The model's hose still shown: drawn, off the design's lines by 1 px, off the render's shower and joins.
    const shownAi = new Uint8Array(bw * bh);
    for (let k = 0; k < shownAi.length; k++) {
      if (local[k] || joinedHere[k]) continue;
      const i = at(k);
      if (!isDrawn(i) || Math.abs(nowL(i) - ringNow(i)) <= HOSE_FINISH.drawn) continue;
      if (near(i % w, (i / w) | 0, 1, isLine)) continue;
      shownAi[k] = 1;
    }
    const from = g === 'g3' ? HOSE_FINISH.secondFarFrom : HOSE_FINISH.secondFrom;
    const R = HOSE_FINISH.secondTo;
    const joinWays = new Map<number, number>();
    const second = new Uint8Array(bw * bh);
    for (let k = 0; k < shownAi.length; k++) {
      if (!shownAi[k]) continue;
      const lx = k % bw,
        ly = (k / bw) | 0;
      const way = wayAt(shownAi, bw, bh, lx, ly);
      let beside = false;
      for (let ty = Math.max(0, ly - R); ty <= Math.min(bh - 1, ly + R) && !beside; ty++)
        for (let tx = Math.max(0, lx - R); tx <= Math.min(bw - 1, lx + R) && !beside; tx++) {
          const q = ty * bw + tx;
          if (!joinedHere[q]) continue;
          if (Math.max(Math.abs(tx - lx), Math.abs(ty - ly)) < from) continue;
          let joinWay = joinWays.get(q);
          if (joinWay === undefined) joinWays.set(q, (joinWay = wayAt(joinedHere, bw, bh, tx, ty)));
          if (!Number.isNaN(joinWay) && !Number.isNaN(way) && wayOff(joinWay, way) > HOSE_FINISH.sameWay)
            continue;
          if (
            !Number.isNaN(joinWay) &&
            wayOff(joinWay, Math.atan2(ly - ty, lx - tx)) < HOSE_FINISH.besideAngle
          )
            continue;
          beside = true;
        }
      if (beside) second[k] = 1;
    }
    // G2/G3/G4: pieces (pixels `secondLink` px apart) to keep.
    if (g !== 'g1') {
      const keepNear = g === 'g4' ? local.map((v, k) => (v && !thin[k] ? 1 : 0)) : local;
      const L = HOSE_FINISH.secondLink,
        K = HOSE_FINISH.secondKeep;
      const seen = new Uint8Array(bw * bh);
      for (let s0 = 0; s0 < second.length; s0++) {
        if (!second[s0] || seen[s0]) continue;
        const piece = [s0];
        seen[s0] = 1;
        for (let n = 0; n < piece.length; n++) {
          const px = piece[n] % bw,
            py = (piece[n] / bw) | 0;
          for (let ty = Math.max(0, py - L); ty <= Math.min(bh - 1, py + L); ty++)
            for (let tx = Math.max(0, px - L); tx <= Math.min(bw - 1, px + L); tx++) {
              const q = ty * bw + tx;
              if (second[q] && !seen[q]) {
                seen[q] = 1;
                piece.push(q);
              }
            }
        }
        let px0 = bw,
          py0 = bh,
          px1 = -1,
          py1 = -1;
        let touches = false;
        for (const p of piece) {
          const px = p % bw,
            py = (p / bw) | 0;
          px0 = Math.min(px0, px);
          px1 = Math.max(px1, px);
          py0 = Math.min(py0, py);
          py1 = Math.max(py1, py);
          for (let ty = Math.max(0, py - K); ty <= Math.min(bh - 1, py + K) && !touches; ty++)
            for (let tx = Math.max(0, px - K); tx <= Math.min(bw - 1, px + K) && !touches; tx++)
              if (keepNear[ty * bw + tx]) touches = true;
        }
        const short = Math.max(px1 - px0, py1 - py0) + 1 < HOSE_FINISH.secondMin;
        if (touches || (g !== 'g4' && short)) for (const p of piece) second[p] = 0;
      }
    }
    // To wall: the design's pixel, its L* moved by the wall around (refined − design, median of wall samples
    // 7–15 px around off design lines, the render's fixtures and the model's shown hose).
    const writes: [number, number, number, number][] = [];
    for (let k = 0; k < second.length; k++) {
      if (!second[k]) continue;
      const i = at(k);
      const u = under(i);
      if (u < 0) continue;
      const x = i % w,
        y = (i / w) | 0;
      const shifts: number[] = [];
      for (let dy = -15; dy <= 15; dy += 3)
        for (let dx = -15; dx <= 15; dx += 3) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) continue;
          const nx = x + dx,
            ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (Number.isNaN(Ldesign[j]) || isLine(j) || isFixture(j)) continue;
          const lx = nx - x0,
            ly = ny - y0;
          if (lx >= 0 && ly >= 0 && lx < bw && ly < bh && (local[ly * bw + lx] || shownAi[ly * bw + lx]))
            continue;
          shifts.push(Lshown[j] - Ldesign[j]);
        }
      if (shifts.length < HOSE_FINISH.secondSamples) continue;
      const [Ld, a, b] = rgbToLab(design[u * 4], design[u * 4 + 1], design[u * 4 + 2]);
      const L = Math.max(0, Math.min(100, Ld + median(shifts)));
      writes.push([i, ...labToRgb(L, a, b)]);
    }
    for (const [i, r, gg, b] of writes) {
      out[i * 4] = r;
      out[i * 4 + 1] = gg;
      out[i * 4 + 2] = b;
      result.erased = (result.erased ?? 0) + 1;
    }
  };
  // step 152 (13.1): a shower on a wall under `lightWall` in dark-d3 / dark-d3s.
  let ringRender: ((i: number) => number) | undefined;
  let Lrender: Float32Array | undefined;
  const renderRing = () => {
    if (!ringRender || !Lrender) {
      const L = new Float32Array(n);
      for (let i = 0; i < n; i++) {
        const u = under(i);
        L[i] = u < 0 ? NaN : lightness(render, u);
      }
      Lrender = L;
      ringRender = ringOf(L);
    }
    return { Lr: Lrender, ring: ringRender };
  };
  // step 159 (19.1): a dark-wall photo shower's lost pieces take the render photo's pixels, whole.
  const pastePhoto = (
    p: 'p1' | 'p2' | 'p3' | 'p4',
    x0: number,
    y0: number,
    bw: number,
    bh: number,
    local: Uint8Array,
    thin: Uint8Array,
  ) => {
    const { Lr, ring } = renderRing();
    const at = (k: number) => (y0 + ((k / bw) | 0)) * w + x0 + (k % bw);
    const isLocal = (lx: number, ly: number) =>
      lx >= 0 && ly >= 0 && lx < bw && ly < bh && local[ly * bw + lx] === 1;
    // The render's contrast to its wall, and whether the picture after ① still shows half of it.
    const contrast = (i: number) => Lr[i] - ring(i);
    const judged = (k: number) => {
      const c = contrast(at(k));
      return !Number.isNaN(c) && Math.abs(c) >= HOSE_FINISH.photoFlat;
    };
    const lost = (k: number) => {
      const i = at(k);
      const c = contrast(i);
      return Math.sign(c) * (Lshown[i] - ringShown(i)) < HOSE_FINISH.photoKeep * Math.abs(c);
    };
    const rim = new Uint8Array(bw * bh);
    for (let k = 0; k < local.length; k++) {
      if (!local[k]) continue;
      const lx = k % bw,
        ly = (k / bw) | 0;
      if (!isLocal(lx + 1, ly) || !isLocal(lx - 1, ly) || !isLocal(lx, ly + 1) || !isLocal(lx, ly - 1))
        rim[k] = 1;
    }
    const gone = new Uint8Array(bw * bh);
    for (let k = 0; k < thin.length; k++) if (thin[k] && !rim[k] && judged(k) && lost(k)) gone[k] = 1;
    const paste = new Uint8Array(bw * bh);
    // P2: the model's hose shown beside a piece (drawn, still shown, off the design's lines and the render's
    // shower by 2 px).
    let shownAi: Uint8Array | undefined;
    const aiShown = () => {
      if (shownAi) return shownAi;
      shownAi = new Uint8Array(bw * bh);
      for (let k = 0; k < shownAi.length; k++) {
        const i = at(k);
        if (!isDrawn(i) || Math.abs(Lshown[i] - ringShown(i)) <= HOSE_FINISH.drawn) continue;
        const lx = k % bw,
          ly = (k / bw) | 0;
        if (near(i % w, (i / w) | 0, 1, isLine)) continue;
        let onRender = false;
        for (let ty = Math.max(0, ly - 2); ty <= Math.min(bh - 1, ly + 2) && !onRender; ty++)
          for (let tx = Math.max(0, lx - 2); tx <= Math.min(bw - 1, lx + 2) && !onRender; tx++)
            if (local[ty * bw + tx]) onRender = true;
        if (!onRender) shownAi[k] = 1;
      }
      return shownAi;
    };
    for (const group of groupsOf(gone, bw, bh)) {
      if (p !== 'p1') {
        const ai = aiShown();
        const R = HOSE_FINISH.secondTo;
        const dist = new Map<number, number>();
        for (const q of group) {
          const qx = q % bw,
            qy = (q / bw) | 0;
          for (let ty = Math.max(0, qy - R); ty <= Math.min(bh - 1, qy + R); ty++)
            for (let tx = Math.max(0, qx - R); tx <= Math.min(bw - 1, qx + R); tx++) {
              const t = ty * bw + tx;
              if (!ai[t]) continue;
              const d = Math.max(Math.abs(tx - qx), Math.abs(ty - qy));
              const was = dist.get(t);
              if (was === undefined || d < was) dist.set(t, d);
            }
        }
        const groupWay = principalWay(group.map((q) => [q % bw, (q / bw) | 0] as const));
        let aside = 0;
        for (const [t, d] of dist) {
          if (d < HOSE_FINISH.asideFrom) continue;
          const way = wayAt(ai, bw, bh, t % bw, (t / bw) | 0);
          if (!Number.isNaN(groupWay) && !Number.isNaN(way) && wayOff(groupWay, way) > HOSE_FINISH.sameWay)
            continue;
          aside++;
        }
        if (aside >= HOSE_FINISH.aside * group.length) continue;
      }
      // The piece and the render photo's pixels within 1 px (its rim).
      for (const q of group) {
        const qx = q % bw,
          qy = (q / bw) | 0;
        for (let ty = Math.max(0, qy - 1); ty <= Math.min(bh - 1, qy + 1); ty++)
          for (let tx = Math.max(0, qx - 1); tx <= Math.min(bw - 1, qx + 1); tx++)
            if (local[ty * bw + tx]) paste[ty * bw + tx] = 1;
      }
    }
    // P3: a thick part (8-connected) whose judged core lost more than `photoThick`, whole.
    if (p === 'p3' || p === 'p4') {
      const thick = local.map((v, k) => (v && !thin[k] ? 1 : 0));
      for (const part of groupsOf(thick, bw, bh)) {
        let judgedCore = 0,
          lostCore = 0;
        for (const k of part) {
          if (rim[k] || !judged(k)) continue;
          judgedCore++;
          if (lost(k)) lostCore++;
        }
        if (judgedCore && lostCore > HOSE_FINISH.photoThick * judgedCore) for (const k of part) paste[k] = 1;
      }
    }
    // The render's colour, L* moved by the refined wall around minus the render's (as D3).
    const writes: [number, number, number, number][] = [];
    for (let k = 0; k < paste.length; k++) {
      if (!paste[k]) continue;
      const i = at(k);
      const u = under(i);
      if (u < 0) continue;
      const [L, a, b] = rgbToLab(render[u * 4], render[u * 4 + 1], render[u * 4 + 2]);
      const shift = ringShown(i) - ring(i);
      writes.push([i, ...labToRgb(Math.max(0, Math.min(100, L + (Number.isNaN(shift) ? 0 : shift))), a, b)]);
    }
    // P4 (20.1): the model's traces beside the pasted pieces, decided on the picture after ①.
    const toWall: [number, number, number, number][] = [];
    if (p === 'p4' && paste.some((v) => v)) {
      const trace = new Uint8Array(bw * bh);
      for (let k = 0; k < trace.length; k++) {
        const i = at(k);
        if (Math.abs(Lshown[i] - ringShown(i)) <= HOSE_FINISH.drawn) continue;
        if (near(i % w, (i / w) | 0, 1, isLine)) continue;
        const lx = k % bw,
          ly = (k / bw) | 0;
        let onRender = false;
        for (let ty = Math.max(0, ly - 2); ty <= Math.min(bh - 1, ly + 2) && !onRender; ty++)
          for (let tx = Math.max(0, lx - 2); tx <= Math.min(bw - 1, lx + 2) && !onRender; tx++)
            if (local[ty * bw + tx]) onRender = true;
        if (!onRender) trace[k] = 1;
      }
      const pasteWays = new Map<number, number>();
      const R1 = HOSE_FINISH.besideTo;
      const beside = (k: number) => {
        const lx = k % bw,
          ly = (k / bw) | 0;
        const way = wayAt(trace, bw, bh, lx, ly);
        for (let ty = Math.max(0, ly - R1); ty <= Math.min(bh - 1, ly + R1); ty++)
          for (let tx = Math.max(0, lx - R1); tx <= Math.min(bw - 1, lx + R1); tx++) {
            const q = ty * bw + tx;
            if (!paste[q] || Math.max(Math.abs(tx - lx), Math.abs(ty - ly)) < HOSE_FINISH.besideFrom)
              continue;
            let pw = pasteWays.get(q);
            if (pw === undefined) pasteWays.set(q, (pw = wayAt(paste, bw, bh, tx, ty)));
            if (!Number.isNaN(pw) && !Number.isNaN(way) && wayOff(pw, way) > HOSE_FINISH.sameWay) continue;
            if (!Number.isNaN(pw) && wayOff(pw, Math.atan2(ly - ty, lx - tx)) < HOSE_FINISH.besideAngle)
              continue;
            return true;
          }
        return false;
      };
      const onPart = (i: number) => {
        const u = under(i);
        if (u < 0) return false;
        for (let c = 0; c < 3; c++)
          if (Math.abs(render[u * 4 + c] - design[u * 4 + c]) > HOSE_FINISH.differ) return true;
        return false;
      };
      for (const piece of groupsOf(trace, bw, bh)) {
        let near2 = 0;
        for (const k of piece) if (beside(k)) near2++;
        if (near2 < HOSE_FINISH.photoTrace * piece.length) continue;
        if (piece.some((k) => onPart(at(k)))) continue;
        // To wall: the design's pixel, its L* moved by the wall around (refined − design, as 18.1).
        const pieceWrites: [number, number, number, number][] = [];
        for (const k of piece) {
          const i = at(k);
          const u = under(i);
          if (u < 0) break;
          const x = i % w,
            y = (i / w) | 0;
          const shifts: number[] = [];
          for (let dy = -15; dy <= 15; dy += 3)
            for (let dx = -15; dx <= 15; dx += 3) {
              if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) continue;
              const nx = x + dx,
                ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
              const j = ny * w + nx;
              if (Number.isNaN(Ldesign[j]) || isLine(j) || isFixture(j)) continue;
              const lx = nx - x0,
                ly = ny - y0;
              if (lx >= 0 && ly >= 0 && lx < bw && ly < bh && (local[ly * bw + lx] || trace[ly * bw + lx]))
                continue;
              shifts.push(Lshown[j] - Ldesign[j]);
            }
          if (shifts.length < HOSE_FINISH.secondSamples) break;
          const [Ld, a, b] = rgbToLab(design[u * 4], design[u * 4 + 1], design[u * 4 + 2]);
          pieceWrites.push([i, ...labToRgb(Math.max(0, Math.min(100, Ld + median(shifts))), a, b)]);
        }
        if (pieceWrites.length === piece.length) toWall.push(...pieceWrites);
      }
    }
    for (const [i, r, g, b] of writes) {
      out[i * 4] = r;
      out[i * 4 + 1] = g;
      out[i * 4 + 2] = b;
    }
    result.pasted = (result.pasted ?? 0) + writes.length;
    if (input.trace) (result.pastedAt ??= []).push(...writes.map((wr) => wr[0]));
    if (pasteFix) pastedNow.push(...writes.map((wr) => wr[0]));
    for (const [i, r, g, b] of toWall) {
      out[i * 4] = r;
      out[i * 4 + 1] = g;
      out[i * 4 + 2] = b;
    }
    if (p === 'p4') result.erased = (result.erased ?? 0) + toWall.length;
  };
  // step 162 (22.1): the picture as written so far, its L* and the median L* 7–15 px around.
  const nowPicture = () => {
    const Lnow = new Float32Array(n).fill(NaN);
    const L = (i: number) => (Number.isNaN(Lnow[i]) ? (Lnow[i] = lightness(out, i)) : Lnow[i]);
    const rings = new Map<number, number>();
    const ring = (i: number) => {
      const was = rings.get(i);
      if (was !== undefined) return was;
      const x = i % w,
        y = (i / w) | 0;
      const values: number[] = [];
      for (let dy = -15; dy <= 15; dy += 3)
        for (let dx = -15; dx <= 15; dx += 3) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) continue;
          const nx = x + dx,
            ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h) values.push(L(ny * w + nx));
        }
      const m = median(values);
      rings.set(i, m);
      return m;
    };
    return { L, ring };
  };
  // The Chebyshev distance (at most 255) in a box to the nearest pixel of `set`.
  const distanceIn = (set: Uint8Array, bw: number, bh: number) => {
    const d = new Uint8Array(bw * bh).fill(255);
    for (let k = 0; k < set.length; k++) if (set[k]) d[k] = 0;
    for (let y = 0; y < bh; y++)
      for (let x = 0; x < bw; x++) {
        const k = y * bw + x;
        if (x > 0) d[k] = Math.min(d[k], d[k - 1] + 1);
        if (y > 0) {
          d[k] = Math.min(d[k], d[k - bw] + 1);
          if (x > 0) d[k] = Math.min(d[k], d[k - bw - 1] + 1);
          if (x < bw - 1) d[k] = Math.min(d[k], d[k - bw + 1] + 1);
        }
      }
    for (let y = bh - 1; y >= 0; y--)
      for (let x = bw - 1; x >= 0; x--) {
        const k = y * bw + x;
        if (x < bw - 1) d[k] = Math.min(d[k], d[k + 1] + 1);
        if (y < bh - 1) {
          d[k] = Math.min(d[k], d[k + bw] + 1);
          if (x < bw - 1) d[k] = Math.min(d[k], d[k + bw + 1] + 1);
          if (x > 0) d[k] = Math.min(d[k], d[k + bw - 1] + 1);
        }
      }
    return d;
  };
  const onPart = (i: number) => {
    const u = under(i);
    if (u < 0) return false;
    for (let c = 0; c < 3; c++)
      if (Math.abs(render[u * 4 + c] - design[u * 4 + c]) > HOSE_FINISH.differ) return true;
    return false;
  };
  // Whole box-local pieces to wall: the design's pixel, its L* moved by the refined wall around (18.1: the
  // median of (refined − design) 7–15 px around, every 3 px, off design lines, fixtures, the render photo and
  // `skip`); a piece with a pixel under `secondSamples` samples stays whole.
  const piecesToWall = (
    pieces: number[][],
    x0: number,
    y0: number,
    bw: number,
    bh: number,
    local: Uint8Array,
    skip: Uint8Array,
  ) => {
    const writes: [number, number, number, number][] = [];
    for (const piece of pieces) {
      const pieceWrites: [number, number, number, number][] = [];
      for (const k of piece) {
        const i = (y0 + ((k / bw) | 0)) * w + x0 + (k % bw);
        const u = under(i);
        if (u < 0) break;
        const x = i % w,
          y = (i / w) | 0;
        const shifts: number[] = [];
        for (let dy = -15; dy <= 15; dy += 3)
          for (let dx = -15; dx <= 15; dx += 3) {
            if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) continue;
            const nx = x + dx,
              ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const j = ny * w + nx;
            if (Number.isNaN(Ldesign[j]) || isLine(j) || isFixture(j)) continue;
            const lx = nx - x0,
              ly = ny - y0;
            if (lx >= 0 && ly >= 0 && lx < bw && ly < bh && (local[ly * bw + lx] || skip[ly * bw + lx]))
              continue;
            shifts.push(Lshown[j] - Ldesign[j]);
          }
        if (shifts.length < HOSE_FINISH.secondSamples) break;
        const [Ld, a, b] = rgbToLab(design[u * 4], design[u * 4 + 1], design[u * 4 + 2]);
        pieceWrites.push([i, ...labToRgb(Math.max(0, Math.min(100, Ld + median(shifts))), a, b)]);
      }
      if (pieceWrites.length === piece.length) writes.push(...pieceWrites);
    }
    for (const [i, r, g, b] of writes) {
      out[i * 4] = r;
      out[i * 4 + 1] = g;
      out[i * 4 + 2] = b;
    }
    result.erased = (result.erased ?? 0) + writes.length;
  };
  // l3 (22.1): on a light wall, the pixels 1–`tapRim` px off the render photo (off the design's lines by
  // 1 px) more than `drawn` darker than the wall around go to wall by whole 8-connected pieces.
  const rimToWall = (x0: number, y0: number, bw: number, bh: number, local: Uint8Array) => {
    const dLocal = distanceIn(local, bw, bh);
    const ring = new Uint8Array(bw * bh);
    for (let k = 0; k < ring.length; k++) {
      if (dLocal[k] < 1 || dLocal[k] > HOSE_FINISH.tapRim) continue;
      const i = (y0 + ((k / bw) | 0)) * w + x0 + (k % bw);
      if (near(i % w, (i / w) | 0, 1, isLine) || onPart(i)) continue;
      if (ringShown(i) - Lshown[i] > HOSE_FINISH.drawn) ring[k] = 1;
    }
    piecesToWall(groupsOf(ring, bw, bh), x0, y0, bw, bh, local, ring);
  };
  // d1–d3 (22.1): on a dark wall after P3.
  const darkTap = (
    d: 'd1' | 'd2' | 'd3',
    x0: number,
    y0: number,
    bw: number,
    bh: number,
    local: Uint8Array,
    thin: Uint8Array,
  ) => {
    const now = nowPicture();
    const at = (k: number) => (y0 + ((k / bw) | 0)) * w + x0 + (k % bw);
    if (d === 'd3') {
      // The render photo drawn over (22.0): the picture's contrast to its wall the render's way but more than
      // `drawn` stronger, or the other way by more than `drawn` (its 1 px rim off); pasted with the render
      // photo within 1 px, as P3.
      const { Lr, ring } = renderRing();
      const isLocal = (lx: number, ly: number) =>
        lx >= 0 && ly >= 0 && lx < bw && ly < bh && local[ly * bw + lx] === 1;
      const paste = new Uint8Array(bw * bh);
      for (let k = 0; k < local.length; k++) {
        if (!local[k]) continue;
        const lx = k % bw,
          ly = (k / bw) | 0;
        if (!isLocal(lx + 1, ly) || !isLocal(lx - 1, ly) || !isLocal(lx, ly + 1) || !isLocal(lx, ly - 1))
          continue;
        const i = at(k);
        const rc = Lr[i] - ring(i);
        if (Number.isNaN(rc)) continue;
        const pc = now.L(i) - now.ring(i);
        const over =
          Math.sign(pc) === Math.sign(rc)
            ? Math.abs(pc) - Math.abs(rc) > HOSE_FINISH.drawn
            : Math.abs(pc) > HOSE_FINISH.drawn;
        if (!over) continue;
        for (let ty = Math.max(0, ly - 1); ty <= Math.min(bh - 1, ly + 1); ty++)
          for (let tx = Math.max(0, lx - 1); tx <= Math.min(bw - 1, lx + 1); tx++)
            if (local[ty * bw + tx]) paste[ty * bw + tx] = 1;
      }
      const writes: [number, number, number, number][] = [];
      for (let k = 0; k < paste.length; k++) {
        if (!paste[k]) continue;
        const i = at(k);
        const u = under(i);
        if (u < 0) continue;
        const [L, a, b] = rgbToLab(render[u * 4], render[u * 4 + 1], render[u * 4 + 2]);
        const shift = ringShown(i) - ring(i);
        writes.push([
          i,
          ...labToRgb(Math.max(0, Math.min(100, L + (Number.isNaN(shift) ? 0 : shift))), a, b),
        ]);
      }
      for (const [i, r, g, b] of writes) {
        out[i * 4] = r;
        out[i * 4 + 1] = g;
        out[i * 4 + 2] = b;
      }
      result.pasted = (result.pasted ?? 0) + writes.length;
      if (input.trace) (result.pastedAt ??= []).push(...writes.map((wr) => wr[0]));
      if (pasteFix) pastedNow.push(...writes.map((wr) => wr[0]));
      return;
    }
    const thick = local.map((v, k) => (v && !thin[k] ? 1 : 0));
    const parts = groupsOf(thick, bw, bh);
    if (!parts.length) return;
    // The drawing apart from the render photo (22.0): off its wall by more than `drawn`, off the render photo
    // by 2 px and the design's lines by 1 px, wall in the 3D input.
    const dLocal = distanceIn(local, bw, bh);
    const apart = new Uint8Array(bw * bh);
    for (let k = 0; k < apart.length; k++) {
      if (dLocal[k] <= 2) continue;
      const i = at(k);
      if (Math.abs(now.L(i) - now.ring(i)) <= HOSE_FINISH.drawn) continue;
      if (near(i % w, (i / w) | 0, 1, isLine) || onPart(i)) continue;
      apart[k] = 1;
    }
    if (d === 'd1') {
      // Open by `tapOpen` (a square eroded, then grown): thin links (hoses) part from blobs.
      const r = HOSE_FINISH.tapOpen;
      const eroded = new Uint8Array(bw * bh);
      for (let y = 0; y < bh; y++)
        for (let x = 0; x < bw; x++) {
          let all = true;
          for (let ty = y - r; ty <= y + r && all; ty++)
            for (let tx = x - r; tx <= x + r && all; tx++)
              if (tx < 0 || ty < 0 || tx >= bw || ty >= bh || !apart[ty * bw + tx]) all = false;
          if (all) eroded[y * bw + x] = 1;
        }
      const opened = new Uint8Array(bw * bh);
      for (let k = 0; k < eroded.length; k++) {
        if (!eroded[k]) continue;
        const x = k % bw,
          y = (k / bw) | 0;
        for (let ty = Math.max(0, y - r); ty <= Math.min(bh - 1, y + r); ty++)
          for (let tx = Math.max(0, x - r); tx <= Math.min(bw - 1, x + r); tx++) opened[ty * bw + tx] = 1;
      }
      const dThick = distanceIn(thick, bw, bh);
      const partOf = new Int32Array(bw * bh).fill(-1);
      parts.forEach((part, m) => part.forEach((k) => (partOf[k] = m)));
      const R = HOSE_FINISH.secondTo;
      const pieces = groupsOf(opened, bw, bh).filter((piece) => {
        if (!piece.some((k) => dThick[k] >= HOSE_FINISH.besideFrom && dThick[k] <= R)) return false;
        let best = Infinity,
          area = 0;
        for (const k of piece) {
          const x = k % bw,
            y = (k / bw) | 0;
          for (let ty = Math.max(0, y - R); ty <= Math.min(bh - 1, y + R); ty++)
            for (let tx = Math.max(0, x - R); tx <= Math.min(bw - 1, x + R); tx++) {
              const q = ty * bw + tx;
              if (partOf[q] < 0) continue;
              const dd = Math.max(Math.abs(tx - x), Math.abs(ty - y));
              if (dd < best) {
                best = dd;
                area = parts[partOf[q]].length;
              }
            }
        }
        const ratio = piece.length / area;
        return ratio >= HOSE_FINISH.tapAreaFrom && ratio <= HOSE_FINISH.tapAreaTo;
      });
      piecesToWall(pieces, x0, y0, bw, bh, local, opened);
      return;
    }
    // d2: the shift that lays the render photo most on the model's drawing (off the design's lines by 1 px).
    const drawn = new Uint8Array(bw * bh);
    for (let k = 0; k < drawn.length; k++) {
      const i = at(k);
      if (isDrawn(i) && !near(i % w, (i / w) | 0, 1, isLine)) drawn[k] = 1;
    }
    const shape: number[] = [];
    for (let k = 0; k < local.length; k++) if (local[k]) shape.push(k);
    const cover = (sx: number, sy: number) => {
      let c = 0;
      for (const k of shape) {
        const x = (k % bw) + sx,
          y = ((k / bw) | 0) + sy;
        if (x >= 0 && y >= 0 && x < bw && y < bh && drawn[y * bw + x]) c++;
      }
      return c;
    };
    const S = HOSE_FINISH.tapShift;
    let best = -1,
      bx = 0,
      by = 0;
    for (let sy = -S; sy <= S; sy++)
      for (let sx = -S; sx <= S; sx++) {
        if (Math.max(Math.abs(sx), Math.abs(sy)) < 3) continue;
        const c = cover(sx, sy);
        if (c > best) {
          best = c;
          bx = sx;
          by = sy;
        }
      }
    if (best < HOSE_FINISH.tapMatch * shape.length || best <= cover(0, 0)) return;
    // The model's mixer and head there: the drawing apart within the moved thick part grown 2 px.
    const zone = new Uint8Array(bw * bh);
    for (let k = 0; k < thick.length; k++) {
      if (!thick[k]) continue;
      const x = (k % bw) + bx,
        y = ((k / bw) | 0) + by;
      for (let ty = Math.max(0, y - 2); ty <= Math.min(bh - 1, y + 2); ty++)
        for (let tx = Math.max(0, x - 2); tx <= Math.min(bw - 1, x + 2); tx++)
          if (apart[ty * bw + tx]) zone[ty * bw + tx] = 1;
    }
    piecesToWall(groupsOf(zone, bw, bh), x0, y0, bw, bh, local, zone);
  };
  // step 166 (25.1): the pixels pasted for the shower in hand (picture index), and one fix of them.
  const pastedNow: number[] = [];
  const finishPaste = (
    fixes: readonly ('c1' | 'c2' | 'c2b' | 'c2t' | 'c3' | 'k1' | 'k2' | 'k3' | 'r1' | undefined)[],
    shower: FluxFixture,
    darkWall: boolean,
    x0: number,
    y0: number,
    bw: number,
    bh: number,
    local?: Uint8Array,
    thin?: Uint8Array,
  ) => {
    const P = new Uint8Array(bw * bh);
    for (const i of pastedNow.splice(0)) {
      const lx = (i % w) - x0,
        ly = ((i / w) | 0) - y0;
      if (lx >= 0 && ly >= 0 && lx < bw && ly < bh) P[ly * bw + lx] = 1;
    }
    if (!P.some((v) => v)) return;
    // One fix after the other, each on the picture the one before left.
    for (const fix of fixes) {
      if (!fix) continue;
      const at = (k: number) => (y0 + ((k / bw) | 0)) * w + x0 + (k % bw);
      const labAt = (k: number) => rgbToLab(out[at(k) * 4], out[at(k) * 4 + 1], out[at(k) * 4 + 2]);
      const writes: [number, number, number, number][] = [];
      const setLab = (k: number, L: number, a: number, b: number) =>
        writes.push([at(k), ...labToRgb(Math.max(0, Math.min(100, L)), a, b)]);
      if (fix === 'r1') {
        // 29.1 r1 (light walls): a 1–2 px dark piece of pasted pixels on the render photo's edge (its edge pixel
        // or 1 px outside it), more than `spotL` L* under the median of the photo's inner pasted pixels (deeper
        // than 1 px) within `spotReach` px (at least `spotMin`), to their median L*, a*, b*. The thin hose is
        // left as it is.
        if (darkWall || !local || !thin) continue;
        const depth = insideDepth(local, bw, bh);
        const R = HOSE_FINISH.spotReach;
        const inner = (k: number) => P[k] && local[k] && depth[k] > 1;
        const onEdge = (k: number) => {
          if (local[k]) return depth[k] <= 1;
          const lx = k % bw,
            ly = (k / bw) | 0;
          for (let ty = Math.max(0, ly - 1); ty <= Math.min(bh - 1, ly + 1); ty++)
            for (let tx = Math.max(0, lx - 1); tx <= Math.min(bw - 1, lx + 1); tx++)
              if (local[ty * bw + tx]) return true;
          return false;
        };
        const lab = new Map<number, [number, number, number]>();
        for (let k = 0; k < P.length; k++) if (P[k]) lab.set(k, labAt(k));
        const innerAround = (k: number) => {
          const lx = k % bw,
            ly = (k / bw) | 0;
          const v: [number, number, number][] = [];
          for (let ty = Math.max(0, ly - R); ty <= Math.min(bh - 1, ly + R); ty++)
            for (let tx = Math.max(0, lx - R); tx <= Math.min(bw - 1, lx + R); tx++) {
              const q = ty * bw + tx;
              if (q !== k && inner(q)) v.push(lab.get(q)!);
            }
          return v;
        };
        const spot = new Uint8Array(bw * bh);
        for (const [k, [L]] of lab) {
          if (thin[k] || inner(k)) continue;
          const v = innerAround(k);
          if (v.length >= HOSE_FINISH.spotMin && L < median(v.map((x) => x[0])) - HOSE_FINISH.spotL)
            spot[k] = 1;
        }
        for (const piece of groupsOf(spot, bw, bh)) {
          if (piece.length > HOSE_FINISH.rimSpotMax || !piece.some(onEdge)) continue;
          for (const k of piece) {
            const v = innerAround(k);
            setLab(k, median(v.map((x) => x[0])), median(v.map((x) => x[1])), median(v.map((x) => x[2])));
          }
        }
      } else if (fix === 'c2' || fix === 'c2b' || fix === 'c2t') {
        // 29.1 c2t: c2 on the render photo's thick part only (`thickPart`, never its thin hose).
        const only =
          fix === 'c2t' && local && thin
            ? thickPart(local, bw, bh).map((v, k) => (v && !thin[k] ? 1 : 0))
            : fix === 'c2t'
              ? new Uint8Array(bw * bh)
              : undefined;
        // Dark spots (25.0): to the median L*, a*, b* of the other pasted pixels within `spotReach` px.
        const R = HOSE_FINISH.spotReach;
        const lab = new Map<number, [number, number, number]>();
        for (let k = 0; k < P.length; k++) if (P[k]) lab.set(k, labAt(k));
        const spot = new Uint8Array(bw * bh);
        const around = (k: number, skip: Uint8Array) => {
          const lx = k % bw,
            ly = (k / bw) | 0;
          const v: [number, number, number][] = [];
          for (let ty = Math.max(0, ly - R); ty <= Math.min(bh - 1, ly + R); ty++)
            for (let tx = Math.max(0, lx - R); tx <= Math.min(bw - 1, lx + R); tx++) {
              const q = ty * bw + tx;
              if (q !== k && P[q] && !skip[q]) v.push(lab.get(q)!);
            }
          return v;
        };
        const none = new Uint8Array(bw * bh);
        for (const [k, [L]] of lab) {
          const v = around(k, none);
          if (v.length >= HOSE_FINISH.spotMin && L < median(v.map((x) => x[0])) - HOSE_FINISH.spotL)
            spot[k] = 1;
        }
        for (const piece of groupsOf(spot, bw, bh)) {
          if (piece.length > HOSE_FINISH.spotMax) {
            for (const k of piece) spot[k] = 0;
            continue;
          }
        }
        for (let k = 0; k < spot.length; k++) {
          if (!spot[k] || (only && !only[k])) continue;
          const v = around(k, spot);
          if (v.length < HOSE_FINISH.spotMin) continue;
          setLab(k, median(v.map((x) => x[0])), median(v.map((x) => x[1])), median(v.map((x) => x[2])));
        }
      } else if (fix === 'c3') {
        // Within the pasted pixels only: the 3 × 3 median per channel of the pasted pixels (the pixel too).
        for (let k = 0; k < P.length; k++) {
          if (!P[k]) continue;
          const lx = k % bw,
            ly = (k / bw) | 0;
          const ch: number[][] = [[], [], []];
          for (let ty = Math.max(0, ly - 1); ty <= Math.min(bh - 1, ly + 1); ty++)
            for (let tx = Math.max(0, lx - 1); tx <= Math.min(bw - 1, lx + 1); tx++) {
              const q = ty * bw + tx;
              if (!P[q]) continue;
              for (let c = 0; c < 3; c++) ch[c].push(out[at(q) * 4 + c]);
            }
          writes.push([at(k), median(ch[0]), median(ch[1]), median(ch[2])]);
        }
      } else if (fix === 'c1') {
        // The 1 px outside the pasted pieces: half the pasted colour next to it (mean), half the pixel.
        for (let k = 0; k < P.length; k++) {
          if (P[k]) continue;
          const lx = k % bw,
            ly = (k / bw) | 0;
          const sum = [0, 0, 0];
          let count = 0;
          for (let ty = Math.max(0, ly - 1); ty <= Math.min(bh - 1, ly + 1); ty++)
            for (let tx = Math.max(0, lx - 1); tx <= Math.min(bw - 1, lx + 1); tx++) {
              const q = ty * bw + tx;
              if (!P[q]) continue;
              for (let c = 0; c < 3; c++) sum[c] += out[at(q) * 4 + c];
              count++;
            }
          if (!count) continue;
          const i = at(k);
          writes.push([
            i,
            Math.round((out[i * 4] + sum[0] / count) / 2),
            Math.round((out[i * 4 + 1] + sum[1] / count) / 2),
            Math.round((out[i * 4 + 2] + sum[2] / count) / 2),
          ]);
        }
      } else {
        // k1–k3: the pasted pixels' a*, b* moved by one shift each (their spread and L* kept).
        let shift: [number, number] | undefined;
        const pa: number[] = [],
          pb: number[] = [];
        for (let k = 0; k < P.length; k++) {
          if (!P[k]) continue;
          const [, a, b] = labAt(k);
          pa.push(a);
          pb.push(b);
        }
        // The wall around the grown box, 3–10 px out (median a*, b*): the render's and the refined picture's.
        const wallAround = (data: Uint8ClampedArray | Uint8Array, shifted: boolean) => {
          const as: number[] = [],
            bs: number[] = [];
          const x1 = x0 + bw - 1,
            y1 = y0 + bh - 1;
          for (let y = Math.max(0, y0 - 10); y <= Math.min(h - 1, y1 + 10); y++)
            for (let x = Math.max(0, x0 - 10); x <= Math.min(w - 1, x1 + 10); x++) {
              if (Math.max(x0 - x, x - x1, y0 - y, y - y1) < 3) continue;
              const j = shifted ? under(y * w + x) : y * w + x;
              if (j < 0) continue;
              const [L, a, b] = rgbToLab(data[j * 4], data[j * 4 + 1], data[j * 4 + 2]);
              as.push(a);
              bs.push(b);
              if (!shifted) wallL.push(L);
            }
          return [median(as), median(bs)] as const;
        };
        const wallL: number[] = [];
        if (fix === 'k1') {
          // To the shower's registered colour (its photo's average).
          const hex = shower.color ?? '';
          if (/^#[0-9a-f]{6}$/i.test(hex)) {
            const [, a, b] = rgbToLab(
              parseInt(hex.slice(1, 3), 16),
              parseInt(hex.slice(3, 5), 16),
              parseInt(hex.slice(5, 7), 16),
            );
            shift = [a - median(pa), b - median(pb)];
          }
        } else if (fix === 'k2') {
          // Side walls: by the refined wall around less the render's (as L* is moved).
          if (shower.face === 'left' || shower.face === 'right') {
            const [ra, rb] = wallAround(render, true);
            const [fa, fb] = wallAround(out, false);
            shift = [fa - ra, fb - rb];
          }
        } else if (darkWall) {
          // k3, dark walls: to the model's colour where it drew over the pasted pixels.
          const rawWall: number[] = [];
          const x1 = x0 + bw - 1,
            y1 = y0 + bh - 1;
          for (let y = Math.max(0, y0 - 10); y <= Math.min(h - 1, y1 + 10); y++)
            for (let x = Math.max(0, x0 - 10); x <= Math.min(w - 1, x1 + 10); x++)
              if (Math.max(x0 - x, x - x1, y0 - y, y - y1) >= 3) rawWall.push(Lraw[y * w + x]);
          const rw = median(rawWall);
          const ai: [number, number][] = [],
            here: [number, number][] = [];
          for (let k = 0; k < P.length; k++) {
            if (!P[k] || Math.abs(Lraw[at(k)] - rw) <= HOSE_FINISH.drawn) continue;
            const i = at(k);
            const [, a, b] = rgbToLab(raw.data[i * 4], raw.data[i * 4 + 1], raw.data[i * 4 + 2]);
            ai.push([a, b]);
            const [, a2, b2] = labAt(k);
            here.push([a2, b2]);
          }
          if (ai.length >= HOSE_FINISH.colourMin)
            shift = [
              median(ai.map((v) => v[0])) - median(here.map((v) => v[0])),
              median(ai.map((v) => v[1])) - median(here.map((v) => v[1])),
            ];
        }
        if (shift && !Number.isNaN(shift[0]) && !Number.isNaN(shift[1]))
          for (let k = 0; k < P.length; k++) {
            if (!P[k]) continue;
            const [L, a, b] = labAt(k);
            setLab(k, L, a + shift[0], b + shift[1]);
          }
      }
      for (const [i, r, g, b] of writes) {
        out[i * 4] = r;
        out[i * 4 + 1] = g;
        out[i * 4 + 2] = b;
      }
      result.pasteFixed = (result.pasteFixed ?? 0) + writes.length;
    }
  };
  // step 171 (30.1): what ① left on the wall beside a light-wall photo shower, after e1, e2 and the paste fix.
  // The render's shower shown strongly: its mask's pixels whose render L* is more than `drawn` off the design's.
  const fixWall = (
    fix: 'w1' | 'w2' | 'w3' | 'w4',
    revived: readonly number[],
    pasted: readonly number[],
    x0: number,
    y0: number,
    bw: number,
    bh: number,
    local: Uint8Array,
  ) => {
    const N = bw * bh;
    const at = (k: number) => (y0 + ((k / bw) | 0)) * w + x0 + (k % bw);
    const inBox = (i: number) => {
      const lx = (i % w) - x0,
        ly = ((i / w) | 0) - y0;
      return lx >= 0 && ly >= 0 && lx < bw && ly < bh ? ly * bw + lx : -1;
    };
    const shownRender = new Uint8Array(N);
    for (const i of pasted) {
      const k = inBox(i);
      if (k >= 0) shownRender[k] = 1;
    }
    for (let k = 0; k < N; k++) {
      if (!local[k]) continue;
      const u = under(at(k));
      if (u >= 0 && Math.abs(lightness(render, u) - lightness(design, u)) > HOSE_FINISH.drawn)
        shownRender[k] = 1;
    }
    const sameAsRaw = (i: number) =>
      out[i * 4] === raw.data[i * 4] &&
      out[i * 4 + 1] === raw.data[i * 4 + 1] &&
      out[i * 4 + 2] === raw.data[i * 4 + 2];
    // ①'s pixels still showing the model's picture.
    const left = new Uint8Array(N);
    for (const i of revived) {
      const k = inBox(i);
      if (k >= 0 && sameAsRaw(i)) left[k] = 1;
    }
    const touches = (set: Uint8Array, k: number, eight: boolean) => {
      const lx = k % bw,
        ly = (k / bw) | 0;
      for (let ty = Math.max(0, ly - 1); ty <= Math.min(bh - 1, ly + 1); ty++)
        for (let tx = Math.max(0, lx - 1); tx <= Math.min(bw - 1, lx + 1); tx++) {
          if (!eight && tx !== lx && ty !== ly) continue;
          if (set[ty * bw + tx]) return true;
        }
      return false;
    };
    const back: number[] = [];
    if (fix === 'w1') {
      for (const piece of groupsOf(left, bw, bh))
        if (piece.length <= HOSE_FINISH.wallDotMax && !piece.some((k) => touches(shownRender, k, false)))
          back.push(...piece);
    } else if (fix === 'w2' || fix === 'w4') {
      const off = fix === 'w2' ? local : shownRender;
      for (let k = 0; k < N; k++) if (left[k] && !touches(off, k, true)) back.push(k);
    }
    for (const k of back) {
      const i = at(k);
      for (let c = 0; c < 3; c++) out[i * 4 + c] = shown.data[i * 4 + c];
      Lshown[i] = lightness(shown.data, i);
    }
    if (fix !== 'w3') return;
    // w3: the wall dots (dark) to the median L*, a*, b* of the wall pixels within `spotReach` px.
    const wall = new Uint8Array(N);
    const lab: ([number, number, number] | undefined)[] = new Array(N);
    for (let k = 0; k < N; k++) {
      if (shownRender[k]) continue;
      const i = at(k);
      if (near(x0 + (k % bw), y0 + ((k / bw) | 0), 1, isLine)) continue;
      wall[k] = 1;
      lab[k] = rgbToLab(out[i * 4], out[i * 4 + 1], out[i * 4 + 2]);
    }
    const R = HOSE_FINISH.spotReach;
    const around = (k: number, skip?: Uint8Array) => {
      const lx = k % bw,
        ly = (k / bw) | 0;
      const v: [number, number, number][] = [];
      for (let ty = Math.max(0, ly - R); ty <= Math.min(bh - 1, ly + R); ty++)
        for (let tx = Math.max(0, lx - R); tx <= Math.min(bw - 1, lx + R); tx++) {
          const q = ty * bw + tx;
          if (q !== k && wall[q] && !skip?.[q]) v.push(lab[q]!);
        }
      return v;
    };
    const dark = new Uint8Array(N);
    for (let k = 0; k < N; k++) {
      if (!wall[k]) continue;
      const v = around(k);
      if (v.length >= HOSE_FINISH.spotMin && lab[k]![0] < median(v.map((x) => x[0])) - HOSE_FINISH.spotL)
        dark[k] = 1;
    }
    const dots = new Uint8Array(N);
    for (const piece of groupsOf(dark, bw, bh))
      if (piece.length <= HOSE_FINISH.wallDotMax) for (const k of piece) dots[k] = 1;
    const writes: [number, number, number, number][] = [];
    for (let k = 0; k < N; k++) {
      if (!dots[k]) continue;
      const v = around(k, dots);
      if (v.length < HOSE_FINISH.spotMin) continue;
      writes.push([
        at(k),
        ...labToRgb(median(v.map((x) => x[0])), median(v.map((x) => x[1])), median(v.map((x) => x[2]))),
      ]);
    }
    for (const [i, r, g, b] of writes) {
      out[i * 4] = r;
      out[i * 4 + 1] = g;
      out[i * 4 + 2] = b;
      Lshown[i] = lightness(out, i);
    }
  };
  const darkShower = (shower: FluxFixture, x0: number, y0: number, x1: number, y1: number) => {
    const { bw, bh, local, thin, renderMid } = renderShower(x0, y0, x1, y1);
    if (isPhotoShower(shower)) {
      const revived: number[] = [];
      for (let k = 0; k < local.length; k++) {
        if (!local[k]) continue;
        const x = x0 + (k % bw),
          y = y0 + ((k / bw) | 0);
        const i = y * w + x;
        if (!showsWall(i) || !isDrawn(i) || near(x, y, 1, isLine)) continue;
        if (!(Lraw[i] <= renderMid + HOSE_FINISH.darkPhotoL)) continue;
        revived.push(i);
      }
      for (const i of revived) {
        for (let c = 0; c < 3; c++) out[i * 4 + c] = raw.data[i * 4 + c];
        Lshown[i] = Lraw[i];
      }
      result.revived += revived.length;
      if (photoDark) pastePhoto(photoDark, x0, y0, bw, bh, local, thin);
      if (tapD) darkTap(tapD, x0, y0, bw, bh, local, thin);
      if (pasteFix) finishPaste([pasteFix, ...spotFix], shower, true, x0, y0, bw, bh, local, thin);
      // F4: the photo's thin part is then joined as a standard model's.
      if (!fix('f4')) return;
    }
    renderRing();
    const gone = new Uint8Array(bw * bh);
    for (let k = 0; k < thin.length; k++) {
      if (!thin[k]) continue;
      const x = x0 + (k % bw),
        y = y0 + ((k / bw) | 0);
      const i = y * w + x;
      if (Math.abs(Lshown[i] - ringShown(i)) < HOSE_FINISH.wall || near(x, y, 1, isLine)) gone[k] = 1;
    }
    const join = longGaps(gone, bw, bh);
    // The render's shower grown 2 px (in the box), for the model's hose beside a break.
    const onShower = (lx: number, ly: number) => {
      for (let ty = Math.max(0, ly - 2); ty <= Math.min(bh - 1, ly + 2); ty++)
        for (let tx = Math.max(0, lx - 2); tx <= Math.min(bw - 1, lx + 2); tx++)
          if (local[ty * bw + tx]) return true;
      return false;
    };
    const seen = new Uint8Array(bw * bh);
    const joinedHere = new Uint8Array(bw * bh);
    for (let s0 = 0; s0 < join.length; s0++) {
      if (!join[s0] || seen[s0]) continue;
      const group = [s0];
      seen[s0] = 1;
      for (let g = 0; g < group.length; g++) {
        const p = group[g];
        const px = p % bw,
          py = (p / bw) | 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = px + dx,
              ny = py + dy;
            if (nx < 0 || ny < 0 || nx >= bw || ny >= bh) continue;
            const q = ny * bw + nx;
            if (join[q] && !seen[q]) {
              seen[q] = 1;
              group.push(q);
            }
          }
      }
      if (base === 'dark-d3s') {
        // The model's own hose 3–8 px beside the break (Chebyshev distance to the group); F1: also 9–16 px
        // running the same way.
        const dist = new Map<number, number>();
        const far = fix('f1');
        const A1 = far ? HOSE_FINISH.besideTo : HOSE_FINISH.asideTo;
        for (const p of group) {
          const px = p % bw,
            py = (p / bw) | 0;
          for (let ty = Math.max(0, py - A1); ty <= Math.min(bh - 1, py + A1); ty++)
            for (let tx = Math.max(0, px - A1); tx <= Math.min(bw - 1, px + A1); tx++) {
              const d = Math.max(Math.abs(tx - px), Math.abs(ty - py));
              const q = ty * bw + tx;
              const was = dist.get(q);
              if (was === undefined || d < was) dist.set(q, d);
            }
        }
        let aside = 0;
        const groupWay = far ? principalWay(group.map((p) => [p % bw, (p / bw) | 0] as const)) : NaN;
        let drawnHere: Uint8Array | undefined;
        for (const [q, d] of dist) {
          if (d < HOSE_FINISH.asideFrom) continue;
          const lx = q % bw,
            ly = (q / bw) | 0;
          const i = (y0 + ly) * w + x0 + lx;
          if (!isDrawn(i) || near(x0 + lx, y0 + ly, 1, isLine) || onShower(lx, ly)) continue;
          if (d > HOSE_FINISH.asideTo) {
            if (!drawnHere) {
              drawnHere = new Uint8Array(bw * bh);
              for (let k = 0; k < drawnHere.length; k++)
                if (isDrawn((y0 + ((k / bw) | 0)) * w + x0 + (k % bw))) drawnHere[k] = 1;
            }
            const way = wayAt(drawnHere, bw, bh, lx, ly);
            if (Number.isNaN(groupWay) || Number.isNaN(way) || wayOff(groupWay, way) > HOSE_FINISH.sameWay)
              continue;
          }
          aside++;
        }
        if (aside >= HOSE_FINISH.aside * group.length) continue;
      }
      if (fix('f2') && crossed(group, bw, bh, x0, y0)) continue;
      result.gaps++;
      for (const p of group) {
        const i = (y0 + ((p / bw) | 0)) * w + x0 + (p % bw);
        const u = under(i);
        if (u < 0) continue;
        const [Lr, a, b] = rgbToLab(render[u * 4], render[u * 4 + 1], render[u * 4 + 2]);
        const shift = ringShown(i) - ringRender!(i);
        const [r, g, bl] = labToRgb(Math.max(0, Math.min(100, Lr + (Number.isNaN(shift) ? 0 : shift))), a, b);
        out[i * 4] = r;
        out[i * 4 + 1] = g;
        out[i * 4 + 2] = bl;
        joinedHere[p] = 1;
        result.joined++;
        result.plain++;
      }
    }
    if (dark2) eraseSecond(dark2, x0, y0, bw, bh, local, thin, joinedHere);
  };
  const G = HOSE_FINISH.grow;
  for (const shower of showers) {
    const x0 = Math.max(0, Math.floor(shower.box[0] * w + frame.dx) - G),
      y0 = Math.max(0, Math.floor(shower.box[1] * h + frame.dy) - G),
      x1 = Math.min(w - 1, Math.ceil(shower.box[2] * w + frame.dx) + G),
      y1 = Math.min(h - 1, Math.ceil(shower.box[3] * h + frame.dy) + G);
    let dark = false;
    if (lightModes) {
      // The design's wall around the grown box (ringFrom–ringTo px out): its median L*.
      const values: number[] = [];
      const R0 = HOSE_FINISH.ringFrom,
        R1 = HOSE_FINISH.ringTo;
      for (let y = Math.max(0, y0 - R1); y <= Math.min(h - 1, y1 + R1); y++)
        for (let x = Math.max(0, x0 - R1); x <= Math.min(w - 1, x1 + R1); x++) {
          const beyond = Math.max(x0 - x, x - x1, y0 - y, y - y1);
          if (beyond < R0) continue;
          const i = y * w + x;
          if (Number.isNaN(Ldesign[i]) || !isWall(i) || isLine(i)) continue;
          values.push(Ldesign[i]);
        }
      const wallL = values.length ? median(values) : NaN;
      const done = wallL >= (base === 'grey-45' ? HOSE_FINISH.greyWall : HOSE_FINISH.lightWall);
      dark = !done && darkMode;
      result.walls.push({ wallL: Math.round(wallL * 10) / 10, done: done || dark });
      if (!done && !dark) continue;
    }
    if (dark) {
      darkShower(shower, x0, y0, x1, y1);
      continue;
    }
    // ①: decided on the refined picture, then written. F3: a photo shower's only on the render's shower.
    const onRender = (i: number) => {
      const u = under(i);
      if (u < 0) return false;
      for (let c = 0; c < 3; c++)
        if (Math.abs(render[u * 4 + c] - design[u * 4 + c]) > HOSE_FINISH.differ) return true;
      return false;
    };
    // step 162: l1 is F3 on a light-wall photo shower; l2 keeps ① off the render photo within `band` px of
    // its thick part.
    const photoOnly = (fix('f3') || tapL === 'l1') && isPhotoShower(shower);
    const tapBox = tapL && isPhotoShower(shower) ? renderShower(x0, y0, x1, y1) : undefined;
    let nearThick: Uint8Array | undefined;
    if (tapBox && tapL === 'l2') {
      const { bw, bh, local, thin } = tapBox;
      nearThick = distanceIn(
        local.map((v, k) => (v && !thin[k] ? 1 : 0)),
        bw,
        bh,
      ).map((v) => (v <= HOSE_FINISH.band ? 1 : 0));
    }
    const revived: number[] = [];
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const i = y * w + x;
        if (!showsWall(i) || !near(x, y, HOSE_FINISH.band, isFixture) || !isDrawn(i) || near(x, y, 1, isLine))
          continue;
        if (photoOnly && !onRender(i)) continue;
        if (nearThick && !onRender(i) && nearThick[(y - y0) * tapBox!.bw + (x - x0)]) continue;
        revived.push(i);
      }
    // The picture before ① (F1 puts some back).
    const before = new Map<number, [number, number, number, number]>();
    for (const i of revived) {
      if (f1Light(shower)) before.set(i, [out[i * 4], out[i * 4 + 1], out[i * 4 + 2], Lshown[i]]);
      for (let c = 0; c < 3; c++) out[i * 4 + c] = raw.data[i * 4 + c];
      Lshown[i] = Lraw[i];
    }
    result.revived += revived.length;
    if (input.trace && isPhotoShower(shower)) (result.revivedAt ??= []).push(...revived);
    if (tapBox && tapL === 'l1') pastePhoto('p3', x0, y0, tapBox.bw, tapBox.bh, tapBox.local, tapBox.thin);
    if (tapBox && tapL === 'l3') rimToWall(x0, y0, tapBox.bw, tapBox.bh, tapBox.local);
    if (tapBox && e1) darkTap('d3', x0, y0, tapBox.bw, tapBox.bh, tapBox.local, tapBox.thin);
    if (tapBox && e2) rimToWall(x0, y0, tapBox.bw, tapBox.bh, tapBox.local);
    const pastedHere = wallFix ? [...pastedNow] : [];
    if (tapBox && pasteFix)
      finishPaste(
        [pasteFix, ...spotFix],
        shower,
        false,
        x0,
        y0,
        tapBox.bw,
        tapBox.bh,
        tapBox.local,
        tapBox.thin,
      );
    if (tapBox && wallFix) fixWall(wallFix, revived, pastedHere, x0, y0, tapBox.bw, tapBox.bh, tapBox.local);
    if (base === 'band' || isPhotoShower(shower)) continue;
    // ②: the render's shower in the box (its own grid), its thin part, what still shows wall there.
    const bw = x1 - x0 + 1,
      bh = y1 - y0 + 1;
    const local = new Uint8Array(bw * bh);
    for (let y = y0; y <= y1; y++)
      for (let x = x0; x <= x1; x++) {
        const u = under(y * w + x);
        if (u < 0) continue;
        let differs = false;
        for (let c = 0; c < 3; c++)
          if (Math.abs(render[u * 4 + c] - design[u * 4 + c]) > HOSE_FINISH.differ) differs = true;
        if (differs) local[(y - y0) * bw + (x - x0)] = 1;
      }
    const thin = thinPart(local, bw, bh);
    // After ①: a pixel shows wall when it is within `wall` of the ring of the picture before ① (the
    // ring is the wall; ① only writes the model's hose pixels).
    const gone = new Uint8Array(bw * bh);
    for (let k = 0; k < thin.length; k++) {
      if (!thin[k]) continue;
      const i = (y0 + ((k / bw) | 0)) * w + x0 + (k % bw);
      if (Math.abs(Lshown[i] - ringShown(i)) < HOSE_FINISH.wall) gone[k] = 1;
    }
    const join = longGaps(gone, bw, bh);
    // The model's hose shown within `band` px of the render's thin part, off the design's lines: its colour.
    const thinNear = new Uint8Array(bw * bh);
    const B = HOSE_FINISH.band;
    for (let k = 0; k < thin.length; k++) {
      if (!thin[k]) continue;
      const lx = k % bw,
        ly = (k / bw) | 0;
      for (let ty = Math.max(0, ly - B); ty <= Math.min(bh - 1, ly + B); ty++)
        for (let tx = Math.max(0, lx - B); tx <= Math.min(bw - 1, lx + B); tx++) thinNear[ty * bw + tx] = 1;
    }
    const source: { x: number; y: number; lab: [number, number, number] }[] = [];
    for (let k = 0; k < thin.length; k++) {
      if (!thinNear[k]) continue;
      const lx = k % bw,
        ly = (k / bw) | 0;
      const i = (y0 + ly) * w + x0 + lx;
      if (!isDrawn(i) || Math.abs(Lshown[i] - ringShown(i)) <= HOSE_FINISH.drawn) continue;
      // Not a design line (grout, vein) within 1 px, as ① (step 148: cream grout on olive pulled the
      // joined colour to yellow).
      if (near(x0 + lx, y0 + ly, 1, isLine)) continue;
      source.push({ x: x0 + lx, y: y0 + ly, lab: rgbToLab(out[i * 4], out[i * 4 + 1], out[i * 4 + 2]) });
    }
    const renderL: number[] = [];
    for (let k = 0; k < thin.length; k++) {
      if (!thin[k]) continue;
      const u = under((y0 + ((k / bw) | 0)) * w + x0 + (k % bw));
      if (u >= 0) renderL.push(lightness(render, u));
    }
    const renderMid = median(renderL);
    const colourAt = (x: number, y: number) => {
      let pick = source.filter(
        (s) => Math.abs(s.x - x) <= HOSE_FINISH.near && Math.abs(s.y - y) <= HOSE_FINISH.near,
      );
      if (pick.length < HOSE_FINISH.min) pick = source;
      if (pick.length < HOSE_FINISH.min) return undefined;
      return [0, 1, 2].map((c) => median(pick.map((s) => s.lab[c]))) as [number, number, number];
    };
    // F2 decides every group on the picture after ① before any is written.
    const groups = groupsOf(join, bw, bh).filter((group) => !(fix('f2') && crossed(group, bw, bh, x0, y0)));
    const joinedHere = new Uint8Array(bw * bh);
    for (const group of groups)
      for (const k of group) {
        const x = x0 + (k % bw),
          y = y0 + ((k / bw) | 0);
        const i = y * w + x;
        const u = under(i);
        if (u < 0) continue;
        joinedHere[k] = 1;
        const target = colourAt(x, y);
        if (target) {
          const L = lightness(render, u) - renderMid + target[0];
          const [r, g, b] = labToRgb(Math.max(0, Math.min(100, L)), target[1], target[2]);
          out[i * 4] = r;
          out[i * 4 + 1] = g;
          out[i * 4 + 2] = b;
        } else {
          for (let c = 0; c < 3; c++) out[i * 4 + c] = render[u * 4 + c];
          result.plain++;
        }
        result.joined++;
      }
    result.gaps += groups.length;
    if (!f1Light(shower) || !groups.length) continue;
    // F1: ①'s pixels off the render's shower lying beside a join, running its way, go back.
    const revivedHere = new Uint8Array(bw * bh);
    for (const i of revived) revivedHere[(((i / w) | 0) - y0) * bw + (i % w) - x0] = 1;
    const R1 = HOSE_FINISH.besideTo;
    const back: number[] = [];
    for (const i of revived) {
      const lx = (i % w) - x0,
        ly = ((i / w) | 0) - y0;
      if (local[ly * bw + lx]) continue;
      const way = wayAt(revivedHere, bw, bh, lx, ly);
      if (Number.isNaN(way)) continue;
      let beside = false;
      for (let ty = Math.max(0, ly - R1); ty <= Math.min(bh - 1, ly + R1) && !beside; ty++)
        for (let tx = Math.max(0, lx - R1); tx <= Math.min(bw - 1, lx + R1) && !beside; tx++) {
          if (!joinedHere[ty * bw + tx]) continue;
          if (Math.max(Math.abs(tx - lx), Math.abs(ty - ly)) < HOSE_FINISH.besideFrom) continue;
          const joinWay = wayAt(joinedHere, bw, bh, tx, ty);
          if (Number.isNaN(joinWay) || wayOff(joinWay, way) > HOSE_FINISH.sameWay) continue;
          if (wayOff(joinWay, Math.atan2(ly - ty, lx - tx)) < HOSE_FINISH.besideAngle) continue;
          beside = true;
        }
      if (beside) back.push(i);
    }
    for (const i of back) {
      const [r, g, b, L] = before.get(i)!;
      out[i * 4] = r;
      out[i * 4 + 1] = g;
      out[i * 4 + 2] = b;
      Lshown[i] = L;
    }
    result.revived -= back.length;
  }
  if (others !== undefined) {
    const rect = (f: FluxFixture): Rect => [
      Math.floor(f.box[0] * w + frame.dx),
      Math.floor(f.box[1] * h + frame.dy),
      Math.ceil(f.box[2] * w + frame.dx),
      Math.ceil(f.box[3] * h + frame.dy),
    ];
    const drawn = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const u = under(i);
      if (isFixture(i)) drawn[i] = 1;
      else if (u >= 0)
        for (let c = 0; c < 3; c++)
          if (Math.abs(render[u * 4 + c] - design[u * 4 + c]) > HOSE_FINISH.differ) drawn[i] = 1;
    }
    const other = otherFixtures(
      drawn,
      w,
      h,
      showers.map(rect),
      fixtures.filter((f) => f.kind !== 'shower').map(rect),
      byEdge
        ? (from, to) => {
            const a = under(from),
              b = under(to);
            let far = 0;
            if (a >= 0 && b >= 0)
              for (let c = 0; c < 3; c++)
                far = Math.max(far, Math.abs(render[a * 4 + c] - render[b * 4 + c]));
            return far;
          }
        : undefined,
    );
    if (bodyMode)
      for (const shower of showers) {
        if (isPhotoShower(shower)) continue;
        const [x0, y0, x1, y1] = rect(shower);
        const body = new Uint8Array(n),
          whole = new Uint8Array(n);
        for (let y = Math.max(0, y0 - 1); y <= Math.min(h - 1, y1 + 1); y++)
          for (let x = Math.max(0, x0 - 1); x <= Math.min(w - 1, x1 + 1); x++) {
            const i = y * w + x;
            if (other[i] || !onPart(i)) continue;
            whole[i] = 1;
            if (isFixture(i)) body[i] = 1;
          }
        const done = pasteShowerBody({
          mode: bodyMode,
          out,
          width: w,
          height: h,
          render: movedBy(render, frame, w, h),
          design: movedBy(design, frame, w, h),
          body,
          thick: thickPart(body, w, h),
          whole,
          drawn,
          isWall,
        });
        result.body = {
          pasted: (result.body?.pasted ?? 0) + done.pasted,
          erased: (result.body?.erased ?? 0) + done.erased,
        };
      }
    for (let i = 0; i < n; i++) {
      if (!other[i] && (!others || drawn[i] || !near(i % w, (i / w) | 0, others, (q) => other[q] === 1)))
        continue;
      for (let c = 0; c < 3; c++) out[i * 4 + c] = shown.data[i * 4 + c];
    }
  }
  return result;
}
