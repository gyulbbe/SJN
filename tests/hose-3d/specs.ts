/**
 * Step 146 (docs/hose-3d-20261208.md): scenes with the app's standard-model showers whose hose is a tube
 * hanging off the wall (src/lib/reconstruction/templates.ts showerVariant), at the app's default sizes
 * (fixture-variants.ts showerVariantDefaults), on the four registered tiles of the side-tile scenes, on the
 * back wall and on a side wall, each beside a registered toilet or the standard wall-hung basin; and, for
 * comparison, the public catalogue's photo shower (라우치 미스틱 3037N, a flat picture on the wall).
 * Chosen with SIDE_TILE_SPECS=hose (tests/side-tile-ai/specs.ts).
 */
import type { SceneSpec, StandardSpec } from '../export-photoreal/scene-builder';
import { SHOWER } from '../side-tile-ai/specs';
import { TILES, TOILETS } from '../side-tile-ai/needed.mjs';

const ROOM = { widthMm: 2400, depthMm: 2400, heightMm: 2400 };
type Variant = 'handheld-rail' | 'handheld-wall' | 'hand-spray' | 'overhead-set';
/** showerVariantDefaults (2026-12-08). */
const SIZE: Record<Variant, { widthMm: number; heightMm: number; depthMm: number; baseHeightMm: number }> = {
  'hand-spray': { widthMm: 180, heightMm: 450, depthMm: 120, baseHeightMm: 450 },
  'handheld-rail': { widthMm: 250, heightMm: 1000, depthMm: 250, baseHeightMm: 850 },
  'overhead-set': { widthMm: 350, heightMm: 1300, depthMm: 500, baseHeightMm: 750 },
  'handheld-wall': { widthMm: 350, heightMm: 1100, depthMm: 150, baseHeightMm: 800 },
};
const SHORT: Record<Variant, string> = {
  'handheld-rail': 'rail',
  'handheld-wall': 'wall',
  'hand-spray': 'spray',
  'overhead-set': 'set',
};
const shower = (variant: Variant, face: 'back' | 'left' | 'right', u: number): StandardSpec => ({
  id: 'shower',
  kind: 'shower',
  face,
  u,
  v: 0.3,
  ...SIZE[variant],
  color: '#c8ccd0',
  extra: { showerVariant: variant },
});
const BASIN: StandardSpec = {
  id: 'basin',
  kind: 'basin',
  face: 'back',
  u: 0.72,
  v: 0.62,
  widthMm: 520,
  heightMm: 380,
  depthMm: 420,
  baseHeightMm: 780,
  extra: { basinVariant: 'wall' },
};
const WALLS = {
  white: { wall: TILES.white, floor: TILES.stoneFloor, toilet: TOILETS.hsc606 },
  beige: { wall: TILES.beige, floor: TILES.greyFloor, toilet: TOILETS.lc3100j },
  olive: { wall: TILES.olive, floor: TILES.greyFloor, toilet: TOILETS.lc3200 },
  black: { wall: TILES.black, floor: TILES.stoneFloor, toilet: TOILETS.lc2200 },
  // Step 150: the two grey tiles of the saved catalogue on the walls (66517 grey glossy, FOR-GRIGIO stone).
  grey: { wall: TILES.greyFloor, floor: TILES.stoneFloor, toilet: TOILETS.lc3100j },
  stone: { wall: TILES.stoneFloor, floor: TILES.greyFloor, toilet: TOILETS.hsc606 },
};
type Draft = {
  variant: Variant | 'photo';
  wall: keyof typeof WALLS;
  face: 'back' | 'left' | 'right';
  beside: 'toilet' | 'basin';
  /** Step 160: the shower's place on its wall (absent: back 0.3, a side wall 0.5); in the scene id. */
  u?: number;
};
export const DRAFTS: Draft[] = [
  { variant: 'handheld-rail', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'beige', face: 'left', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'beige', face: 'right', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'olive', face: 'back', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'olive', face: 'left', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'black', face: 'back', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'black', face: 'left', beside: 'basin' },
  { variant: 'hand-spray', wall: 'beige', face: 'back', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'olive', face: 'right', beside: 'basin' },
  { variant: 'photo', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'black', face: 'back', beside: 'toilet' },
];
/**
 * Step 150 (11절): scenes nobody has seen, for the blind sheet 8 of `mix-light`. Light walls: the four
 * variants on white, beige and the two grey tiles, back and side walls, beside a toilet or the basin (16);
 * the photo shower on light walls (3); olive and black (4, the byte check). SIDE_TILE_SPECS=hose2.
 */
