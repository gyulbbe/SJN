/**
 * Step 138 5단계, T6's numbers (docs/hole-trace-20261206.md 3-4절, written before the results): on each
 * T6 answer, whether H1 (main f8288ef) finds a hole again, and the overlap (IoU) of the object's outline
 * (pixels whose luma differs from the corners' mean by more than 12) with the app's fill of the same answer.
 *   npx tsx tests/hole-trace/touch-check.ts
 * Output: test-results/hole-trace/touch-check.json
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { findBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { luma } from './measure';

const Q = 'test-results/hole-trace/quick';
const rows = JSON.parse(readFileSync('test-results/hole-trace/touch.json', 'utf8')) as { answer: string }[];
const outline = (data: ArrayLike<number>, w: number, h: number) => {
  const n = w * h;
  const L = luma(data, n);
  const bg = (L[0] + L[w - 1] + L[(h - 1) * w] + L[n - 1]) / 4;
  const m = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (Math.abs(L[i] - bg) > 12) m[i] = 1;
  return m;
};
const out = [];
let flagged = 0,
  iouOk = 0;
for (const { answer } of rows) {
  const file = join(Q, 'T6', `${answer}.png`);
  if (!existsSync(file)) continue;
  const t = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const f = await sharp(join(Q, 'now', `${answer}.png`))
    .resize(t.info.width, t.info.height, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer();
  const holes = findBasinHoles(t.data, t.info.width, t.info.height);
  const a = outline(t.data, t.info.width, t.info.height),
    b = outline(f, t.info.width, t.info.height);
  let inter = 0,
    union = 0;
  for (let i = 0; i < a.length; i++) {
    if (a[i] && b[i]) inter++;
    if (a[i] || b[i]) union++;
  }
  const iou = +(inter / union).toFixed(4);
  if (holes.length) flagged++;
  if (iou >= 0.97) iouOk++;
  out.push({ answer, h1: holes.map((h) => ({ area: h.area, box: h.box })), iou });
  console.log(`${answer.padEnd(28)} H1 ${holes.length} IoU ${iou}`);
}
console.log(`T6 ${out.length}: H1 잡음 ${flagged}, IoU ≥ 0.97 ${iouOk}`);
writeFileSync(
  'test-results/hole-trace/touch-check.json',
  JSON.stringify({ flagged, iouOk, rows: out }, null, 1),
);
