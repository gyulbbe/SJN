/**
 * Step 141 1절 (docs/remain-ideas-20261207.md), no AI call: 7-a's leftovers on today's app (main 5c1b7c9)
 * over the saved 92 + new app-path 37 answers.
 *   - dark leftover beside a fill (B13's triangle): unchanged pixels 1–6 steps outside the filled area,
 *     more than 3 L* darker than the median of the unchanged pixels 7–12 steps out; the largest 4-way piece
 *   - e19's faint ring (B13-left raw-6): L* in rings around its centre
 *   npx tsx tests/remain-ideas/measure-7a.ts
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { fillBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { allAnswers, RUNS } from '../hole-trace/answers';
import { lab, stepsFrom } from '../hole-trace/measure';

const APP = 'test-results/hole-trace/app';
const files: [string, string][] = allAnswers().map((a) => [a, join(RUNS, `${a}.png`)]);
for (const p of readdirSync(APP).filter((p) => existsSync(join(APP, p, 'done.json'))))
  for (const r of JSON.parse(readFileSync(join(APP, p, 'done.json'), 'utf8')).requests as {
    n: number;
    raw?: string;
  }[])
    if (r.raw) files.push([`${p}/n${r.n}`, r.raw]);
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1];
const rows: Record<string, unknown>[] = [];
for (const [name, file] of files) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width,
    h = info.height,
    n = w * h;
  const fill = fillBasinHoles(data, w, h);
  if (!fill) continue;
  const seeds: number[] = [];
  for (let i = 0; i < n; i++) if ([0, 1, 2].some((c) => fill[i * 4 + c] !== data[i * 4 + c])) seeds.push(i);
  const dist = stepsFrom(seeds, w, h, 12);
  const L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = lab(fill[i * 4], fill[i * 4 + 1], fill[i * 4 + 2])[0];
  const ref = median(
    seeds.length ? [...Array(n).keys()].filter((i) => dist[i] >= 7 && dist[i] <= 12).map((i) => L[i]) : [0],
  );
  const dark = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (dist[i] >= 1 && dist[i] <= 6 && L[i] < ref - 3) dark[i] = 1;
  let largest = 0,
    deepest = 0;
  const seen = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    if (!dark[s] || seen[s]) continue;
    const stack = [s];
    seen[s] = 1;
    let size = 0,
      low = 0;
    while (stack.length) {
      const p = stack.pop()!;
      size++;
      low = Math.max(low, ref - L[p]);
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
        if (q >= 0 && q < n && dark[q] && !seen[q]) {
          seen[q] = 1;
          stack.push(q);
        }
    }
    if (size > largest) {
      largest = size;
      deepest = low;
    }
  }
  rows.push({
    name,
    side: !/back/.test(name),
    changed: seeds.length,
    ref: +ref.toFixed(1),
    largest,
    deepest: +deepest.toFixed(1),
  });
}
// e19's faint ring.
const e19 = await sharp(join(APP, 'B13-left/raw-6.png'))
  .ensureAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const ring: Record<string, number> = {};
let best = { x: 0, y: 0, d: 0 };
for (let cy = 235; cy <= 260; cy++)
  for (let cx = 450; cx <= 476; cx++) {
    const at = (r0: number, r1: number) => {
      const v: number[] = [];
      for (let y = cy - r1; y <= cy + r1; y++)
        for (let x = cx - r1; x <= cx + r1; x++) {
          const r = Math.hypot(x - cx, y - cy);
          if (r >= r0 && r <= r1) {
            const i = (y * e19.info.width + x) * 4;
            v.push(lab(e19.data[i], e19.data[i + 1], e19.data[i + 2])[0]);
          }
        }
      return median(v);
    };
    const d = at(18, 26) - at(7, 11);
    if (Math.abs(d) > Math.abs(best.d)) best = { x: cx, y: cy, d };
  }
for (const [r0, r1] of [
  [0, 4],
  [5, 8],
  [9, 12],
  [13, 17],
  [18, 26],
]) {
  const v: number[] = [];
  for (let y = best.y - r1; y <= best.y + r1; y++)
    for (let x = best.x - r1; x <= best.x + r1; x++) {
      const r = Math.hypot(x - best.x, y - best.y);
      if (r >= r0 && r <= r1) {
        const i = (y * e19.info.width + x) * 4;
        v.push(lab(e19.data[i], e19.data[i + 1], e19.data[i + 2])[0]);
      }
    }
  ring[`${r0}-${r1}`] = +median(v).toFixed(1);
}
mkdirSync('test-results/remain-ideas', { recursive: true });
writeFileSync(
  'test-results/remain-ideas/measure-7a.json',
  JSON.stringify({ rows, e19: { centre: best, ring } }, null, 1),
);
for (const r of rows) console.log(JSON.stringify(r));
console.log('e19', JSON.stringify(best), JSON.stringify(ring));