export const DRAFTS_150: Draft[] = [
  { variant: 'handheld-rail', wall: 'white', face: 'left', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'white', face: 'right', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'white', face: 'left', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'white', face: 'back', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'beige', face: 'back', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'beige', face: 'back', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'beige', face: 'right', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'beige', face: 'left', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'grey', face: 'back', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'grey', face: 'left', beside: 'basin' },
  { variant: 'hand-spray', wall: 'grey', face: 'back', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'grey', face: 'right', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'stone', face: 'right', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'stone', face: 'back', beside: 'basin' },
  { variant: 'hand-spray', wall: 'stone', face: 'left', beside: 'basin' },
  { variant: 'overhead-set', wall: 'stone', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'beige', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'toilet' },
  // Added after the first answers: the grey 66517 wall measured L* 49–55, under the threshold.
  { variant: 'photo', wall: 'stone', face: 'back', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'olive', face: 'back', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'olive', face: 'left', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'black', face: 'right', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'black', face: 'back', beside: 'basin' },
];
/**
 * Step 152 (13절): dark-wall scenes nobody has seen, for the blind sheet 9. Olive and black (6 each) and the
 * grey 66517 (4), the four variants on back and side walls beside a toilet or the basin; the photo shower
 * on the three dark walls (3); two light walls (the byte check). No other registered tile under L* 55 is
 * in this checkout's catalogue cache. SIDE_TILE_SPECS=hose3.
 */
export const DRAFTS_152: Draft[] = [
  { variant: 'handheld-rail', wall: 'olive', face: 'back', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'olive', face: 'right', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'olive', face: 'left', beside: 'basin' },
  { variant: 'overhead-set', wall: 'olive', face: 'right', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'olive', face: 'right', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'olive', face: 'left', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'black', face: 'left', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'black', face: 'right', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'black', face: 'back', beside: 'basin' },
  { variant: 'overhead-set', wall: 'black', face: 'left', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'black', face: 'right', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'black', face: 'back', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'grey', face: 'left', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'grey', face: 'right', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'grey', face: 'left', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'grey', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'olive', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'black', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'white', face: 'right', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'beige', face: 'left', beside: 'basin' },
];
export const sceneId = (d: Draft) =>
  `${d.variant === 'photo' ? 'photo' : SHORT[d.variant]}-${d.wall}-${d.face}-${d.beside}${d.u === undefined ? '' : `-u${Math.round(d.u * 100)}`}`;

