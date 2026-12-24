/**
 * Step 187 (docs/real-scenes-20261223.md 2절), seed 187187: 32 designs a user can make, as what to press
 * on the editor's screen (make.spec.ts), never as a scene document. Which wall, view, room, toilet and
 * basin go together is drawn from the seed within the asked mix.
 */
export const SCENE_SEED = 187187;
export type WallTile = 'white' | 'beige' | 'grey' | 'black' | 'olive' | 'natural';
export type View = 'front' | 'right' | 'back' | 'left';
/** `name` is the registered name on the material card; `source` where its photos are on this PC. */
export const PRODUCTS = {
  hsc606: { catalog: 'd41fd984' },
  lc500s: { catalog: '7c61ea3b' },
  lc3100j: { catalog: 'a857131f' },
  lc2100: { catalog: 'd841bc75' },
  lc3200: { catalog: '1a226a9e' },
  lc2200: { catalog: '6e8f9d83' },
  castello: { catalog: '3181084b' },
  smart: { local: '스마트 변기', category: 'toilet', installation: 'floor' },
  z01l: { catalog: '01dd890b' },
  ll802: { catalog: '266e3bab' },
  wallBasin: { local: '벽걸이 세면대', category: 'basin', installation: 'wall' },
  shower: { catalog: 'f2295473' },
  bath: { local: '사각 욕조', category: 'bath', installation: 'floor' },
} as const;
export type ProductKey = keyof typeof PRODUCTS;
/** Wall and floor tiles by catalogue id; every wall but wood and stone is glossy or polished. */
export const TILES = {
  white: '21ddf554',
  beige: '8e8c1545',
  grey: 'c6aa6574',
  black: '1997a51c',
  olive: '9d4e3ac5',
  stone: '591b59df',
  wood: '5116d801',
  beigeStone: '07a6094f',
} as const;
export type TileKey = keyof typeof TILES;
export type Placed = {
  product: ProductKey;
  /** 제품 설치 면, when not where the app puts it. */
  face?: 'back' | 'left' | 'right';
  /** 면 가로/세로(깊이) 위치 (%), typed in the inspector. */
  u?: number;
  v?: number;
  /** 표준 모형으로 보기 pressed. */
  model?: true;
};
export type RealScene = {
  id: string;
  group: 'layout' | 'pair' | 'shower' | 'bath' | 'model' | 'feature';
  wall: WallTile;
  wallTile: TileKey;
  floorTile: TileKey;
  room: { w: number; d: number };
  view: View;
  /** Layout scenes: registered in a 2.4 × 2.4 m room and pressed from 기본 배치. */
  products: Placed[];
  feature?: 'niche' | 'shelf' | 'ledge';
  /** 띠로 추가 on the back wall, with this tile. */
  band?: TileKey;
  /** 부분 타일 추가 on this wall, then its numbers typed (mm, seen from inside the room), with this tile (step 188). */
  region?: {
    face: 'back' | 'left' | 'right';
    left: number;
    bottom: number;
    width: number;
    height: number;
    tile: TileKey;
  };
  /** Walls with their own tile, picked one wall at a time after the rest (step 188). */
  faceTiles?: Partial<Record<'back' | 'left' | 'right', TileKey>>;
  smc?: true;
};

