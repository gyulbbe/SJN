/**
 * Step 179 (docs/basin-band-20261223.md 5절), no AI call: the blind sheet, today's app against pasteBoxes 'b1'
 * (refined-s179b1), as tests/hose-3d/blind.ts. Per answer one row: 3D input (moved by nothing) | left · right
 * at 1:1 (a 400 × 336 window around the basin or toilet) | left · right ×4 where the most px changed (64 × 64)
 * | left · right ×4 of the wall under it (128 × 48, 8 rows of the fixture on top). Sides are drawn per row
 * (seeded) and kept in key.json only; `-swap` sheets put every row the other way.
 *   npx tsx tests/basin-band/sheet-179.ts --out <n>/<name> --rows <tree>|<app dir>|<file>,…
 * Output: docs/plans/pictures/basin-band/<n>/<name>-1.png …, <name>-swap-1.png …, key.json
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';

const arg = (name: string) => process.argv[process.argv.indexOf(`--${name}`) + 1];
const [n, name] = arg('out').split('/');
const OUT = join('docs/plans/pictures/basin-band', n);
mkdirSync(OUT, { recursive: true });
const LABEL = 22,
  GAP = 6,
  WIN = [400, 336] as const,
  MOST = [64, 64] as const,
  UNDER = [128, 48] as const,
  ZOOM = 4,
  PER = 3;
const text = (s: string, w: number) =>
  Buffer.from(
    `<svg width="${w}" height="${LABEL}"><rect width="100%" height="100%" fill="#fff"/><text x="4" y="16" font-size="15" font-family="Malgun Gothic, Arial">${s}</text></svg>`,
  );
let seed = [...name].reduce((a, c) => a * 31 + c.charCodeAt(0), 179) >>> 0;
const coin = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296 < 0.5;
};
type Tile = { img: Buffer; w: number; h: number; label: string };
type Row = { label: string; tiles: Tile[] };
const built: { normal: Row; swapped: Row }[] = [];
const key: Record<string, unknown> = {};
let index = 0;
for (const [tree, appDir, file] of arg('rows')
  .split(',')
  .map((r) => r.split('|'))) {
  index++;
  const id = file.slice(0, -4),
    scene = id.replace(/-\d+$/, '');
  const root = join('test-results', tree),
    dir = join(root, 'scenes', scene);
  const { fixtures } = (
    JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')) as {
      scene: { fixtures: { kind: string; box: number[]; face: string }[] };
    }
  ).scene;
  const fixture = fixtures.find((f) => f.kind === 'basin') ?? fixtures.find((f) => f.kind !== 'shower')!;
  const { frame } = JSON.parse(readFileSync(join(root, `${appDir}-faces`, `${id}.json`), 'utf8')) as {
    frame: { dx: number; dy: number };
  };
  const files = [join(root, appDir, file), join(root, 'refined-s179b1', file)];
  const [a, b] = await Promise.all(
    files.map((f) => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true })),
  );
  const { width: W, height: H } = a.info;
  const box = [
    fixture.box[0] * W + frame.dx,
    fixture.box[1] * H + frame.dy,
    fixture.box[2] * W + frame.dx,
    fixture.box[3] * H + frame.dy,
  ];
  const changed: [number, number][] = [];
  for (let i = 0; i < W * H; i++)
    if ([0, 1, 2].some((c) => a.data[i * 4 + c] !== b.data[i * 4 + c])) changed.push([i % W, (i / W) | 0]);
  let most: [number, number] = [(box[0] + box[2]) / 2, box[3]],
    best = -1;
  for (const [x, y] of changed.filter((_, k) => k % Math.ceil(changed.length / 1500) === 0)) {
    const held = changed.filter(([p, q]) => Math.abs(p - x) < 30 && Math.abs(q - y) < 30).length;
    if (held > best) [best, most] = [held, [x, y]];
  }
  const { layout } = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as {
    layout: { scale: number; x: number; y: number };
  };
  const cap = await sharp(join(dir, 'capture.png')).metadata();
  const placed = await sharp({
    create: { width: W / 2, height: H / 2, channels: 3, background: '#ffffff' },
  })
    .composite([
      {
        input: await sharp(join(dir, 'capture.png'))
          .resize(Math.round(cap.width! * layout.scale), Math.round(cap.height! * layout.scale))
          .png()
          .toBuffer(),
        left: Math.round(layout.x),
        top: Math.round(layout.y),
      },
    ])
    .png()
    .toBuffer();
  const input = await sharp(placed).resize(W, H, { kernel: 'nearest' }).png().toBuffer();
  const crop = (f: string | Buffer, x: number, y: number, [w, h]: readonly [number, number], z: number) =>
    sharp(f)
      .extract({
        left: Math.round(Math.min(W - w, Math.max(0, x))),
        top: Math.round(Math.min(H - h, Math.max(0, y))),
        width: w,
        height: h,
      })
      .resize({ width: w * z, kernel: 'nearest' })
      .png()
      .toBuffer();
  const cx = (box[0] + box[2]) / 2,
    cy = (box[1] + box[3]) / 2;
  const one = (f: string | Buffer) => crop(f, cx - WIN[0] / 2, cy - WIN[1] / 2, WIN, 1);
  const three = (f: string) =>
    Promise.all([
      one(f),
      crop(f, most[0] - MOST[0] / 2, most[1] - MOST[1] / 2, MOST, ZOOM),
      crop(f, cx - UNDER[0] / 2, box[3] - 8, UNDER, ZOOM),
    ]);
  const [now, cand, iw] = await Promise.all([three(files[0]), three(files[1]), one(input)]);
  const candLeft = coin();
  key[index] = {
    scene: file,
    candidate: candLeft ? '왼쪽' : '오른쪽',
    changedPx: changed.length,
    tree,
    new: tree === 'hose-3d-20261227/app',
    fixture: `${fixture.kind} ${fixture.face}`,
    dx: frame.dx,
    dy: frame.dy,
  };
  const tile = (img: Buffer, [w, h]: readonly [number, number], z: number, label: string): Tile => ({
    img,
    w: w * z,
    h: h * z,
    label,
  });
  const make = (l: Buffer[], r: Buffer[]): Row => ({
    label: `${index}. ${scene}`,
    tiles: [
      tile(iw, WIN, 1, '3D 입력'),
      tile(l[0], WIN, 1, '왼쪽 1:1'),
      tile(r[0], WIN, 1, '오른쪽 1:1'),
      tile(l[1], MOST, ZOOM, '왼쪽 바뀐 자리 ×4'),
      tile(r[1], MOST, ZOOM, '오른쪽 바뀐 자리 ×4'),
      tile(l[2], UNDER, ZOOM, '왼쪽 밑 벽 ×4'),
      tile(r[2], UNDER, ZOOM, '오른쪽 밑 벽 ×4'),
    ],
  });
  built.push({
    normal: candLeft ? make(cand, now) : make(now, cand),
    swapped: candLeft ? make(now, cand) : make(cand, now),
  });
}
const sheet = async (list: Row[], file: string) => {
  const width = Math.max(...list.map((r) => r.tiles.reduce((s, t) => s + t.w + GAP, 0)));
  const parts: OverlayOptions[] = [];
  let y = 0;
  for (const r of list) {
    parts.push({ input: text(r.label, 600), left: 0, top: y });
    let x = 0;
    for (const t of r.tiles) {
      parts.push({ input: text(t.label, t.w), left: x, top: y + LABEL });
      parts.push({ input: t.img, left: x, top: y + LABEL * 2 });
      x += t.w + GAP;
    }
    y += LABEL * 2 + Math.max(...r.tiles.map((t) => t.h)) + GAP * 2;
  }
  await sharp({ create: { width, height: y, channels: 3, background: '#d8d8d8' } })
    .composite(parts)
    .png()
    .toFile(file);
};
for (let p = 0; p * PER < built.length; p++) {
  const slice = built.slice(p * PER, (p + 1) * PER);
  await sheet(
    slice.map((b) => b.normal),
    join(OUT, `${name}-${p + 1}.png`),
  );
  await sheet(
    slice.map((b) => b.swapped),
    join(OUT, `${name}-swap-${p + 1}.png`),
  );
}
writeFileSync(
  join(OUT, 'key.json'),
  JSON.stringify(
    { sheet: `${name}: tuning.pasteBoxes 'b1' 대 지금 앱(main 03923c3), -swap은 좌우 반대`, rows: key },
    null,
    1,
  ),
);
console.log(name, built.length, 'rows');