export function hoseSpecs(materialIds: readonly string[], drafts: Draft[] = DRAFTS): SceneSpec[] {
  const one = (prefix: string) => {
    const found = materialIds.filter((id) => id.startsWith(prefix));
    if (found.length !== 1) throw new Error(`material ${prefix}: ${found.length} matches`);
    return found[0];
  };
  return drafts.map((d) => {
    const w = WALLS[d.wall];
    const u = d.u ?? (d.face === 'back' ? 0.3 : 0.5);
    const standard: StandardSpec[] = [];
    const products: SceneSpec['products'] = [];
    if (d.variant === 'photo')
      // Step 159: on the draft's wall (back u 0.3 as before; a side wall at u 0.5).
      products.push({ id: 'photo-shower', materialId: one(SHOWER), face: d.face, u, v: 0.45 });
    else standard.push(shower(d.variant, d.face, u));
    if (d.beside === 'basin') standard.push(BASIN);
    else products.push({ id: 'photo-toilet', materialId: one(w.toilet), face: 'floor', u: 0.72, v: 0.2 });
    return {
      id: sceneId(d),
      label: `hose 3D ${d.variant} ${d.wall} ${d.face} + ${d.beside}`,
      room: ROOM,
      wall: one(w.wall),
      floor: one(w.floor),
      ...(standard.length ? { standard } : {}),
      products,
      azimuth: 0,
    };
  });
}
/**
 * Step 155 (15절): scenes nobody has seen, for the blind sheet 10 (the leftover flaws). Overhead sets and
 * hand sprays on light walls (white, beige, stone: 6) and dark walls (olive, black, grey 66517: 6); rails and
 * wall holders on two light and two dark walls; the photo shower on three light and three dark walls. Back
 * and side walls, beside a toilet or the basin. SIDE_TILE_SPECS=hose4, seed 155155.
 */
export const DRAFTS_155: Draft[] = [
  { variant: 'overhead-set', wall: 'white', face: 'right', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'beige', face: 'back', beside: 'basin' },
  { variant: 'overhead-set', wall: 'stone', face: 'left', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'white', face: 'back', beside: 'basin' },
  { variant: 'hand-spray', wall: 'beige', face: 'left', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'stone', face: 'right', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'olive', face: 'back', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'black', face: 'right', beside: 'basin' },
  { variant: 'overhead-set', wall: 'grey', face: 'left', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'olive', face: 'right', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'black', face: 'left', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'grey', face: 'back', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'beige', face: 'left', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'white', face: 'back', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'black', face: 'back', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'olive', face: 'right', beside: 'basin' },
  { variant: 'photo', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'beige', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'stone', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'olive', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'black', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'toilet' },
];
/**
 * Step 156 (16절): light-wall scenes nobody has seen, for the blind sheet 11 (`rest-light`). The four
 * standard variants on white, beige and stone, back and side walls, beside a toilet or the basin (20); two
 * dark walls and a photo shower (the byte check). SIDE_TILE_SPECS=hose5, seed 156156.
 */
export const DRAFTS_156: Draft[] = [
  { variant: 'overhead-set', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'white', face: 'left', beside: 'basin' },
  { variant: 'overhead-set', wall: 'beige', face: 'right', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'beige', face: 'left', beside: 'basin' },
  { variant: 'overhead-set', wall: 'stone', face: 'back', beside: 'basin' },
  { variant: 'hand-spray', wall: 'white', face: 'right', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'beige', face: 'back', beside: 'basin' },
  { variant: 'hand-spray', wall: 'beige', face: 'right', beside: 'basin' },
  { variant: 'hand-spray', wall: 'stone', face: 'left', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'stone', face: 'back', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'white', face: 'right', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'beige', face: 'right', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'stone', face: 'left', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'stone', face: 'back', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'white', face: 'left', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'beige', face: 'left', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'beige', face: 'right', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'stone', face: 'right', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'stone', face: 'left', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'olive', face: 'left', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'black', face: 'right', beside: 'toilet' },
  { variant: 'photo', wall: 'beige', face: 'back', beside: 'toilet' },
];
/**
 * Step 158 (18절): dark-wall scenes nobody has seen, for the blind sheet 12 (`dark2`). The four standard
 * variants on olive, black and grey 66517, back and side walls, beside a toilet or the basin (20); two light
 * walls and a dark-wall photo shower (the byte check). SIDE_TILE_SPECS=hose6, seed 158158.
 */
