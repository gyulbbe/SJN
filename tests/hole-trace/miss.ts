/**
 * Step 138 (docs/hole-trace-20261206.md 1-1절 놓침), no AI call: why H1 (main f8288ef `BASIN_HOLE`)
 * missed the big round hole of step 134's p11 (B14 other N1R 왼쪽 1003). Every dark blob of at least
 * a quarter of the least area is listed with its numbers and the first condition it fails, at radius
 * 40 (the app) and 60·80·120 (the rest of BASIN_HOLE as is).
 *
 *   npx tsx tests/hole-trace/miss.ts [answer]
 * Output: test-results/hole-trace/miss.json
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { BASIN_HOLE } from '../../src/lib/direction-photo/basin-hole';
import { RUNS } from './answers';
import { luma } from './measure';

export type BlobReport = {
  area: number;
  areaShare: number;
  fill: number;
  aspect: number;
  upper: number;
  ring: number;
  box: [number, number, number, number];
  fails: string[];
};

/** H1's steps with every blob kept and the conditions it fails named (BASIN_HOLE with `radius`). */
export function explainH1(
  data: ArrayLike<number>,
  w: number,
  h: number,
  radius: number,
  drop = BASIN_HOLE.drop,
) {
  const T = { ...BASIN_HOLE, radius, drop };
  const n = w * h;
  const L = luma(data, n);
  const bg = (L[0] + L[w - 1] + L[(h - 1) * w] + L[n - 1]) / 4;
  let oy0 = h,
    oy1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (Math.abs(L[y * w + x] - bg) > 12) {
        oy0 = Math.min(oy0, y);
        oy1 = Math.max(oy1, y);
      }
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++)
    for (let x = 0, row = 0; x < w; x++) {
      row += L[y * w + x];
      I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row;
    }
  const dark = new Uint8Array(n);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const x0 = Math.max(0, x - T.radius),
        x1 = Math.min(w, x + T.radius + 1),
        y0 = Math.max(0, y - T.radius),
        y1 = Math.min(h, y + T.radius + 1);
      const s = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0];
      if (L[y * w + x] <= s / ((x1 - x0) * (y1 - y0)) - T.drop) dark[y * w + x] = 1;
    }
  const seen = new Int32Array(n).fill(-1);
  const out: BlobReport[] = [];
  let id = 0;
  for (let s = 0; s < n; s++) {
    if (!dark[s] || seen[s] >= 0) continue;
    const blob = id++;
    const px: number[] = [];
    const stack = [s];
    seen[s] = blob;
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
          seen[q] = blob;
          stack.push(q);
        }
      }
    }
    if (px.length < (T.minArea * n) / 4) continue;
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
    const bw = x1 - x0 + 1,
      bh = y1 - y0 + 1;
    const mean = sum / px.length;
    let ringN = 0,
      ringB = 0;
    for (let y = Math.max(0, y0 - 3); y <= Math.min(h - 1, y1 + 3); y++)
      for (let x = Math.max(0, x0 - 3); x <= Math.min(w - 1, x1 + 3); x++) {
        const p = y * w + x;
        if (seen[p] === blob) continue;
        let near = false;
        for (let dy = -3; dy <= 3 && !near; dy++)
          for (let dx = -3; dx <= 3 && !near; dx++) {
            const nx = x + dx,
              ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < w && ny < h && seen[ny * w + nx] === blob) near = true;
          }
        if (!near) continue;
        ringN++;
        if (L[p] > mean + 30) ringB++;
      }
    const r: BlobReport = {
      area: px.length,
      areaShare: +(px.length / n).toFixed(5),
      fill: +(px.length / (bw * bh)).toFixed(2),
      aspect: +(Math.max(bw, bh) / Math.min(bw, bh)).toFixed(2),
      upper: oy1 > oy0 ? +((cy / px.length - oy0) / (oy1 - oy0)).toFixed(2) : NaN,
      ring: ringN ? +(ringB / ringN).toFixed(2) : 0,
      box: [x0, y0, x1, y1],
      fails: [],
    };
    if (px.length < T.minArea * n) r.fails.push('넓이 하한');
    if (px.length > T.maxArea * n) r.fails.push('넓이 상한');
    if (r.fill < T.fill) r.fails.push('채움');
    if (r.aspect > T.aspect) r.fails.push('길쭉함');
    if (!(r.upper <= T.upper)) r.fails.push('위치');
    if (r.ring < T.ring) r.fails.push('둘레');
    out.push(r);
  }
  return out;
}

if (process.argv[1]?.endsWith('miss.ts')) {
  const answer = process.argv[2] ?? 'B14/other/N1R/left-1003';
  const { data, info } = await sharp(join(RUNS, `${answer}.png`))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const result: Record<string, BlobReport[]> = {};
  for (const radius of [40, 60, 80, 120]) {
    result[radius] = explainH1(data, info.width, info.height, radius);
    console.log(`radius ${radius}:`);
    for (const b of result[radius])
      console.log(
        `  area ${b.area} (${(b.areaShare * 100).toFixed(2)}%) fill ${b.fill} aspect ${b.aspect} upper ${b.upper} ring ${b.ring} box ${b.box.join(',')} → ${b.fails.length ? b.fails.join('·') : '통과'}`,
      );
  }
  mkdirSync('test-results/hole-trace', { recursive: true });
  writeFileSync('test-results/hole-trace/miss.json', JSON.stringify({ answer, result }, null, 1));
}
