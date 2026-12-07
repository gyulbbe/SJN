/**
 * Step 139 (docs/hole-trace-20261206.md 9-2·9-3절), no AI call: X with the rim guard G1 (bright at most
 * band + 20) or G2 (not a long bright run), against X and the app now (main f8288ef), on the holes M1
 * finds (radius 80). Criteria as written before the results:
 *   1. B12 rep: changed pixels inside the long bright run by its left hole ≤ now
 *   2. the other filled saved sides: lip ≤ X + 1, largest trace ≤ X
 *   3. the new app-path filled answers: the same numbers no worse than X
 *   4. answers with no hole: bytes the same
 *   npx tsx tests/hole-trace/guard.ts
 * Output: test-results/hole-trace/guard.json, pictures test-results/hole-trace/quick/{XG1,XG2}/
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { BASIN_HOLE_GROW, fillBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { allAnswers, RUNS } from './answers';
import { luma, stepsFrom } from './measure';
import { traceOf } from './trace';
import { detect, fillVariant, type FillOptions } from './variants';

export const X: FillOptions = { brightNear: 8, brightBelow: 3, ringFilter: true };
export const XG1: FillOptions = { ...X, brightMax: 20 };
export const XG2: FillOptions = { ...X, skipLongBright: true };
const Q = 'test-results/hole-trace/quick';
const APP = 'test-results/hole-trace/app';

type Answer = { name: string; file: string; set: 'saved' | 'new'; side: boolean };
const answers: Answer[] = allAnswers().map((a) => ({
  name: a,
  file: join(RUNS, `${a}.png`),
  set: 'saved',
  side: /\/(left|right)-\d+$/.test(a),
}));
for (const place of readdirSync(APP).filter((p) => existsSync(join(APP, p, 'done.json')))) {
  const done = JSON.parse(readFileSync(join(APP, place, 'done.json'), 'utf8'));
  for (const r of done.requests as { n: number; direction: string; raw?: string }[])
    if (r.raw)
      answers.push({ name: `${place}/n${r.n}`, file: r.raw, set: 'new', side: r.direction !== 'back' });
}
const save = async (name: string, kind: string, px: ArrayLike<number>, w: number, h: number) => {
  const file = join(Q, kind, `${name}.png`);
  mkdirSync(dirname(file), { recursive: true });
  await sharp(Buffer.from(px as Uint8ClampedArray), { raw: { width: w, height: h, channels: 4 } })
    .png()
    .toFile(file);
};
/** 9-2절's groove measure: the long bright run by `box` (received picture), changed pixels inside it. */
function rimBand(data: ArrayLike<number>, w: number, h: number, pixels: number[], box: number[]) {
  const n = w * h;
  const L = luma(data, n);
  const dist = stepsFrom(pixels, w, h, 20);
  const band: number[] = [];
  for (let i = 0; i < n; i++)
    if (dist[i] >= BASIN_HOLE_GROW.band[0] && dist[i] <= BASIN_HOLE_GROW.band[1]) band.push(L[i]);
  band.sort((a, b) => a - b);
  const ref = band[band.length >> 1];
  const size = Math.max(box[2] - box[0] + 1, box[3] - box[1] + 1);
  const seen = new Uint8Array(n),
    long = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    if (seen[s] || dist[s] < 0 || dist[s] > 8 || !(L[s] > ref + 3)) continue;
    const px: number[] = [];
    const stack = [s];
    seen[s] = 1;
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0;
    while (stack.length) {
      const p = stack.pop()!;
      px.push(p);
      const x = p % w,
        y = (p / w) | 0;
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx,
            ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const q = ny * w + nx;
          if (!seen[q] && L[q] > ref + 3) {
            seen[q] = 1;
            stack.push(q);
          }
        }
    }
    if (Math.max(box[0] - x0, x1 - box[2], box[1] - y0, y1 - box[3]) > 2 * size)
      for (const p of px) long[p] = 1;
  }
  return long;
}
const changedIn = (mask: Uint8Array, data: ArrayLike<number>, out: ArrayLike<number>) => {
  let c = 0;
  for (let i = 0; i < mask.length; i++)
    if (mask[i] && [0, 1, 2].some((k) => out[i * 4 + k] !== data[i * 4 + k])) c++;
  return c;
};

