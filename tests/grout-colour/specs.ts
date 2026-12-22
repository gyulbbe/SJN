/**
 * Step 183 (backlog 54·55, docs/grout-colour-20261223.md 3절), seed 183183: walls whose grout or pattern differs
 * in colour (beige, olive and the registered tiles of tiles.mjs), a few white and grey ones, beside a toilet,
 * a basin or a standard shower, some with no shower; two showers in a colour the user picked (black, gold).
 * Chosen with SIDE_TILE_SPECS=grout and SIDE_TILE_CATALOG=test-results/grout-colour/catalog.
 */
import type { SceneSpec, StandardSpec } from '../export-photoreal/scene-builder';
import { TILES, TOILETS } from '../side-tile-ai/needed.mjs';
import { COLOURED } from './tiles.mjs';

const ROOM = { widthMm: 2400, depthMm: 2400, heightMm: 2400 };
const TILE = { ...TILES, ...COLOURED };
type Tile = keyof typeof TILE;
const SHOWERS = {
  rail: { showerVariant: 'handheld-rail', widthMm: 250, heightMm: 1000, depthMm: 250, baseHeightMm: 850 },
  set: { showerVariant: 'overhead-set', widthMm: 350, heightMm: 1300, depthMm: 500, baseHeightMm: 750 },
  spray: { showerVariant: 'hand-spray', widthMm: 180, heightMm: 450, depthMm: 120, baseHeightMm: 450 },
  wall: { showerVariant: 'handheld-wall', widthMm: 350, heightMm: 1100, depthMm: 150, baseHeightMm: 800 },
} as const;
type Draft = {
  wall: Tile;
  floor: Tile;
  shower?: keyof typeof SHOWERS;
  face?: 'back' | 'left' | 'right';
  color?: string;
  toilet?: keyof typeof TOILETS;
  basin?: boolean;
};
export const DRAFTS_183: Draft[] = [
  { wall: 'beige', floor: 'greyFloor', shower: 'set', face: 'back', toilet: 'lc3100j' },
  { wall: 'beige', floor: 'woodA', basin: true, toilet: 'lc3200' },
  { wall: 'beige', floor: 'beigeStone', shower: 'rail', face: 'right', basin: true },
  { wall: 'olive', floor: 'greyFloor', basin: true },
  { wall: 'olive', floor: 'woodB', shower: 'spray', face: 'back', toilet: 'hsc606' },
  { wall: 'woodA', floor: 'stoneFloor', toilet: 'lc3200' },
  { wall: 'woodB', floor: 'beigeStone', basin: true },
  { wall: 'beigePlank', floor: 'greyFloor', shower: 'wall', face: 'back', toilet: 'lc2200' },
  { wall: 'greenMosaic', floor: 'stoneFloor', toilet: 'lc3100j' },
  { wall: 'greenMosaic', floor: 'beigeStone', shower: 'rail', face: 'left', basin: true },
  { wall: 'brownBrick', floor: 'stoneFloor', basin: true },
  { wall: 'brownBrick', floor: 'greyFloor', shower: 'set', face: 'right', toilet: 'hsc606' },
  { wall: 'beigeMosaic', floor: 'stoneFloor', toilet: 'lc2200' },
  { wall: 'beigeMosaic', floor: 'woodA', shower: 'rail', face: 'back', basin: true, color: '#c9a24a' },
  { wall: 'glassMosaic', floor: 'greyFloor', toilet: 'lc3200' },
  { wall: 'glassMosaic', floor: 'stoneFloor', basin: true },
  { wall: 'beigeStone', floor: 'greyFloor', shower: 'spray', face: 'left', toilet: 'lc3100j' },
  { wall: 'white', floor: 'stoneFloor', shower: 'set', face: 'back', toilet: 'hsc606', color: '#1c1c1e' },
  { wall: 'greyFloor', floor: 'stoneFloor', basin: true },
  { wall: 'white', floor: 'woodA', basin: true },
];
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
const COLOUR: Record<string, string> = { '#c9a24a': 'gold', '#1c1c1e': 'black' };

export function groutSpecs(materialIds: readonly string[]): SceneSpec[] {
  const one = (prefix: string) => {
    const found = materialIds.filter((id) => id.startsWith(prefix));
    if (found.length !== 1) throw new Error(`material ${prefix}: ${found.length} matches`);
    return found[0];
  };
  return DRAFTS_183.map((d) => {
    const standard: StandardSpec[] = [];
    if (d.shower) {
      const { showerVariant, ...size } = SHOWERS[d.shower];
      const face = d.face ?? 'back';
      standard.push({
        id: 'shower',
        kind: 'shower',
        face,
        u: face === 'back' ? 0.3 : 0.5,
        v: 0.3,
        ...size,
        color: d.color ?? '#c8ccd0',
        extra: { showerVariant },
      });
    }
    // Both a basin and a toilet: the basin on the left, the toilet on the right.
    if (d.basin) standard.push({ ...BASIN, u: d.toilet ? 0.25 : BASIN.u });
    // rail-, set-… first with a shower: the tools choose standard showers by the name.
    const id = [
      ...(d.shower ? [d.shower] : ['room']),
      d.wall,
      ...(d.shower ? [d.face ?? 'back'] : []),
      ...(d.basin ? ['basin'] : []),
      ...(d.toilet ? ['toilet'] : []),
      ...(d.color ? [COLOUR[d.color]] : []),
      d.floor,
    ].join('-');
    return {
      id,
      label: `grout colour ${id}`,
      room: ROOM,
      wall: one(TILE[d.wall]),
      floor: one(TILE[d.floor]),
      ...(standard.length ? { standard } : {}),
      products: d.toilet
        ? [
            {
              id: 'photo-toilet',
              materialId: one(TOILETS[d.toilet]),
              face: 'floor' as const,
              u: 0.72,
              v: 0.2,
            },
          ]
        : [],
      azimuth: 0,
    };
  });
}