export const DRAFTS_158: Draft[] = [
  { variant: 'overhead-set', wall: 'olive', face: 'left', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'black', face: 'back', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'black', face: 'right', beside: 'basin' },
  { variant: 'overhead-set', wall: 'grey', face: 'right', beside: 'basin' },
  { variant: 'overhead-set', wall: 'grey', face: 'left', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'olive', face: 'left', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'olive', face: 'right', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'black', face: 'back', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'black', face: 'left', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'grey', face: 'back', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'olive', face: 'back', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'olive', face: 'right', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'black', face: 'left', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'black', face: 'right', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'grey', face: 'left', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'olive', face: 'back', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'olive', face: 'left', beside: 'basin' },
  { variant: 'hand-spray', wall: 'black', face: 'right', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'black', face: 'left', beside: 'basin' },
  { variant: 'hand-spray', wall: 'grey', face: 'right', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'white', face: 'left', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'beige', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'black', face: 'back', beside: 'toilet' },
];
/**
 * Step 159 (19절): dark-wall photo showers nobody has seen, for the blind sheet 13 (`photo-dark`). The one
 * registered photo shower (라우치 미스틱 3037N) on black, grey 66517 and olive, on the back wall beside a toilet
 * or the basin and on the side walls (15); two light-wall photo showers and two dark-wall standard ones (the
 * byte check). SIDE_TILE_SPECS=hose7, seed 159159.
 */
export const DRAFTS_159: Draft[] = [
  ...(['black', 'grey', 'olive'] as const).flatMap((wall): Draft[] => [
    { variant: 'photo', wall, face: 'back', beside: 'toilet' },
    { variant: 'photo', wall, face: 'back', beside: 'basin' },
    { variant: 'photo', wall, face: 'left', beside: 'toilet' },
    { variant: 'photo', wall, face: 'left', beside: 'basin' },
    { variant: 'photo', wall, face: 'right', beside: 'basin' },
  ]),
  { variant: 'photo', wall: 'white', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'beige', face: 'left', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'black', face: 'back', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'olive', face: 'left', beside: 'basin' },
];
/**
 * Step 160 (20절): dark-wall photo showers nobody has seen, for the blind sheet 13 (`photo-dark`). Black and
 * olive on the back and both side walls beside a toilet or the basin (12); grey 66517 on the back wall only
 * (its side walls measure L* 56–57, a light wall), also at u 0.6 (4); two light-wall photo showers and two
 * dark-wall standard ones (the byte check). SIDE_TILE_SPECS=hose8, seed 160160.
 */
export const DRAFTS_160: Draft[] = [
  ...(['black', 'olive'] as const).flatMap((wall): Draft[] =>
    (['back', 'left', 'right'] as const).flatMap((face): Draft[] => [
      { variant: 'photo', wall, face, beside: 'toilet' },
      { variant: 'photo', wall, face, beside: 'basin' },
    ]),
  ),
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'toilet', u: 0.6 },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'basin', u: 0.6 },
  { variant: 'photo', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'beige', face: 'right', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'black', face: 'left', beside: 'basin' },
  { variant: 'overhead-set', wall: 'olive', face: 'back', beside: 'toilet' },
];
/**
 * Step 162 (22절): scenes nobody has seen, for blind sheet 14 (photo-tap). Light-wall photo showers (8): white,
 * beige and stone, back and side walls, beside a toilet or the basin; dark-wall photo showers (8): black,
 * grey (back, u 0.3) and olive, back and side walls; a light and a dark standard shower (the byte check).
 * SIDE_TILE_SPECS=hose9, seed 162162.
 */
