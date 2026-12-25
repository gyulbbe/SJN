import { FLUX_PROMPT } from './contract';
import type {
  FluxCeiling,
  FluxFinish,
  FluxFixture,
  FluxFixtureKind,
  FluxRegionShape,
  FluxScene,
  FluxSurface,
} from './scene-contract';

/** Workers AI does not document a prompt limit; stay well inside typical text-encoder budgets. */
export const FLUX_PROMPT_MAX_CHARS = 2400;

/** English names of the fixture kinds, shared with the result check. */
export const FLUX_KIND_NOUNS: Record<FluxFixtureKind, string> = {
  toilet: 'toilet',
  basin: 'washbasin',
  vanity: 'bathroom vanity cabinet with a basin',
  bath: 'bathtub',
  shower: 'shower set',
  faucet: 'faucet',
  mirror: 'mirror',
  mirrorCabinet: 'mirror cabinet',
  wallCabinet: 'wall cabinet',
  wallShelf: 'wall shelf',
  glassPartition: 'glass shower partition',
  lowPartition: 'low partition wall',
  showerCurtain: 'shower curtain',
  door: 'door',
  window: 'window',
};
/** Small or easily confused objects first: they are the ones the model tends to replace. */
export const FLUX_KIND_PRIORITY: Record<FluxFixtureKind, number> = {
  toilet: 0,
  basin: 1,
  vanity: 1,
  bath: 2,
  shower: 3,
  faucet: 4,
  mirror: 5,
  mirrorCabinet: 5,
  wallCabinet: 6,
  wallShelf: 6,
  glassPartition: 7,
  lowPartition: 7,
  showerCurtain: 7,
  door: 8,
  window: 8,
};
const FACE_WORDS = { floor: 'floor', back: 'back wall', left: 'left wall', right: 'right wall' } as const;
/**
 * Where a fixture faces, said from the camera's side: image 0 may be seen from any of the four
 * sides of the room, and a wall's name (the room's own) is not where it appears in the picture, so
 * the direction is said as the picture shows it. `facing` is already relative to the camera
 * (describeFixture); the fixture's face does not change the words.
 */
export function facingPhrase(_face: FluxFixture['face'], facing: NonNullable<FluxFixture['facing']>): string {
  return {
    front: 'the camera',
    right: 'the right side of the picture',
    left: 'the left side of the picture',
    back: 'away from the camera',
  }[facing];
}

/** Whether a colour reads as grey/white/black (low saturation), the case the model tends to warm. */
function achromatic(hex: string) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    light = (max + min) / 2,
    delta = max - min;
  const saturation = delta === 0 ? 0 : delta / (1 - Math.abs(2 * light - 1));
  return saturation < 0.14 || delta < 0.06;
}

/**
 * A plain colour word plus the exact hex; FLUX.2 follows hex values in prompts. Very light greys
 * are "white": "off-white" read as cream or beige to the model (stage-3 white walls came back beige).
 */
export function colorWords(hex: string): string {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b),
    light = (max + min) / 2,
    delta = max - min;
  let word: string;
  if (achromatic(hex))
    word =
      light > 0.86
        ? 'white'
        : light > 0.6
          ? 'light grey'
          : light > 0.36
            ? 'grey'
            : light > 0.16
              ? 'dark grey'
              : 'black';
  else {
    const hue = max === r ? ((g - b) / delta + 6) % 6 : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4;
    const degrees = hue * 60;
    const name =
      degrees < 15 || degrees >= 345
        ? 'red'
        : degrees < 40
          ? light > 0.6
            ? 'beige'
            : 'brown'
          : degrees < 65
            ? light > 0.6
              ? 'cream'
              : 'olive'
            : degrees < 170
              ? 'green'
              : degrees < 200
                ? 'teal'
                : degrees < 255
                  ? 'blue'
                  : degrees < 290
                    ? 'purple'
                    : 'pink';
    word = `${light > 0.72 ? 'light ' : light < 0.3 ? 'dark ' : ''}${name}`;
  }
  return `${word} (${hex})`;
}

function place([left, top, right, bottom]: FluxFixture['box']) {
  const x = (left + right) / 2,
    y = (top + bottom) / 2;
  const horizontal = x < 0.36 ? 'left' : x > 0.64 ? 'right' : 'centre';
  const vertical = y < 0.36 ? 'upper' : y > 0.64 ? 'lower' : 'middle';
  return vertical === 'middle' && horizontal === 'centre'
    ? 'centre'
    : vertical === 'middle'
      ? `${horizontal} side`
      : horizontal === 'centre'
        ? `${vertical} centre`
        : `${vertical} ${horizontal}`;
}
const percent = (value: number) => Math.round(value * 100);

