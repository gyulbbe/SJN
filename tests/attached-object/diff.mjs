// Item 6-a: where a candidate's final differs from today's, and by how much: changed pixels by size of
// change, the box of the pixels changed by more than 12 (0..255), and a picture today | candidate |
// the change (×4) cropped to that box (grown by 30 px). No AI call.
//
// Usage: node tests/attached-object/diff.mjs <today dir> <candidate dir> <file> <out.jpg>
import sharp from 'sharp';
import { join } from 'node:path';

const [a, b, file, out] = process.argv.slice(2);
const A = await sharp(join(a, file)).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const B = await sharp(join(b, file)).removeAlpha().raw().toBuffer();
const { width: W, height: H } = A.info;
const diff = Buffer.alloc(W * H * 3);
let small = 0,
  big = 0,
  x0 = W,
  y0 = H,
  x1 = -1,
  y1 = -1;
for (let i = 0; i < W * H; i++) {
  let d = 0;
  for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(A.data[i * 3 + c] - B[i * 3 + c]));
  if (!d) continue;
  for (let c = 0; c < 3; c++) diff[i * 3 + c] = Math.min(255, d * 4);
  if (d <= 12) small++;
  else {
    big++;
    const x = i % W,
      y = (i - x) / W;
    x0 = Math.min(x0, x);
    x1 = Math.max(x1, x);
    y0 = Math.min(y0, y);
    y1 = Math.max(y1, y);
  }
}
console.log(JSON.stringify({ file, small, big, box: big ? [x0, y0, x1, y1] : null }));
if (big && out) {
  const box = { left: Math.max(0, x0 - 30), top: Math.max(0, y0 - 30) };
  box.width = Math.min(W, x1 + 31) - box.left;
  box.height = Math.min(H, y1 + 31) - box.top;
  const raw = { raw: { width: W, height: H, channels: 3 } };
  const tiles = await Promise.all([A.data, B, diff].map((d) => sharp(d, raw).extract(box).png().toBuffer()));
  await sharp({ create: { width: 3 * box.width + 20, height: box.height, channels: 3, background: 'white' } })
    .composite(tiles.map((input, i) => ({ input, left: i * (box.width + 10), top: 0 })))
    .jpeg({ quality: 92 })
    .toFile(out);
}