export const DRAFTS_162: Draft[] = [
  { variant: 'photo', wall: 'white', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'white', face: 'left', beside: 'toilet' },
  { variant: 'photo', wall: 'beige', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'beige', face: 'right', beside: 'toilet' },
  { variant: 'photo', wall: 'stone', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'stone', face: 'left', beside: 'basin' },
  { variant: 'photo', wall: 'white', face: 'right', beside: 'basin' },
  { variant: 'photo', wall: 'beige', face: 'left', beside: 'toilet' },
  { variant: 'photo', wall: 'black', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'black', face: 'right', beside: 'basin' },
  { variant: 'photo', wall: 'black', face: 'left', beside: 'toilet' },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'olive', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'olive', face: 'left', beside: 'toilet' },
  { variant: 'photo', wall: 'olive', face: 'right', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'white', face: 'back', beside: 'basin' },
  { variant: 'hand-spray', wall: 'black', face: 'back', beside: 'toilet' },
];
/** Step 166 (docs/hose-3d-20261208.md 25.1): photo showers for the pasted photo's grain and colour, seed 166166. */
export const DRAFTS_166: Draft[] = [
  { variant: 'photo', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'white', face: 'right', beside: 'basin' },
  { variant: 'photo', wall: 'beige', face: 'left', beside: 'basin' },
  { variant: 'photo', wall: 'beige', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'stone', face: 'right', beside: 'toilet' },
  { variant: 'photo', wall: 'stone', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'black', face: 'left', beside: 'basin' },
  { variant: 'photo', wall: 'black', face: 'right', beside: 'toilet' },
  { variant: 'photo', wall: 'black', face: 'right', beside: 'basin' },
  { variant: 'photo', wall: 'black', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'grey', face: 'left', beside: 'basin' },
  { variant: 'photo', wall: 'olive', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'olive', face: 'left', beside: 'basin' },
  { variant: 'photo', wall: 'olive', face: 'right', beside: 'toilet' },
  { variant: 'photo', wall: 'olive', face: 'back', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'white', face: 'back', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'black', face: 'back', beside: 'toilet' },
];

/** Step 168 (27절): seed 168168, 16 photo showers (light 8 with the stone front-wall toilet and 4 front walls, dark
 * 8 with the black front-wall toilet and basin) and two standard showers (light, dark) for the byte check. */
export const DRAFTS_168: Draft[] = [
  { variant: 'photo', wall: 'stone', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'white', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'beige', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'stone', face: 'left', beside: 'basin' },
  { variant: 'photo', wall: 'white', face: 'right', beside: 'toilet' },
  { variant: 'photo', wall: 'beige', face: 'left', beside: 'toilet' },
  { variant: 'photo', wall: 'beige', face: 'right', beside: 'basin' },
  { variant: 'photo', wall: 'black', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'black', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'black', face: 'left', beside: 'toilet' },
  { variant: 'photo', wall: 'black', face: 'right', beside: 'basin' },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'grey', face: 'right', beside: 'toilet' },
  { variant: 'photo', wall: 'olive', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'olive', face: 'left', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'beige', face: 'back', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'olive', face: 'back', beside: 'basin' },
];

/** Step 170 (29절): seed 170170, 16 photo showers (light 8 with the white front-wall basin and the stone front-wall
 * toilet, dark 8 with the black front-wall toilet and basin; front and side walls, beside toilets and basins) and
 * two standard showers (light, dark) for the byte check. */
export const DRAFTS_170: Draft[] = [
  { variant: 'photo', wall: 'white', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'stone', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'beige', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'white', face: 'left', beside: 'toilet' },
  { variant: 'photo', wall: 'stone', face: 'right', beside: 'basin' },
  { variant: 'photo', wall: 'beige', face: 'left', beside: 'basin' },
  { variant: 'photo', wall: 'white', face: 'right', beside: 'basin' },
  { variant: 'photo', wall: 'stone', face: 'left', beside: 'toilet' },
  { variant: 'photo', wall: 'black', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'black', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'black', face: 'right', beside: 'toilet' },
  { variant: 'photo', wall: 'black', face: 'left', beside: 'basin' },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'grey', face: 'left', beside: 'basin' },
  { variant: 'photo', wall: 'olive', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'olive', face: 'right', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'grey', face: 'back', beside: 'basin' },
];

/** Step 171 (30절): seed 171171, 16 photo showers (light 12 with the white front-wall basin and the stone
 * front-wall toilet, 8 of them on the front wall; dark 4 for the byte check) and two standard showers (light,
 * dark). */
