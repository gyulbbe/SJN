/**
 * Step 133 (docs/limits-ideas-20261206.md, 7-a H1): a free automatic check for "a round hole the photo does
 * not have" in a basin side/back direction photo. Runs over every saved Cloudflare N1-family answer
 * (test-results/basin-side-20261204/runs/cf/<class>/{other,rep}/{N1,N1R,N1C1,N1C2}/*.png, 71 answers) and
 * compares with the supervisor's hole labels (stage 3 verdict + blind-step-120 verdict). No AI call.
 *
 * Thresholds were written before the first run (below, THRESHOLDS); a second set, if any, is reported as
 * tuned on the same data.
 *
 *   npx tsx tests/limits-ideas/hole-detect.ts [--json '{"drop":40,...}'] [--seed 1003]
 * Output: test-results/limits-ideas/hole-detect.json and a table on stdout. Step 134: `--seed N` checks
 * only the answers of that seed (new answers, no labels yet: the supervisor sets them by eye) and writes
 * hole-detect-seed<N>.json.
 */
import { mkdirSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const ROOT = 'C:/dev/SJN-dev';
const RUNS = join(ROOT, 'test-results/basin-side-20261204/runs/cf');
export const THRESHOLDS = {
  drop: 40, // dark: luma ≤ local median (radius 15) − drop
  minArea: 0.0004, // of the image
  maxArea: 0.02,
  fill: 0.5, // area / bbox area
  aspect: 6, // long / short bbox side
  ring: 0.85, // share of the 3-px ring around the blob that is brighter than the blob mean + 30
  upper: 0.6, // centroid within the upper 60 % of the object's box
  radius: 15, // local mean box radius
};
const arg = process.argv.indexOf('--json');
const T = { ...THRESHOLDS, ...(arg > 0 ? JSON.parse(process.argv[arg + 1]) : {}) };
const seedAt = process.argv.indexOf('--seed');
const SEED = seedAt > 0 ? process.argv[seedAt + 1] : undefined;

/** Hole answers (interior wall hole) from the verdicts: stage 3 (blind-step-86) and blind-step-120. */
export const HOLES = new Set([
  'B6/other/N1/left-1001',
  'B7/other/N1/left-1001',
  'B12/other/N1/left-1001',
  'B12/rep/N1/left-1001',
  'B12/other/N1R/left-1001',
  'B6/other/N1C1/left-1001',
  'B7/other/N1C1/left-1001',
  'B12/other/N1C1/left-1001',
  'B20/other/N1C1/left-1001',
  'B12/other/N1C2/left-1001',
]);

async function luma(file: string) {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width,
    h = info.height;
  const L = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++)
    L[i] = 0.2126 * data[i * 3] + 0.7152 * data[i * 3 + 1] + 0.0722 * data[i * 3 + 2];
  return { L, w, h };
}
/** Box median approximation: mean of a (2r+1)² box via an integral image (fast; enough for a dark-blob test). */
function boxMean(L: Float32Array, w: number, h: number, r: number) {
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++)
    for (let x = 0, row = 0; x < w; x++) {
      row += L[y * w + x];
      I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row;
    }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - r),
        x1 = Math.min(w, x + r + 1),
        y0 = Math.max(0, y - r),
        y1 = Math.min(h, y + r + 1);
      const s = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0];
      out[y * w + x] = s / ((x1 - x0) * (y1 - y0));
    }
  return out;
}