function random(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const next = random(SCENE_SEED);
function shuffled<T>(items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}
/** Items in shuffled rounds: every one comes before any comes again. */
function dealt<T>(items: readonly T[], count: number): T[] {
  const out: T[] = [];
  while (out.length < count) out.push(...shuffled(items));
  return out.slice(0, count);
}

const GROUPS = [
  ...Array<'layout'>(8).fill('layout'),
  ...Array<'pair'>(8).fill('pair'),
  ...Array<'shower'>(6).fill('shower'),
  ...Array<'bath'>(4).fill('bath'),
  ...Array<'model'>(3).fill('model'),
  ...Array<'feature'>(3).fill('feature'),
];
const WALLS = dealt<WallTile>(['white', 'beige', 'grey', 'black', 'olive', 'natural'], 32);
// 20 front and 4 of each other side, spread over the groups by the seed.
const VIEWS = shuffled<View>([
  ...Array<View>(20).fill('front'),
  ...Array<View>(4).fill('right'),
  ...Array<View>(4).fill('back'),
  ...Array<View>(4).fill('left'),
]);
const ROOMS = dealt(
  [
    { w: 1.8, d: 2.4 },
    { w: 2.1, d: 2.1 },
    { w: 2.4, d: 2.4 },
    { w: 3, d: 2.4 },
  ],
  32,
);
const TOILETS = dealt<ProductKey>(
  ['hsc606', 'lc500s', 'lc3100j', 'lc2100', 'lc3200', 'lc2200', 'castello', 'smart'],
  32,
);
const BASINS = dealt<ProductKey>(['z01l', 'll802', 'wallBasin'], 32);
// A wall product starts on the left wall; two of three are moved to the wall in front, as people do.
const BASIN_FACES = dealt<'back' | undefined>(['back', 'back', undefined], 32);
const BANDS = new Set(shuffled([...Array(29).keys()]).slice(0, 4));
const SMC = new Set(shuffled([...Array(32).keys()]).slice(0, 8));
const FLOOR: Record<WallTile, TileKey[]> = {
  white: ['stone', 'grey', 'beigeStone'],
  beige: ['beigeStone', 'wood', 'stone'],
  grey: ['stone', 'wood', 'grey'],
  black: ['grey', 'stone', 'wood'],
  olive: ['grey', 'beigeStone', 'stone'],
  natural: ['stone', 'beigeStone', 'grey'],
};
const BAND_TILE: Record<WallTile, TileKey> = {
  white: 'olive',
  beige: 'black',
  grey: 'white',
  black: 'white',
  olive: 'white',
  natural: 'black',
};
let natural = 0;
let models = 0;
let features = 0;

/**
 * The app starts a wall product in the middle of its wall, over whatever stands on the floor there: what
 * shares the wall in front is put side by side, as a person drags it (typed as 면 가로 위치).
 */
function sideBySide(products: Placed[], feature?: RealScene['feature']): Placed[] {
  // A product the app put behind the ledge is moved out in front of it (docs 4절).
  if (feature === 'ledge') return products.map((p) => ({ ...p, v: 21 }));
  if (!products.some((p) => p.face === 'back')) return products;
  const front = products.filter((p) => !p.face || p.face === 'back');
  const wallLeft = (p: Placed) =>
    (p.product === 'shower' || p.product === 'll802' || p.product === 'wallBasin') && !p.face;
  const row = front.filter((p) => !wallLeft(p));
  const at = row.length === 3 ? [22, 52, 84] : row.some((p) => p.product === 'bath') ? [34, 82] : [28, 72];
  return products.map((p) => (row.includes(p) ? { ...p, u: at[row.indexOf(p)] } : p));
}

export const SCENES: RealScene[] = GROUPS.map((group, i) => {
  const wall = WALLS[i],
    toilet: Placed = { product: TOILETS[i] },
    basin: Placed = {
      product: BASINS[i],
      ...(BASINS[i] !== 'z01l' && BASIN_FACES[i] ? { face: BASIN_FACES[i] } : {}),
    },
    shower: Placed = { product: 'shower' };
  const wallTile: TileKey = wall === 'natural' ? (['wood', 'stone'] as const)[natural++ % 2] : wall;
  // A bath needs its length, a third product its width.
  const wide = group === 'bath' || group === 'shower' || (group === 'layout' && i % 2 === 0);
  const room = wide && ROOMS[i].w < 2.4 ? { w: 2.4, d: 2.4 } : ROOMS[i];
  let products: Placed[] = [toilet, basin];
  let feature: RealScene['feature'];
  if (group === 'layout' && i % 2 === 0) products = [toilet, basin, shower];
  if (group === 'shower')
    products =
      i % 2
        ? [toilet, { ...shower, face: VIEWS[i] === 'right' ? 'left' : 'right' }]
        : [toilet, basin, { ...shower, face: 'back' }];
  if (group === 'bath') products = i % 2 ? [{ product: 'bath' }, toilet] : [{ product: 'bath' }, basin];
  if (group === 'model') {
    const kind = (['toilet', 'basin', 'bath'] as const)[models++];
    products =
      kind === 'toilet'
        ? [{ ...toilet, model: true }, basin]
        : kind === 'basin'
          ? [toilet, { ...basin, model: true }]
          : [{ product: 'bath', model: true }, toilet];
  }
  if (group === 'feature') {
    feature = (['niche', 'shelf', 'ledge'] as const)[features++];
    products = feature === 'ledge' ? [toilet] : [toilet, basin];
  }
  return {
    id: `${String(i + 1).padStart(2, '0')}-${group}${feature ? '-' + feature : ''}-${wall}-${VIEWS[i]}`,
    group,
    wall,
    wallTile,
    floorTile: FLOOR[wall][Math.floor(next() * 3)],
    room: group === 'bath' || products.some((p) => p.product === 'bath') ? { w: 3, d: 2.4 } : room,
    view: VIEWS[i],
    products: sideBySide(products, feature),
    ...(feature ? { feature } : {}),
    ...(BANDS.has(i) ? { band: BAND_TILE[wall] } : {}),
    ...(SMC.has(i) ? { smc: true as const } : {}),
  };
});
