/**
 * Step 181 (docs/shower-body-20261223.md 4절), no AI call: the blind sheet, today's app against tuning.hose
 * 'body3' (cand-181.ts's saved pictures). Per answer one row: 3D input (moved by nothing) | left · right at 1:1 (a
 * 400 × 336 window around the shower) | left · right ×3 of the thick part that lost the most | left · right ×4
 * where the most px changed (64 × 64). Sides are drawn per row (seeded) and kept in key.json only; `-swap`
 * sheets put every row the other way.
 *   npx tsx tests/shower-body/sheet-181.ts --out <n>/<name> --rows <tree label>|<file>,…
 * Output: docs/plans/pictures/shower-body/<n>/<name>-1.png …, <name>-swap-1.png …, key.json
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { readScene, TREES } from './scene-181';

const arg = (name: string) => process.argv[process.argv.indexOf(`--${name}`) + 1];
// 24b: --now body3 --cand body4 (both saved by cand-181.ts); 24: today's app against --cand body3.
const NOW = process.argv.includes('--now') ? arg('now') : '',
  CAND = process.argv.includes('--cand') ? arg('cand') : 'body3';
const [n, name] = arg('out').split('/');
const OUT = join('docs/plans/pictures/shower-body', n);
mkdirSync(OUT, { recursive: true });
const LABEL = 22,
  GAP = 6,
  WIN = [400, 336] as const,
  MOST = [64, 64] as const,
  PART = [100, 100] as const,
  ZOOM = 4,
  PZOOM = 3,
  PER = 3;
const text = (s: string, w: number) =>
  Buffer.from(
    `<svg width="${w}" height="${LABEL}"><rect width="100%" height="100%" fill="#fff"/><text x="4" y="16" font-size="15" font-family="Malgun Gothic, Arial">${s}</text></svg>`,
  );
let seed = [...name].reduce((a, c) => a * 31 + c.charCodeAt(0), 181) >>> 0;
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
for (const [label, file] of arg('rows')
  .split(',')
  .map((r) => r.split('|'))) {
  index++;
  const id = file.slice(0, -4),
    scene = id.replace(/-\d+$/, '');
  const root = TREES.find(([l]) => l === label)![1],
    appDir = label === '181181' ? 'refined-s181main' : 'refined-s180default',
    dir = join(root, 'scenes', scene);
  const { fixtures } = (
    JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')) as {
      scene: { fixtures: { kind: string; box: number[]; face: string }[] };
    }
  ).scene;
  const fixture = fixtures.find((f) => f.kind === 'shower')!;
  const { frame } = JSON.parse(readFileSync(join(root, `${appDir}-faces`, `${id}.json`), 'utf8')) as {
    frame: { dx: number; dy: number };
  };
  const files = [
    NOW ? join('test-results/shower-body', NOW, label, file) : join(root, appDir, file),
    join('test-results/shower-body', CAND, label, file),
  ];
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
  // The thick part (100 × 100 px) with the most lost px of today's app.
  const read = (await readScene(root, id, appDir))!;
  const m = read.measure(a.data);
  let part: [number, number] = most,
    held = -1;
  for (const i of m.lost.filter((_, k) => k % Math.ceil(m.lost.length / 800) === 0)) {
    const x = i % W,
      y = (i / W) | 0;
    const c = m.lost.filter((j) => Math.abs((j % W) - x) < 45 && Math.abs(((j / W) | 0) - y) < 45).length;
    if (c > held) [held, part] = [c, [x, y]];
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
      crop(f, part[0] - PART[0] / 2, part[1] - PART[1] / 2, PART, PZOOM),
    ]);
  const [now, cand, iw] = await Promise.all([three(files[0]), three(files[1]), one(input)]);
  const candLeft = coin();
  key[index] = {
    scene: file,
    candidate: candLeft ? '왼쪽' : '오른쪽',
    changedPx: changed.length,
    tree: label,
    new: label === '181181',
    appShare: +m.share.toFixed(2),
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
      tile(l[2], PART, PZOOM, '왼쪽 두꺼운 부품 ×3'),
      tile(r[2], PART, PZOOM, '오른쪽 두꺼운 부품 ×3'),
      tile(l[1], MOST, ZOOM, '왼쪽 바뀐 자리 ×4'),
      tile(r[1], MOST, ZOOM, '오른쪽 바뀐 자리 ×4'),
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
    {
      sheet: `${name}: tuning.hose '${CAND}' 대 ${NOW ? `'${NOW}'` : '지금 앱(main a2e4f42)'}, -swap은 좌우 반대`,
      rows: key,
    },
    null,
    1,
  ),
);
console.log(name, built.length, 'rows');