export async function detect(file: string) {
  const { L, w, h } = await luma(file);
  const bg = (L[0] + L[w - 1] + L[(h - 1) * w] + L[h * w - 1]) / 4;
  let ox0 = w,
    oy0 = h,
    ox1 = -1,
    oy1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (Math.abs(L[y * w + x] - bg) > 12) {
        ox0 = Math.min(ox0, x);
        ox1 = Math.max(ox1, x);
        oy0 = Math.min(oy0, y);
        oy1 = Math.max(oy1, y);
      }
  const local = boxMean(L, w, h, T.radius);
  const dark = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++) if (L[i] <= local[i] - T.drop) dark[i] = 1;
  const seen = new Int32Array(w * h).fill(-1);
  const blobs: {
    area: number;
    box: number[];
    cy: number;
    mean: number;
    ring: number;
    fill: number;
    aspect: number;
  }[] = [];
  const stack: number[] = [];
  for (let s = 0; s < w * h; s++) {
    if (!dark[s] || seen[s] >= 0) continue;
    const id = blobs.length;
    const px: number[] = [];
    stack.push(s);
    seen[s] = id;
    while (stack.length) {
      const p = stack.pop()!;
      px.push(p);
      const x = p % w,
        y = (p / w) | 0;
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const nx = x + dx,
          ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const q = ny * w + nx;
        if (dark[q] && seen[q] < 0) {
          seen[q] = id;
          stack.push(q);
        }
      }
    }
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0,
      sum = 0,
      cy = 0;
    for (const p of px) {
      const x = p % w,
        y = (p / w) | 0;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      sum += L[p];
      cy += y;
    }
    const mean = sum / px.length;
    let ringN = 0,
      ringB = 0;
    for (let y = Math.max(0, y0 - 3); y <= Math.min(h - 1, y1 + 3); y++)
      for (let x = Math.max(0, x0 - 3); x <= Math.min(w - 1, x1 + 3); x++) {
        const p = y * w + x;
        if (seen[p] === id) continue;
        // within 3 px of the blob (Chebyshev)
        let near = false;
        for (let dy = -3; dy <= 3 && !near; dy++)
          for (let dx = -3; dx <= 3 && !near; dx++) {
            const nx = x + dx,
              ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < w && ny < h && seen[ny * w + nx] === id) near = true;
          }
        if (!near) continue;
        ringN++;
        if (L[p] > mean + 30) ringB++;
      }
    const bw = x1 - x0 + 1,
      bh = y1 - y0 + 1;
    blobs.push({
      area: px.length,
      box: [x0, y0, x1, y1],
      cy: cy / px.length,
      mean,
      ring: ringN ? ringB / ringN : 0,
      fill: px.length / (bw * bh),
      aspect: Math.max(bw, bh) / Math.min(bw, bh),
    });
  }
  const area = w * h;
  const hits = blobs.filter(
    (b) =>
      b.area >= T.minArea * area &&
      b.area <= T.maxArea * area &&
      b.fill >= T.fill &&
      b.aspect <= T.aspect &&
      b.ring >= T.ring &&
      oy1 > oy0 &&
      (b.cy - oy0) / (oy1 - oy0) <= T.upper,
  );
  return { w, h, hits };
}

const answers: string[] = [];
for (const cls of readdirSync(RUNS))
  for (const set of ['other', 'rep'])
    for (const m of ['N1', 'N1R', 'N1C1', 'N1C2']) {
      const dir = join(RUNS, cls, set, m);
      if (!existsSync(dir)) continue;
      for (const f of readdirSync(dir))
        if (f.endsWith('.png') && (!SEED || f.endsWith(`-${SEED}.png`)))
          answers.push(`${cls}/${set}/${m}/${f.slice(0, -4)}`);
    }
const rows = [];
let tp = 0,
  fp = 0,
  fn = 0,
  tn = 0;
for (const a of answers.sort()) {
  const r = await detect(join(RUNS, `${a}.png`));
  const flagged = r.hits.length > 0,
    hole = HOLES.has(a);
  if (flagged && hole) tp++;
  else if (flagged) fp++;
  else if (hole) fn++;
  else tn++;
  rows.push({
    answer: a,
    hole,
    flagged,
    hits: r.hits.map((b) => ({
      ...b,
      mean: Math.round(b.mean),
      ring: +b.ring.toFixed(2),
      fill: +b.fill.toFixed(2),
      aspect: +b.aspect.toFixed(1),
    })),
  });
  if (flagged || hole)
    console.log(
      `${hole ? 'HOLE' : '    '} ${flagged ? 'flag' : '    '} ${a} ${JSON.stringify(r.hits.map((b) => [b.area, b.box]))}`,
    );
}
console.log(`answers ${answers.length}: holes caught ${tp}/${tp + fn}, false flags ${fp}/${fp + tn}`);
mkdirSync(join(ROOT, 'test-results/limits-ideas'), { recursive: true });
writeFileSync(
  join(
    ROOT,
    'test-results/limits-ideas',
    SEED ? `hole-detect-seed${SEED}.json` : arg > 0 ? 'hole-detect-tuned.json' : 'hole-detect.json',
  ),
  JSON.stringify({ thresholds: T, tp, fp, fn, tn, rows }, null, 1),
);
