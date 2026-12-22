/**
 * Step 179 (backlog 50, docs/basin-band-20261223.md 4절), seed 179179: standard wall-hung basins on the front
 * wall (10, on the six registered wall tiles, 2 spare: white walls are often not aligned) and on a side wall
 * (4), registered toilets (4) and the standard bath (2). Two front-wall basins have a shower beside or over
 * them. Chosen with SIDE_TILE_SPECS=band.
 */
import type { SceneSpec } from '../export-photoreal/scene-builder';
import { TILES, TOILETS } from '../side-tile-ai/needed.mjs';

/** The catalogue's photo shower (tests/side-tile-ai/specs.ts SHOWER). */
const SHOWER = 'f2295473-1cde-4b90-94f7-12692cce1dea';
const ROOM = { widthMm: 2400, depthMm: 2400, heightMm: 2400 };
const BIG_ROOM = { widthMm: 3000, depthMm: 2400, heightMm: 2400 };
const WALLS = {
  white: { wall: TILES.white, floor: TILES.stoneFloor, toilet: TOILETS.hsc606 },
  beige: { wall: TILES.beige, floor: TILES.greyFloor, toilet: TOILETS.lc3100j },
  olive: { wall: TILES.olive, floor: TILES.greyFloor, toilet: TOILETS.lc3200 },
  black: { wall: TILES.black, floor: TILES.stoneFloor, toilet: TOILETS.lc2200 },
  grey: { wall: TILES.greyFloor, floor: TILES.stoneFloor, toilet: TOILETS.lc3100j },
  stone: { wall: TILES.stoneFloor, floor: TILES.greyFloor, toilet: TOILETS.hsc606 },
};
type Wall = keyof typeof WALLS;
type Standard = NonNullable<SceneSpec['standard']>[number];
const basin = (face: 'back' | 'left' | 'right', u: number): Standard => ({
  id: 'basin',
  kind: 'basin',
  face,
  u,
  v: 0.62,
  widthMm: 520,
  heightMm: 380,
  depthMm: 420,
  baseHeightMm: 780,
  extra: { basinVariant: 'wall' },
});
const BATH: Standard = {
  id: 'bath',
  kind: 'bath',
  face: 'floor',
  u: 0.27,
  v: 0.17,
  widthMm: 1500,
  heightMm: 560,
  depthMm: 750,
};
type Draft = {
  what: 'basin' | 'toilet' | 'bath';
  wall: Wall;
  face?: 'back' | 'left' | 'right';
  u: number;
  /** The photo shower on the back wall at this u. */
  shower?: number;
};
const DRAFTS: Draft[] = [
  { what: 'basin', wall: 'white', face: 'back', u: 0.5 },
  { what: 'basin', wall: 'beige', face: 'back', u: 0.5 },
  { what: 'basin', wall: 'olive', face: 'back', u: 0.35 },
  { what: 'basin', wall: 'black', face: 'back', u: 0.6 },
  { what: 'basin', wall: 'grey', face: 'back', u: 0.3 },
  { what: 'basin', wall: 'stone', face: 'back', u: 0.65 },
  { what: 'basin', wall: 'white', face: 'back', u: 0.35 },
  { what: 'basin', wall: 'olive', face: 'back', u: 0.65 },
  { what: 'basin', wall: 'black', face: 'back', u: 0.7, shower: 0.3 },
  { what: 'basin', wall: 'stone', face: 'back', u: 0.7, shower: 0.6 },
  { what: 'basin', wall: 'beige', face: 'left', u: 0.5 },
  { what: 'basin', wall: 'grey', face: 'right', u: 0.5 },
  { what: 'basin', wall: 'black', face: 'left', u: 0.4 },
  { what: 'basin', wall: 'olive', face: 'right', u: 0.6 },
  { what: 'toilet', wall: 'white', u: 0.5 },
  { what: 'toilet', wall: 'beige', u: 0.35 },
  { what: 'toilet', wall: 'black', u: 0.6 },
  { what: 'toilet', wall: 'grey', u: 0.5 },
  { what: 'bath', wall: 'beige', u: 0.27 },
  { what: 'bath', wall: 'black', u: 0.27 },
];

export function bandSpecs(materialIds: readonly string[]): SceneSpec[] {
  const one = (prefix: string) => {
    const found = materialIds.filter((id) => id.startsWith(prefix));
    if (found.length !== 1) throw new Error(`material ${prefix}: ${found.length} matches`);
    return found[0];
  };
  return DRAFTS.map((d) => {
    const w = WALLS[d.wall];
    const products: SceneSpec['products'] = [];
    if (d.shower !== undefined)
      products.push({ id: 'photo-shower', materialId: one(SHOWER), face: 'back', u: d.shower, v: 0.45 });
    if (d.what === 'toilet')
      products.push({ id: 'photo-toilet', materialId: one(w.toilet), face: 'floor', u: d.u, v: 0.2 });
    const id = [
      d.what,
      d.wall,
      ...(d.face ? [d.face] : []),
      `u${Math.round(d.u * 100)}`,
      ...(d.shower === undefined ? [] : [`shower${Math.round(d.shower * 100)}`]),
    ].join('-');
    return {
      id,
      label: `basin band ${id}`,
      room: d.what === 'bath' ? BIG_ROOM : ROOM,
      wall: one(w.wall),
      floor: one(w.floor),
      ...(d.what === 'toilet' ? {} : { standard: [d.what === 'bath' ? BATH : basin(d.face ?? 'back', d.u)] }),
      products,
      azimuth: 0,
    };
  });
}