export const DRAFTS_171: Draft[] = [
  { variant: 'photo', wall: 'white', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'stone', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'stone', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'beige', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'beige', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'white', face: 'back', beside: 'basin', u: 0.6 },
  { variant: 'photo', wall: 'stone', face: 'back', beside: 'toilet', u: 0.6 },
  { variant: 'photo', wall: 'white', face: 'left', beside: 'basin' },
  { variant: 'photo', wall: 'stone', face: 'right', beside: 'toilet' },
  { variant: 'photo', wall: 'beige', face: 'left', beside: 'toilet' },
  { variant: 'photo', wall: 'white', face: 'right', beside: 'toilet' },
  { variant: 'photo', wall: 'black', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'grey', face: 'left', beside: 'toilet' },
  { variant: 'photo', wall: 'olive', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'black', face: 'right', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'stone', face: 'back', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'black', face: 'back', beside: 'toilet' },
];

/** Step 173 (backlog 42, docs/carried-hose-20261220.md): seed 173173, side-wall showers beside a toilet or a
 * basin (photo 9, standard 5; the model tends to draw a shower again on the back wall there), light and dark
 * walls, and 4 front-wall showers (bytes and side effects). */
export const DRAFTS_173: Draft[] = [
  { variant: 'photo', wall: 'white', face: 'right', beside: 'toilet' },
  { variant: 'photo', wall: 'white', face: 'left', beside: 'basin' },
  { variant: 'photo', wall: 'stone', face: 'left', beside: 'toilet' },
  { variant: 'photo', wall: 'beige', face: 'right', beside: 'basin' },
  { variant: 'photo', wall: 'white', face: 'left', beside: 'toilet' },
  { variant: 'photo', wall: 'stone', face: 'right', beside: 'basin' },
  { variant: 'photo', wall: 'grey', face: 'right', beside: 'toilet' },
  { variant: 'photo', wall: 'black', face: 'left', beside: 'toilet' },
  { variant: 'photo', wall: 'olive', face: 'right', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'white', face: 'right', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'beige', face: 'left', beside: 'basin' },
  { variant: 'hand-spray', wall: 'stone', face: 'right', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'black', face: 'left', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'grey', face: 'left', beside: 'toilet' },
  { variant: 'photo', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'black', face: 'back', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'white', face: 'back', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'olive', face: 'back', beside: 'toilet' },
];

/** Step 176 (backlog 32, docs/hose-3d-20261208.md 33절): seed 176176, grey 66517 walls (the light/dark rule's
 * threshold): photo showers 11 (front u 0.3–0.6, both side walls, toilet and basin), standard 3, and white /
 * olive walls 4 (bytes). */
export const DRAFTS_176: Draft[] = [
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'toilet', u: 0.4 },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'basin', u: 0.4 },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'toilet', u: 0.5 },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'basin', u: 0.5 },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'toilet', u: 0.6 },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'basin', u: 0.6 },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'grey', face: 'left', beside: 'toilet' },
  { variant: 'photo', wall: 'grey', face: 'left', beside: 'basin' },
  { variant: 'photo', wall: 'grey', face: 'right', beside: 'toilet' },
  { variant: 'photo', wall: 'grey', face: 'right', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'grey', face: 'back', beside: 'basin' },
  { variant: 'hand-spray', wall: 'grey', face: 'left', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'grey', face: 'right', beside: 'basin' },
  { variant: 'photo', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'olive', face: 'left', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'white', face: 'right', beside: 'toilet' },
  { variant: 'photo', wall: 'olive', face: 'back', beside: 'toilet' },
];

/** Step 177 (backlog 47, docs/hose-3d-20261208.md 34절): seed 177177, front-wall showers whose box lies on the
 * basin's or toilet's (photo 7, standard 5, u 0.55–0.7) and 4 apart from the other fixture (bytes). */
