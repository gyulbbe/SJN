// Step 133 (7-a C path), no AI call: fill each blob the tuned hole check flags
// (test-results/limits-ideas/hole-detect-tuned.json, radius 40 / drop 30) with the ceramic around it: the
// blob grown by 3 px takes, per pixel, the mean of the ring 4–8 px outside the blob in the same row
// (left and right), so the bowl's vertical shading stays. Writes test-results/limits-ideas/hole-fill/<answer>.png
//   node tests/limits-ideas/hole-fill.mjs [detect json]   (step 134: test-results/limits-ideas/hole-detect-seed1003.json)
import { mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';

const RUNS = 'test-results/basin-side-20261204/runs/cf';
const det = JSON.parse(
  (await import('node:fs')).readFileSync(
    process.argv[2] ?? 'test-results/limits-ideas/hole-detect-tuned.json',
    'utf8',
  ),
);
for (const row of det.rows.filter((r) => r.flagged)) {
  const { data, info } = await sharp(join(RUNS, `${row.answer}.png`))
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width,
    h = info.height;
  const out = Buffer.from(data);
  for (const b of row.hits) {
    const [x0, y0, x1, y1] = b.box.map((v, i) => (i < 2 ? v - 3 : v + 3));
    for (let y = Math.max(0, y0); y <= Math.min(h - 1, y1); y++) {
      const ring = [];
      for (const x of [x0 - 8, x0 - 6, x0 - 4, x1 + 4, x1 + 6, x1 + 8]) if (x >= 0 && x < w) ring.push(x);
      for (let x = Math.max(0, x0); x <= Math.min(w - 1, x1); x++) {
        // linear between the left and right ring means
        const L = ring.filter((r) => r < x0),
          R = ring.filter((r) => r > x1);
        const mean = (xs, c) => xs.reduce((a, xx) => a + data[(y * w + xx) * 3 + c], 0) / xs.length;
        const t = (x - x0) / Math.max(1, x1 - x0);
        for (let c = 0; c < 3; c++)
          out[(y * w + x) * 3 + c] = Math.round((1 - t) * mean(L, c) + t * mean(R, c));
      }
    }
  }
  const file = join('test-results/limits-ideas/hole-fill', `${row.answer}.png`);
  mkdirSync(dirname(file), { recursive: true });
  await sharp(out, { raw: { width: w, height: h, channels: 3 } })
    .png()
    .toFile(file);
  console.log(row.answer, row.hole ? 'hole' : 'FALSE FLAG', row.hits.length);
}
