/**
 * Step 181, not blind: 3D input | AI | the pictures of --dirs, the shower's box ×2, and the lost px of the first
 * dir in red. npx tsx tests/shower-body/look-181.ts --ids 155/rail-…,… --dirs refined-s180default,… --out f.png
 */
import { join } from 'node:path';
import sharp from 'sharp';
import { readScene, rgba, TREES } from './scene-181';

const arg = (name: string, fallback = '') => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const DIRS = arg('dirs', 'refined-s180default').split(',');
const Z = +arg('zoom', '2'),
  WIDE = +arg('wide', '1900');
const tiles: { img: Buffer; w: number; h: number }[] = [];
for (const ref of arg('ids').split(',')) {
  const [label, id] = ref.split('/');
  const root = TREES.find(([l]) => l === label)![1];
  const s =
    (await readScene(root, id, 'refined-s180default').catch(() => undefined)) ??
    (await readScene(root, id, 'refined-s181main'))!;
  const pics = await Promise.all(
    DIRS.map(
      async (d) =>
        (await rgba(d.includes('/') ? join(d, label, `${id}.png`) : join(root, d, `${id}.png`))).data,
    ),
  );
  const m = s.measure(pics[0]);
  const red = Uint8ClampedArray.from(pics[0]);
  for (const i of m.lost) red.set([255, 0, 0], i * 4);
  const x0 = Math.max(0, s.box[0] - 14),
    y0 = Math.max(0, s.box[1] - 14),
    x1 = Math.min(s.w, s.box[2] + 15),
    y1 = Math.min(s.h, s.box[3] + 15);
  const cw = x1 - x0,
    ch = y1 - y0;
  const cols = [s.render, s.raw.data, ...pics, red];
  const W = Math.max(cols.length * (cw * Z + 4), 330),
    H = ch * Z + 20;
  const parts = await Promise.all(
    cols.map(async (d, k) => ({
      input: await sharp(Buffer.from(d), { raw: { width: s.w, height: s.h, channels: 4 } })
        .removeAlpha()
        .extract({ left: x0, top: y0, width: cw, height: ch })
        .resize(cw * Z, ch * Z, { kernel: 'nearest' })
        .png()
        .toBuffer(),
      left: k * (cw * Z + 4),
      top: 20,
    })),
  );
  const text = `<svg width="${W}" height="20"><text x="2" y="14" font-size="12" font-family="Arial">${id} ${m.share.toFixed(2)}</text></svg>`;
  tiles.push({
    img: await sharp({ create: { width: W, height: H, channels: 3, background: '#fff' } })
      .composite([{ input: Buffer.from(text), left: 0, top: 0 }, ...parts])
      .png()
      .toBuffer(),
    w: W,
    h: H,
  });
}
let x = 0,
  y = 0,
  row = 0;
const put = tiles.map((t) => {
  if (x && x + t.w > WIDE) {
    y += row + 8;
    x = row = 0;
  }
  const at = { input: t.img, left: x, top: y };
  x += t.w + 10;
  row = Math.max(row, t.h);
  return at;
});
await sharp({
  create: {
    width: Math.max(WIDE, ...tiles.map((t) => t.w)),
    height: y + row,
    channels: 3,
    background: '#fff',
  },
})
  .composite(put)
  .png()
  .toFile(arg('out'));
