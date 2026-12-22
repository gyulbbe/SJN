/**
 * Step 183 (docs/grout-colour-20261223.md 4절), no AI call: a blind sheet, today's app against a candidate
 * (run-183.ts's saved pictures). Per answer one row: 3D input | left · right, the whole picture 1:1 | left · right
 * ×3 where the picture changed most (120 × 120 px, by the sum of the changes). Sides are drawn per row (seeded) and
 * kept in key.json only; `-swap` sheets put every row the other way.
 *   npx tsx tests/grout-colour/sheet-183.ts --out 25 --cand g2 --rows <tree label>|<file>,…
 * Output: docs/plans/pictures/grout-colour/<n>/<cand sheet>-1.png …, key.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { projectCapture } from '../../src/lib/ai-export/color';
import type { FluxInputLayout } from '../../src/lib/ai-export/contract';
import { json, rgba, TREES } from './scene-183';

const arg = (name: string) => process.argv[process.argv.indexOf(`--${name}`) + 1];
const n = arg('out'),
  cand = arg('cand');
const OUT = join('docs/plans/pictures/grout-colour', n);
mkdirSync(OUT, { recursive: true });
const LABEL = 22,
  GAP = 6,
  MOST = 120,
  ZOOM = 3,
  PER = 2;
const text = (s: string, w: number) =>
  Buffer.from(
    `<svg width="${w}" height="${LABEL}"><rect width="100%" height="100%" fill="#fff"/><text x="4" y="16" font-size="15" font-family="Malgun Gothic, Arial">${s}</text></svg>`,
  );
let seed = [...`grout-${n}`].reduce((a, c) => a * 31 + c.charCodeAt(0), 183) >>> 0;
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
const png = (p: { width: number; height: number; data: Uint8ClampedArray | Uint8Array }) =>
  sharp(Buffer.from(p.data), { raw: { width: p.width, height: p.height, channels: 4 } })
    .png()
    .toBuffer();
let index = 0;
for (const [label, file] of arg('rows')
  .split(',')
  .map((r) => r.split('|'))) {
  index++;
  const root = TREES.find(([l]) => l === label)![1],
    scene = file.replace(/-\d+\.png$/, ''),
    dir = join(root, 'scenes', scene);
  const files = [
    join(root, 'refined-s182default', file),
    join('test-results/grout-colour', cand, label, file),
  ];
  const [a, b] = await Promise.all(files.map(rgba));
  const { width: W, height: H } = a;
  // The window with the largest sum of changes (an integral image).
  const sum = new Float64Array((W + 1) * (H + 1));
  let changed = 0;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const i = (y * W + x) * 4;
      const d = [0, 1, 2].reduce((s, c) => s + Math.abs(a.data[i + c] - b.data[i + c]), 0);
      if (d) changed++;
      sum[(y + 1) * (W + 1) + x + 1] =
        d + sum[y * (W + 1) + x + 1] + sum[(y + 1) * (W + 1) + x] - sum[y * (W + 1) + x];
    }
  let best = -1,
    at = [0, 0];
  for (let y = 0; y + MOST <= H; y += 4)
    for (let x = 0; x + MOST <= W; x += 4) {
      const v =
        sum[(y + MOST) * (W + 1) + x + MOST] -
        sum[y * (W + 1) + x + MOST] -
        sum[(y + MOST) * (W + 1) + x] +
        sum[y * (W + 1) + x];
      if (v > best) [best, at] = [v, [x, y]];
    }
  const { layout } = json<{ layout: FluxInputLayout }>(join(dir, 'layout.json'));
  const input = await png(
    projectCapture(await rgba(join(dir, 'capture.png')), layout, { width: W, height: H }),
  );
  const crop = (f: string) =>
    sharp(f)
      .extract({ left: at[0], top: at[1], width: MOST, height: MOST })
      .resize({ width: MOST * ZOOM, kernel: 'nearest' })
      .png()
      .toBuffer();
  const whole = (f: string) => sharp(f).png().toBuffer();
  const [now, next] = await Promise.all(files.map((f) => Promise.all([whole(f), crop(f)])));
  const left = coin();
  key[index] = {
    scene: file,
    tree: label,
    new: label === '183183',
    candidate: left ? '왼쪽' : '오른쪽',
    changedPx: changed,
  };
  const make = (l: Buffer[], r: Buffer[]): Row => ({
    label: `${index}. ${scene}`,
    tiles: [
      { img: input, w: W, h: H, label: '3D 입력' },
      { img: l[0], w: W, h: H, label: '왼쪽 1:1' },
      { img: r[0], w: W, h: H, label: '오른쪽 1:1' },
      { img: l[1], w: MOST * ZOOM, h: MOST * ZOOM, label: '왼쪽 바뀐 자리 ×3' },
      { img: r[1], w: MOST * ZOOM, h: MOST * ZOOM, label: '오른쪽 바뀐 자리 ×3' },
    ],
  });
  built.push({
    normal: left ? make(next, now) : make(now, next),
    swapped: left ? make(now, next) : make(next, now),
  });
}
const sheet = async (list: Row[], file: string) => {
  const width = Math.max(...list.map((r) => r.tiles.reduce((s, t) => s + t.w + GAP, 0)));
  const parts: OverlayOptions[] = [];
  let y = 0;
  for (const r of list) {
    parts.push({ input: text(r.label, 700), left: 0, top: y });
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
    slice.map((s) => s.normal),
    join(OUT, `sheet${n}-${p + 1}.png`),
  );
  await sheet(
    slice.map((s) => s.swapped),
    join(OUT, `sheet${n}-swap-${p + 1}.png`),
  );
}
writeFileSync(
  join(OUT, 'key.json'),
  JSON.stringify({ sheet: `${n}: ${cand} 대 지금 앱(main 9d69167), -swap은 좌우 반대`, rows: key }, null, 1),
);
console.log(n, built.length, 'rows');