function fixtureSentence(fixture: FluxFixture, index: number, detailed: boolean): string {
  const noun = FLUX_KIND_NOUNS[fixture.kind];
  const forms = fixture.forms.length ? `${fixture.forms.join(', ')} ` : '';
  const [left, top, right, bottom] = fixture.box;
  const where = detailed
    ? `at the ${place(fixture.box)} of image 0 (x ${percent(left)}–${percent(right)}%, y ${percent(top)}–${percent(bottom)}%), on the ${FACE_WORDS[fixture.face]}`
    : `at the ${place(fixture.box)} of image 0`;
  const size = detailed
    ? `, about ${fixture.sizeMm.map((value) => Math.round(value)).join(' × ')} mm (W × H × D)`
    : '';
  // A fixture with an angle name says where it faces: the model must not turn it.
  const keep = fixture.facing
    ? `in the same place, size and direction, facing ${facingPhrase(fixture.face, fixture.facing)}`
    : 'in the same place and size';
  // A light ceramic whose colour is not said white (a photo product's average, "light grey"):
  // said white, glossy as semi-gloss, and that it is china, not metal (docs/fixture-material-20261118.md:
  // a light grey glossy toilet came back chrome). Ceramics already said white keep their sentence:
  // changed too, they came back worse in unseen pictures.
  const greyish =
    FLUX_CERAMIC_KINDS.includes(fixture.kind) &&
    isLightColor(fixture.color) &&
    !colorWords(fixture.color).startsWith('white');
  const finish = finishWord(fixture.finish);
  const china = greyish ? ` ${FLUX_CHINA_SENTENCE}` : '';
  return `${index}. A ${greyish ? 'white' : colorWords(fixture.color)} ${finish} ${forms}${noun} ${where}${size}. It must remain a ${noun} ${keep}.${china}`;
}

/**
 * A glossy or polished finish is said semi-gloss (docs/fixture-glare-20261119.md: with the soft light
 * sentence, the reviewer saw less glare on registered glossy tiles and ceramics, 4 better, 8 same, 0
 * worse). The scene still records the real finish.
 */
export function finishWord(finish: FluxFinish): FluxFinish {
  return finish === 'glossy' || finish === 'polished' ? 'semi-gloss' : finish;
}

/** The fixtures said as ceramic in the prompt (toilet, washbasin, bathtub). */
export const FLUX_CERAMIC_KINDS: readonly FluxFixtureKind[] = ['toilet', 'basin', 'bath'];
export const FLUX_CHINA_SENTENCE = 'It is vitreous china, not metal or chrome.';
/** Every channel at least 0xb0: a white ceramic, however grey the photo's average came out. */
function isLightColor(hex: string): boolean {
  return [1, 3, 5].every((k) => parseInt(hex.slice(k, k + 2), 16) >= 0xb0);
}

/**
 * One tile surface, colour first and held to image 0. `compact` keeps only the colour, for long
 * prompts: the colour sentence is the last thing to go. `soft` says a glossy or polished tile semi-gloss
 * (the fixture prompt since 2026-11-19); the empty-room prompts keep the finish as it is.
 */
function surfaceSentence(
  surface: FluxSurface,
  compact = false,
  soft = true,
  region?: RegionWords,
  /** Trial: its wall has a region, said just before. */
  outside = false,
): string {
  const faces = surface.faces.map((face) => FACE_WORDS[face]).join(' and ');
  if (region && surface.box) return regionSentence(surface, surface.box, faces, compact, region);
  const name = `${faces[0].toUpperCase()}${faces.slice(1)}${outside ? ' outside that area' : ''}`;
  const keep = keepColour(surface.color);
  // A region: one face's rectangle, said with where it is in image 0 so its tile does not spread.
  const area = surface.box
    ? `On the ${faces}, the rectangular area at x ${percent(surface.box[0])}–${percent(surface.box[2])}%, y ${percent(surface.box[1])}–${percent(surface.box[3])}% of image 0 has`
    : undefined;
  if (compact)
    return area
      ? `${area} ${colorWords(surface.color)} tiles. ${keep}`
      : `${name}: ${colorWords(surface.color)} tiles. ${keep}`;
  const tiles = tileWords(surface, soft);
  return area
    ? `${area} ${tiles}; the rest of the ${faces} keeps its own tiles. ${keep}`
    : `${name}: ${tiles}. ${keep}`;
}

