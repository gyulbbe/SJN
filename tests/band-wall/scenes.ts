/**
 * Step 188 (docs/band-wall-20261224.md 3절): the rooms with a region made on the editor's screen by
 * real-scenes/make.spec.ts (REAL_SCENES_SET=band-wall). 12 new rooms drawn from seed 188188 within the asked
 * mix, and two development rooms whose wall in front has another tile (no region).
 */
import type { Placed, ProductKey, RealScene, TileKey, View, WallTile } from '../real-scenes/scenes';

export const BAND_SEED = 188188;
let state = BAND_SEED >>> 0;
const next = () => {
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
function shuffled<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

type Shape = 'low' | 'middle' | 'vertical' | 'square';
const SHAPES = shuffled<Shape>([
  ...Array<'low'>(4).fill('low'),
  ...Array<'middle'>(3).fill('middle'),
  ...Array<'vertical'>(3).fill('vertical'),
  ...Array<'square'>(2).fill('square'),
]);
const VIEWS = shuffled<View>([
  ...Array<View>(6).fill('front'),
  'right',
  'right',
  'left',
  'left',
  'back',
  'back',
]);
/** [wall, region's tile, how they differ]. */
const PAIRS = shuffled<[TileKey, TileKey, 'dark' | 'light' | 'hue' | 'near']>([
  ['white', 'black', 'dark'],
  ['beige', 'black', 'dark'],
  ['stone', 'grey', 'dark'],
  ['white', 'wood', 'dark'],
  ['black', 'white', 'light'],
  ['black', 'beigeStone', 'light'],
  ['olive', 'white', 'light'],
  ['stone', 'beige', 'hue'],
  ['grey', 'wood', 'hue'],
  ['beige', 'stone', 'hue'],
  ['white', 'stone', 'near'],
  ['beige', 'beigeStone', 'near'],
]);
const TOILETS = shuffled<ProductKey>([
  'hsc606',
  'lc500s',
  'lc3100j',
  'lc2100',
  'lc3200',
  'lc2200',
  'castello',
  'smart',
  'hsc606',
  'lc500s',
  'lc3100j',
  'castello',
]);
const BASINS = shuffled<ProductKey>([...Array(4)].flatMap(() => ['z01l', 'll802', 'wallBasin'] as const));
const ROOMS = shuffled(
  [...Array(3)].flatMap(() => [
    { w: 1.8, d: 2.4 },
    { w: 2.1, d: 2.1 },
    { w: 2.4, d: 2.4 },
    { w: 3, d: 2.4 },
  ]),
);
const FLOORS = shuffled<TileKey>([...Array(4)].flatMap(() => ['grey', 'stone', 'beigeStone'] as const));

/** On which wall, in millimetres (the room is 2,400 high). From behind only the side walls show. */
function region(shape: Shape, view: View, room: { w: number; d: number }, i: number) {
  const face: 'back' | 'left' | 'right' = view === 'back' ? (i % 2 ? 'left' : 'right') : 'back';
  const width = Math.round((face === 'back' ? room.w : room.d) * 1000);
  const pick = (values: number[]) => values[Math.floor(next() * values.length)];
  if (shape === 'low') return { face, left: 0, bottom: 0, width, height: pick([300, 600, 900]) };
  if (shape === 'middle')
    return { face, left: 0, bottom: pick([900, 1200]), width, height: pick([150, 300]) };
  if (shape === 'vertical')
    return {
      face,
      left: Math.round(width * pick([0.1, 0.4, 0.65])),
      bottom: 0,
      width: pick([300, 600]),
      height: 2400,
    };
  return { face, left: Math.round(width * pick([0.15, 0.55])), bottom: 1200, width: 600, height: 300 };
}
const products = (toilet: ProductKey, basin: ProductKey): Placed[] => [
  { product: toilet, u: 72 },
  { product: basin, ...(basin === 'z01l' ? {} : { face: 'back' as const }), u: 28 },
];

const NEW: RealScene[] = SHAPES.map((shape, i) => {
  const [wallTile, tile, tone] = PAIRS[i];
  const view = VIEWS[i],
    room = ROOMS[i];
  return {
    id: `n${String(i + 1).padStart(2, '0')}-${shape}-${tone}-${wallTile}-${tile}-${view}`,
    group: 'pair',
    wall: wallTile === 'stone' ? 'natural' : (wallTile as WallTile),
    wallTile,
    floorTile: FLOORS[i],
    room,
    view,
    products: products(TOILETS[i], BASINS[i]),
    region: { ...region(shape, view, room, i), tile },
  };
});
const MIXED: RealScene[] = [
  {
    id: 'm1-walls-white-black-right',
    group: 'pair',
    wall: 'white',
    wallTile: 'white',
    faceTiles: { back: 'black' },
    floorTile: 'grey',
    room: { w: 2.4, d: 2.4 },
    view: 'right',
    products: products('lc3200', 'wallBasin'),
  },
  {
    id: 'm2-walls-grey-beige-left',
    group: 'pair',
    wall: 'grey',
    wallTile: 'grey',
    faceTiles: { back: 'beige' },
    floorTile: 'stone',
    room: { w: 2.1, d: 2.1 },
    view: 'left',
    products: products('lc2100', 'z01l'),
  },
];
/**
 * Step 189 (docs/band-wall-20261224.md 7.3절), seed 189189: ten more rooms for fixtures the model draws beside
 * their place, most seen from the side. Two have a toilet with a floor basin behind it, one only a basin; two
 * have a region.
 */
export const MOVED_SEED = 189189;
state = MOVED_SEED;
const MOVED_VIEWS = shuffled<View>([...Array<View>(6).fill('right'), 'left', 'left', 'front', 'front']);
const MOVED_WALLS = shuffled<TileKey>([
  'black',
  'black',
  'black',
  'white',
  'white',
  'grey',
  'beige',
  'beige',
  'olive',
  'stone',
]);
const MOVED_TOILETS = shuffled<ProductKey>([
  'hsc606',
  'lc500s',
  'lc3100j',
  'lc2100',
  'lc3200',
  'lc2200',
  'castello',
  'smart',
  'lc500s',
  'lc2100',
]);
const MOVED_ROOMS = shuffled(
  [...Array(3)].flatMap(() => [
    { w: 1.8, d: 2.4 },
    { w: 2.1, d: 2.1 },
    { w: 2.4, d: 2.4 },
  ]),
);
const MOVED_FLOORS = shuffled<TileKey>([...Array(4)].flatMap(() => ['grey', 'stone', 'beigeStone'] as const));
const WALL_BASINS = shuffled<ProductKey>([...Array(5)].flatMap(() => ['ll802', 'wallBasin'] as const));
const sides = shuffled(MOVED_VIEWS.flatMap((v, i) => (v === 'front' ? [] : [i])));
const BEHIND = new Set(sides.slice(0, 2)),
  BASIN_ONLY = sides[2],
  REGIONS = new Map<number, Shape>([
    [sides[3], 'low'],
    [sides[4], 'middle'],
  ]);
const REGION_TILE: Partial<Record<TileKey, TileKey>> = {
  black: 'white',
  olive: 'white',
  white: 'black',
  beige: 'black',
  grey: 'wood',
  stone: 'black',
};
const MOVED: RealScene[] = MOVED_VIEWS.map((view, i) => {
  const wallTile = MOVED_WALLS[i],
    room = MOVED_ROOMS[i % MOVED_ROOMS.length],
    shape = REGIONS.get(i);
  const kind = BEHIND.has(i) ? 'behind' : i === BASIN_ONLY ? 'basin' : 'toilet';
  return {
    id: `p${String(i + 1).padStart(2, '0')}-${kind}${shape ? `-${shape}` : ''}-${wallTile}-${view}`,
    group: 'pair',
    wall: wallTile === 'stone' ? 'natural' : (wallTile as WallTile),
    wallTile,
    floorTile: MOVED_FLOORS[i],
    room,
    view,
    products:
      kind === 'basin'
        ? [{ product: WALL_BASINS[i], face: 'back', u: 50 }]
        : products(MOVED_TOILETS[i], kind === 'behind' ? 'z01l' : WALL_BASINS[i]),
    ...(shape ? { region: { ...region(shape, view, room, i), tile: REGION_TILE[wallTile]! } } : {}),
  };
});
/**
 * Step 190 (docs/band-wall-20261224.md 10절), seed 190190: six rooms like the ones whose toilet was drawn beside
 * its place (13 and n10: hsc606, n06: castello), for the blind sheet 28b. No region. Each toilet's wall tile,
 * room, place and basin are not those of an earlier room; two have a floor basin behind the toilet.
 */
export const AGAIN_SEED = 190190;
state = AGAIN_SEED;
const AGAIN_TOILETS: ProductKey[] = ['hsc606', 'hsc606', 'hsc606', 'hsc606', 'castello', 'castello'];
const AGAIN_WALLS = [
  ...shuffled<TileKey>(['olive', 'grey', 'stone', 'wood']),
  ...shuffled<TileKey>(['white', 'grey']),
];
const AGAIN_ROOMS = shuffled([
  { w: 1.9, d: 2.2 },
  { w: 2.2, d: 2.3 },
  { w: 2.3, d: 1.9 },
  { w: 2.5, d: 2.2 },
  { w: 2.6, d: 2.5 },
  { w: 2.8, d: 2.3 },
]);
const AGAIN_PLACES = shuffled([62, 65, 68, 76, 79, 82]);
const AGAIN_FLOORS = shuffled<TileKey>(['grey', 'grey', 'stone', 'stone', 'beigeStone', 'beigeStone']);
const AGAIN_BEHIND = new Set(shuffled([0, 1, 2, 3]).slice(0, 2));
const AGAIN_LEFT = Math.floor(next() * 6);
const AGAIN: RealScene[] = AGAIN_TOILETS.map((toilet, i) => {
  const wallTile = AGAIN_WALLS[i],
    behind = AGAIN_BEHIND.has(i),
    view: View = i === AGAIN_LEFT ? 'left' : 'right';
  const basin: Placed = behind
    ? { product: 'z01l', u: 33 }
    : { product: i % 2 ? 'wallBasin' : 'll802', face: 'back', u: 24 };
  return {
    id: `q${String(i + 1).padStart(2, '0')}-${behind ? 'behind' : 'toilet'}-${toilet}-${wallTile}-${view}`,
    group: 'pair',
    wall: wallTile === 'stone' || wallTile === 'wood' ? 'natural' : (wallTile as WallTile),
    wallTile,
    floorTile: AGAIN_FLOORS[i],
    room: AGAIN_ROOMS[i],
    view,
    products: [{ product: toilet, u: AGAIN_PLACES[i] }, basin],
  };
});
export const BAND_SCENES = [...MIXED, ...NEW, ...MOVED, ...AGAIN];