export const DRAFTS_177: Draft[] = [
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'basin', u: 0.55 },
  { variant: 'photo', wall: 'white', face: 'back', beside: 'basin', u: 0.55 },
  { variant: 'photo', wall: 'beige', face: 'back', beside: 'basin', u: 0.6 },
  { variant: 'photo', wall: 'olive', face: 'back', beside: 'basin', u: 0.6 },
  { variant: 'photo', wall: 'white', face: 'back', beside: 'basin', u: 0.65 },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'basin', u: 0.65 },
  { variant: 'photo', wall: 'beige', face: 'back', beside: 'basin', u: 0.7 },
  { variant: 'handheld-rail', wall: 'white', face: 'back', beside: 'basin', u: 0.6 },
  { variant: 'handheld-wall', wall: 'beige', face: 'back', beside: 'basin', u: 0.6 },
  { variant: 'overhead-set', wall: 'grey', face: 'back', beside: 'basin', u: 0.6 },
  { variant: 'hand-spray', wall: 'olive', face: 'back', beside: 'basin', u: 0.65 },
  { variant: 'handheld-rail', wall: 'grey', face: 'back', beside: 'toilet', u: 0.65 },
  { variant: 'photo', wall: 'white', face: 'back', beside: 'basin' },
  { variant: 'photo', wall: 'grey', face: 'left', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'beige', face: 'back', beside: 'toilet' },
  { variant: 'photo', wall: 'olive', face: 'right', beside: 'basin' },
];

/** Step 177 (34.2): seed 177178, other places of the shower over the basin, unseen when `paste3-o3` was written. */
export const DRAFTS_177B: Draft[] = [
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'basin', u: 0.58 },
  { variant: 'photo', wall: 'beige', face: 'back', beside: 'basin', u: 0.63 },
  { variant: 'photo', wall: 'beige', face: 'back', beside: 'basin', u: 0.67 },
  { variant: 'photo', wall: 'grey', face: 'back', beside: 'basin', u: 0.72 },
  { variant: 'photo', wall: 'olive', face: 'back', beside: 'basin', u: 0.67 },
  { variant: 'photo', wall: 'stone', face: 'back', beside: 'basin', u: 0.63 },
  { variant: 'handheld-rail', wall: 'grey', face: 'back', beside: 'basin', u: 0.63 },
  { variant: 'overhead-set', wall: 'beige', face: 'back', beside: 'basin', u: 0.63 },
  { variant: 'handheld-wall', wall: 'stone', face: 'back', beside: 'basin', u: 0.67 },
  { variant: 'hand-spray', wall: 'grey', face: 'back', beside: 'basin', u: 0.58 },
];

/** Step 181 (backlog 51, docs/shower-body-20261223.md): seed 181181, the four standard showers on the six walls,
 * front 12, left 6, right 6. */
export const DRAFTS_181: Draft[] = [
  { variant: 'handheld-rail', wall: 'beige', face: 'back', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'beige', face: 'left', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'beige', face: 'back', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'beige', face: 'right', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'stone', face: 'left', beside: 'basin' },
  { variant: 'overhead-set', wall: 'stone', face: 'back', beside: 'basin' },
  { variant: 'hand-spray', wall: 'stone', face: 'right', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'stone', face: 'back', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'grey', face: 'back', beside: 'basin' },
  { variant: 'overhead-set', wall: 'grey', face: 'right', beside: 'basin' },
  { variant: 'hand-spray', wall: 'grey', face: 'back', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'grey', face: 'left', beside: 'basin' },
  { variant: 'handheld-rail', wall: 'white', face: 'right', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'white', face: 'left', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'white', face: 'back', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'olive', face: 'back', beside: 'toilet' },
  { variant: 'overhead-set', wall: 'olive', face: 'left', beside: 'toilet' },
  { variant: 'hand-spray', wall: 'olive', face: 'back', beside: 'toilet' },
  { variant: 'handheld-wall', wall: 'olive', face: 'right', beside: 'toilet' },
  { variant: 'handheld-rail', wall: 'black', face: 'left', beside: 'basin' },
  { variant: 'overhead-set', wall: 'black', face: 'back', beside: 'basin' },
  { variant: 'hand-spray', wall: 'black', face: 'right', beside: 'basin' },
  { variant: 'handheld-wall', wall: 'black', face: 'back', beside: 'basin' },
];