if (process.argv[1]?.endsWith('guard.ts')) {
  const rows: Record<string, unknown>[] = [];
  let noHole = 0,
    noHoleSame = 0;
  let groove: Record<string, number> = {};
  for (const a of answers) {
    const { data, info } = await sharp(a.file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const w = info.width,
      h = info.height;
    const holes = detect(data, w, h, { radius: 80 });
    const now = fillBasinHoles(data, w, h, detect(data, w, h, { radius: 40 }));
    if (!holes.length) {
      // No hole for M1: the picture is kept; with no H1 hole either it is f8288ef's byte for byte.
      noHole++;
      if (!now) noHoleSame++;
      continue;
    }
    if (!a.side) continue;
    const fills: Record<string, Uint8ClampedArray> = {
      X: fillVariant(data, w, h, holes, X)!,
      XG1: fillVariant(data, w, h, holes, XG1)!,
      XG2: fillVariant(data, w, h, holes, XG2)!,
    };
    for (const k of ['XG1', 'XG2']) await save(a.name, k, fills[k], w, h);
    const row: Record<string, unknown> = { answer: a.name, set: a.set };
    for (const [k, f] of Object.entries(fills)) {
      const { changed, lip, traceLargest, tracePx, seam } = traceOf(data, f, w, h);
      row[k] = { changed, lip, traceLargest, tracePx, seam };
    }
    if (now) {
      const { changed, lip, traceLargest, tracePx, seam } = traceOf(data, now, w, h);
      row.now = { changed, lip, traceLargest, tracePx, seam };
    }
    if (a.name === 'B12/rep/N1/left-1001') {
      const left = holes.find((b) => b.box[0] < 400)!;
      const band = rimBand(data, w, h, left.pixels, left.box);
      groove = {
        band: band.reduce((s, v) => s + v, 0),
        now: changedIn(band, data, now!),
        X: changedIn(band, data, fills.X),
        XG1: changedIn(band, data, fills.XG1),
        XG2: changedIn(band, data, fills.XG2),
      };
    }
    rows.push(row);
  }
  type N = { lip: number; traceLargest: number };
  const verdict = (k: 'XG1' | 'XG2', set: string) => {
    const others = rows.filter((r) => r.set === set && r.answer !== 'B12/rep/N1/left-1001');
    const bad = others.filter(
      (r) => (r[k] as N).lip > (r.X as N).lip + 1 || (r[k] as N).traceLargest > (r.X as N).traceLargest,
    );
    return { n: others.length, bad: bad.map((r) => r.answer) };
  };
  for (const r of rows) {
    const f = (k: string) => {
      const t = r[k] as (N & { changed: number }) | undefined;
      return t ? `${k} C ${t.changed} lip ${t.lip} tr ${t.traceLargest}` : `${k} —`;
    };
    console.log(
      `${String(r.answer).padEnd(28)} ${r.set} | ${f('now')} | ${f('X')} | ${f('XG1')} | ${f('XG2')}`,
    );
  }
  const result = {
    groove,
    saved: { XG1: verdict('XG1', 'saved'), XG2: verdict('XG2', 'saved') },
    new: { XG1: verdict('XG1', 'new'), XG2: verdict('XG2', 'new') },
    noHole,
    noHoleSame,
    rows,
  };
  console.log(JSON.stringify({ groove, saved: result.saved, new: result.new, noHole, noHoleSame }));
  writeFileSync('test-results/hole-trace/guard.json', JSON.stringify(result, null, 1));
}