const keepColour = (hex: string) =>
  achromatic(hex)
    ? `Keep this exact ${colorWords(hex).replace(/ \(.*$/, '')} as it appears in image 0; do not warm, yellow or tint it.`
    : 'Keep this exact colour as it appears in image 0; do not change its hue or saturation.';
function tileWords(surface: FluxSurface, soft: boolean): string {
  const grout =
    surface.groutMm > 0
      ? `, ${colorWords(surface.groutColor)} grout ${Math.round(surface.groutMm * 10) / 10} mm`
      : ', no visible grout';
  return `${colorWords(surface.color)} ${soft ? finishWord(surface.finish) : surface.finish} tiles, ${surface.tileMm.map((value) => Math.round(value)).join(' × ')} mm, ${surface.pattern === 'brick' ? 'staggered' : 'grid'} layout${grout}`;
}

/** Trial (FluxPromptTuning.regionText): what a region's sentence also says. */
type RegionWords = { shape?: string };
/**
 * The trial's sentence of a region, said before its wall's: its colour is held to its rectangle, and the last
 * thing said is the wall's own tile and colour (docs/band-wall-20261224.md: today's ends on the region's colour
 * right after naming the rest of the wall, and the model painted the whole wall with it).
 */
function regionSentence(
  surface: FluxSurface,
  box: NonNullable<FluxSurface['box']>,
  face: string,
  compact: boolean,
  { shape }: RegionWords,
): string {
  const at = `x ${percent(box[0])}–${percent(box[2])}%, y ${percent(box[1])}–${percent(box[3])}% of image 0`;
  const area = shape ? `${shape} (${at})` : `the rectangle at ${at}`;
  const word = colorWords(surface.color).replace(/ \(.*$/, '');
  const tiles = compact ? `${colorWords(surface.color)} tiles` : tileWords(surface, true);
  return `On the ${face}, only ${area} has ${tiles}; keep this ${word} inside that area only.`;
}

/**
 * Trial: where a wall of the room appears in the picture, by the camera's side (0 the front, 90 the right,
 * 180 the back, −90 the left): said with the same words, "back wall" the one facing the camera. The walls
 * between the camera and the room are cut away and get no name.
 */
export function pictureWall(
  face: FluxSurface['faces'][number],
  azimuth: number,
): FluxSurface['faces'][number] | undefined {
  if (face === 'floor') return face;
  const turn = ((Math.round(azimuth / 90) % 4) + 4) % 4;
  const seen = (
    {
      back: ['back', 'right', undefined, 'left'],
      left: ['left', 'back', 'right', undefined],
      right: ['right', undefined, 'left', 'back'],
    } as const
  )[face];
  return seen[turn];
}
const SHAPE_WORDS: Record<FluxRegionShape, string> = {
  low: 'the low horizontal band along the bottom of the wall',
  top: 'the horizontal band along the top of the wall',
  middle: 'the narrow horizontal band across the middle of the wall',
  vertical: 'the narrow vertical band from the top to the bottom of the wall',
  patch: 'the one small rectangle on the wall',
};
type RegionPlace = { left: number; top: number; right: number; bottom: number };
/** Trial: a region's shape on its wall, from its place on the face (0–1, top = 0). */
export function regionShape(at: RegionPlace): FluxRegionShape {
  const wide = at.right - at.left,
    high = at.bottom - at.top;
  if (wide > 0.9 && high < 0.6) return at.bottom > 0.95 ? 'low' : at.top < 0.05 ? 'top' : 'middle';
  return high > 0.9 && wide < 0.6 ? 'vertical' : 'patch';
}
export const regionShapeWords = (at: RegionPlace): string => SHAPE_WORDS[regionShape(at)];
/** Whether a design has a region, or walls of different tiles: the rooms the trial's sentences change. */
export function hasMixedWalls(scene: FluxScene): boolean {
  return (
    scene.surfaces.some((surface) => surface.box) ||
    scene.surfaces.filter((surface) => surface.faces.some((face) => face !== 'floor')).length > 1
  );
}
/** The scene with its walls named by where the picture shows them (pictureWall). */
function namedAsSeen(scene: FluxScene, azimuth: number): { scene: FluxScene; kept: number[] } {
  const kept: number[] = [];
  const surfaces = scene.surfaces.flatMap((surface, index) => {
    const faces = surface.faces.flatMap((face) => pictureWall(face, azimuth) ?? []);
    if (!faces.length) return [];
    kept.push(index);
    return [
      { ...surface, faces: (['floor', 'left', 'back', 'right'] as const).filter((f) => faces.includes(f)) },
    ];
  });
  const fixtures = scene.fixtures.map((fixture) => ({
    ...fixture,
    face: pictureWall(fixture.face, azimuth) ?? fixture.face,
  }));
  return { scene: { ...scene, surfaces, fixtures }, kept };
}

/** A view that shows the ceiling: said plainly, as it is, so the model has nothing to invent there. */
export function ceilingSentence(ceiling: FluxCeiling): string {
  if (ceiling.material === 'smc')
    return `The ceiling is a moulded ${colorWords(ceiling.color)} SMC bathroom ceiling with ${ceiling.light === 'none' ? 'no light fixture' : 'one flat square light panel'}.`;
  return `The ceiling is plain ${colorWords(ceiling.color)} paint with one flat square light panel.`;
}

/**
 * A view from outside with the near walls cut away (the AI export's orbit view). Said right after
 * the fixed instruction so the model weighs it early, and never dropped when the prompt is long:
 * given a bare margin before, the model built walls, glass partitions and windows in it.
 */
export const FLUX_CUTAWAY_SENTENCE =
  'Image 0 is a cutaway view of the room seen from outside: the walls facing the camera were removed on purpose. Do not add any wall, glass, door, window or object on the open side or in the plain white background around the room; keep the background plain white.';

/**
 * The composite export's instruction: the room is sent without fixtures and they are put back on
 * top afterwards, so nothing may be drawn in it. No fixture is described (a described fixture gets
 * drawn); what must not be added is named instead. With placeholders, the grey stand-ins stay grey.
 */
export const FLUX_EMPTY_ROOM_PROMPT = `Edit image 0 into a photorealistic photograph of the same bathroom interior, photographed on site by an architectural photographer. Preserve exactly the camera viewpoint, framing, room geometry, walls, floor and ceiling. Preserve the selected materials, tile colors, tile dimensions, grout pattern and spacing. The room has no fixtures and no furniture: do not add a shower, shower head, glass partition, faucet, shelf, toilet, washbasin, bathtub, cabinet, mirror, towel rail, window, door or any furniture. Only improve photographic realism: physically plausible lighting, soft shadows and subtle material texture. Natural exposure and neutral white balance. Do not add people, text, labels or watermarks.`;
export const FLUX_PLACEHOLDER_SENTENCE =
  'The flat grey shapes are placeholders for fixtures that are added later: keep each one in the same place and size as a plain matte grey shape with a soft contact shadow, and do not turn it into an object.';
function buildEmptyRoomPrompt(scene: FluxScene, mode: NonNullable<FluxScene['mode']>): string {
  const compose = (compact: boolean) =>
    [
      FLUX_EMPTY_ROOM_PROMPT,
      scene.view === 'cutaway' ? FLUX_CUTAWAY_SENTENCE : '',
      mode === 'placeholders' ? FLUX_PLACEHOLDER_SENTENCE : '',
      ...scene.surfaces.map((surface) => surfaceSentence(surface, compact, false)),
      scene.ceiling ? ceilingSentence(scene.ceiling) : '',
    ]
      .filter(Boolean)
      .join(' ');
  const text = compose(false);
  if (text.length <= FLUX_PROMPT_MAX_CHARS) return text;
  const short = compose(true);
  return short.length <= FLUX_PROMPT_MAX_CHARS ? short : short.slice(0, FLUX_PROMPT_MAX_CHARS);
}

/**
 * Bathroom objects the model drew although the design had none (trials 11-04 to 11-13: glass screens,
 * towel bars, paper holders, hooks, door handles), each with the placed kinds that make it part of the
 * design, so it is not named then. `short` is the compact form's word ('' leaves it out there).
 */
const FLUX_ADDED_OBJECTS: { words: string; short: string; unless: readonly FluxFixtureKind[] }[] = [
  { words: 'toilet-paper holder', short: 'toilet-paper holder', unless: [] },
  { words: 'towel bar', short: 'towel bar', unless: [] },
  { words: 'hook', short: '', unless: [] },
  { words: 'shelf', short: 'shelf', unless: ['wallShelf'] },
  { words: 'mirror', short: 'mirror', unless: ['mirror', 'mirrorCabinet'] },
  { words: 'wall cabinet', short: '', unless: ['wallCabinet', 'mirrorCabinet', 'vanity'] },
  { words: 'glass shower screen', short: 'glass screen', unless: ['glassPartition', 'showerCurtain'] },
  { words: 'window', short: 'window', unless: ['window'] },
  { words: 'door', short: 'door', unless: ['door'] },
  { words: 'door handle', short: 'handle', unless: ['door'] },
];
/**
 * The sentence naming those objects for a design's placed kinds, put at the very end of the prompt:
 * on the 2026-11-14 trial it cut the results with an added object from 3 of 16 to 1 of 16 (the user's
 * rating; 6 to 3 on mine) with realism and design unchanged. Before the fixtures (right after the
 * cutaway sentence) it made the model drop placed washbasins (docs/extra-ai-trials-20261114.md).
 * `compact` is for long prompts.
 */
export function addedObjectsSentence(placed: readonly FluxFixtureKind[]): { full: string; compact: string } {
  const named = FLUX_ADDED_OBJECTS.filter((item) => !item.unless.some((kind) => placed.includes(kind)));
  const list = (words: string[]) =>
    words.length > 1 ? `${words.slice(0, -1).join(', ')} or ${words.at(-1)}` : (words[0] ?? '');
  const second = [placed.includes('toilet') ? 'toilet' : '', placed.includes('basin') ? 'washbasin' : '']
    .filter(Boolean)
    .join(' or ');
  return {
    full: `These objects are not in this design and must not appear anywhere in the picture: no ${list(named.map((item) => item.words))}${second ? `, and no second ${second}` : ''}.`,
    compact: `No ${list(named.map((item) => item.short).filter(Boolean))} anywhere${second ? `; no second ${second}` : ''}.`,
  };
}

/**
 * Deterministic: the same scene always yields the same text. The walls' and floor's colours come
 * right after the fixed instruction (the model weighs early text more; a cutaway view's sentence
 * before them), then the ceiling when shown, the fixtures in the order given, the count summary and,
 * with fixtures, the sentence naming the objects not to add.
 */
/** Options of the prompt (item 7); absent: the app's own. */
export type FluxPromptTuning = {
  /**
   * Shorten the tile sentences (their compact form) before any fixture loses its place and size: a
   * basin said without them was redrawn as another shape (docs/basin-photo-20261203.md). Absent: only
   * in a scene with a photo basin standing on the floor (hasFloorPhotoBasin); every other scene's
   * prompt is as before, to the letter.
   */
  detailFirst?: boolean;
  /**
   * Trial (backlog 62, docs/band-wall-20261224.md): the sentences of a room with a region or walls of different
   * tiles (hasMixedWalls); every other room's prompt is as without it, to the letter.
   *   P0  no sentence for a region
   *   P1  a region said before its wall and held to its rectangle, so the wall's own tile and colour come last
   *   P2  P1, and the walls named by where the picture shows them (`azimuth`)
   *   P3  P2, and the region's shape in words (`shapes`, by surface index)
   */
  regionText?: 'P0' | 'P1' | 'P2' | 'P3';
  azimuth?: number;
  shapes?: readonly (string | undefined)[];
};

/** A photo basin standing on the floor: scene.ts says it "floor-standing" (a standard model "pedestal"). */
export function hasFloorPhotoBasin(scene: FluxScene): boolean {
  return scene.fixtures.some(
    (fixture) =>
      fixture.kind === 'basin' && fixture.face === 'floor' && fixture.forms.includes('floor-standing'),
  );
}

/** A request that says where the camera looks from asks for P3; one without it gets today's sentences. */
function sentTuning(scene: FluxScene | undefined): FluxPromptTuning {
  if (scene?.azimuth === undefined) return {};
  return {
    regionText: 'P3',
    azimuth: scene.azimuth,
    shapes: scene.surfaces.map((surface) => surface.shape && SHAPE_WORDS[surface.shape]),
  };
}

export function buildFluxPrompt(described: FluxScene | undefined, given: FluxPromptTuning = {}): string {
  const tuning = { ...sentTuning(described), ...given };
  if (described?.mode) return buildEmptyRoomPrompt(described, described.mode);
  let scene = described;
  const words = new Map<FluxSurface, RegionWords>(),
    holders = new Set<FluxSurface>();
  if (scene && tuning.regionText && hasMixedWalls(scene)) {
    const plan = tuning.regionText;
    if (plan === 'P0') scene = { ...scene, surfaces: scene.surfaces.filter((surface) => !surface.box) };
    else {
      const seen =
        plan === 'P1'
          ? { scene, kept: scene.surfaces.map((_, i) => i) }
          : namedAsSeen(scene, tuning.azimuth ?? 0);
      seen.scene.surfaces.forEach((surface, i) => {
        if (!surface.box) return;
        const shape = plan === 'P3' ? tuning.shapes?.[seen.kept[i]] : undefined;
        words.set(surface, shape ? { shape } : {});
      });
      // The regions first, then the walls they are on.
      const on = (surface: FluxSurface) =>
        !surface.box && [...words.keys()].some((region) => surface.faces.includes(region.faces[0]));
      const { surfaces } = seen.scene;
      for (const surface of surfaces) if (on(surface)) holders.add(surface);
      scene = {
        ...seen.scene,
        surfaces: [
          ...surfaces.filter((surface) => !surface.box && !holders.has(surface)),
          ...words.keys(),
          ...holders,
        ],
      };
    }
  }
  const cutaway = scene?.view === 'cutaway' ? FLUX_CUTAWAY_SENTENCE : '';
  if (!scene || (!scene.fixtures.length && !scene.surfaces.length && !scene.ceiling))
    return [FLUX_PROMPT, cutaway].filter(Boolean).join(' ');
  const counts = new Map<string, number>();
  for (const fixture of scene.fixtures)
    counts.set(FLUX_KIND_NOUNS[fixture.kind], (counts.get(FLUX_KIND_NOUNS[fixture.kind]) ?? 0) + 1);
  const summary = scene.fixtures.length
    ? `Image 0 contains exactly these fixtures: ${[...counts].map(([noun, count]) => `${count} ${noun}${count > 1 ? 's' : ''}`).join(', ')}. Each one keeps its type, position, size, shape and colour; no fixture turns into a different object and nothing is added.`
    : '';
  type Step = [listed: number, detailed: number, compact: boolean];
  const compose = ([listed, detailed, compact]: Step, added = '') =>
    [
      FLUX_PROMPT,
      cutaway,
      ...scene.surfaces.map((surface) =>
        surfaceSentence(surface, compact, true, words.get(surface), holders.has(surface)),
      ),
      scene.ceiling ? ceilingSentence(scene.ceiling) : '',
      ...scene.fixtures.slice(0, listed).map((fixture, i) => fixtureSentence(fixture, i + 1, i < detailed)),
      summary,
      added,
    ]
      .filter(Boolean)
      .join(' ');
  const fits = (text: string) => text.length <= FLUX_PROMPT_MAX_CHARS;
  // From the longest prompt to the shortest: the least important fixture's detail first, then fewer
  // fixtures, then only the tile colours. The summary with every count and the colours always stay.
  const all = scene.fixtures.length;
  const steps: Step[] = [];
  if (tuning.detailFirst ?? hasFloorPhotoBasin(scene)) {
    steps.push([all, all, false]);
    for (let detailed = all; detailed >= 0; detailed--) steps.push([all, detailed, true]);
  } else for (let detailed = all; detailed >= 0; detailed--) steps.push([all, detailed, false]);
  for (let listed = all - 1; listed >= 0; listed--) steps.push([listed, 0, false]);
  steps.push([0, 0, true]);
  const first = steps.findIndex((step) => fits(compose(step)));
  if (first < 0) return compose(steps.at(-1)!).slice(0, FLUX_PROMPT_MAX_CHARS);
  if (!all) return compose(steps[first]);
  // The added-objects sentence: whole where the prompt fits as it would without it, otherwise its
  // compact form, and only then shorter fixtures (the trial's order). Left out if nothing fits.
  const added = addedObjectsSentence(scene.fixtures.map((fixture) => fixture.kind));
  const whole = compose(steps[first], added.full);
  if (fits(whole)) return whole;
  for (const step of steps.slice(first)) {
    const text = compose(step, added.compact);
    if (fits(text)) return text;
  }
  return compose(steps[first]);
}
