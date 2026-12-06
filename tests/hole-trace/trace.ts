/**
 * Step 138 (docs/hole-trace-20261206.md 1-1절), no AI call: the trace the app's side-hole fill
 * (main f8288ef, src/lib/direction-photo/basin-hole.ts) leaves on the 12 saved answers it fills,
 * measured as written before the results, and the cause of B6's crescent and B13's mark.
 *
 *   npx tsx tests/hole-trace/trace.ts
 * Output: test-results/hole-trace/trace.json (+ table on stdout)
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { BASIN_HOLE_GROW, fillBasinHoles, findBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { allAnswers, RUNS } from './answers';
import { lab, luma, stepsFrom } from './measure';

const OLD = 'test-results/limits-ideas/hole-fill-136';
export type TraceNumbers = ReturnType<typeof traceOf>;

/** 1-1절's numbers for one filled picture against the received one. */
export function traceOf(rec: ArrayLike<number>, fill: ArrayLike<number>, w: number, h: number) {
  const n = w * h;
  const changed = new Uint8Array(n);
  for (let i = 0; i < n; i++)
    if (
      rec[i * 4] !== fill[i * 4] ||
      rec[i * 4 + 1] !== fill[i * 4 + 1] ||
      rec[i * 4 + 2] !== fill[i * 4 + 2]
    )
      changed[i] = 1;
  const seeds: number[] = [];
  for (let i = 0; i < n; i++) if (changed[i]) seeds.push(i);
  const dist = stepsFrom(seeds, w, h, 6);
  const L = new Float32Array(n),
    A = new Float32Array(n),
    B = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const [l, a, b] = lab(fill[i * 4], fill[i * 4 + 1], fill[i * 4 + 2]);
    L[i] = l;
    A[i] = a;
    B[i] = b;
  }
  const mean = (set: number[], arr: Float32Array) => set.reduce((s, i) => s + arr[i], 0) / (set.length || 1);
  const E: number[] = [],
    O: number[] = [],
    C = seeds;
  for (let i = 0; i < n; i++) {
    if (dist[i] >= 1 && dist[i] <= 2) E.push(i);
    if (dist[i] >= 3 && dist[i] <= 6) O.push(i);
  }
  const dLE = mean(E, L) - mean(O, L);
  const dabE = Math.hypot(mean(E, A) - mean(O, A), mean(E, B) - mean(O, B));
  const dLC = mean(C, L) - mean(O, L);
  // Trace pixels: E against the median L*, a*, b* of the O pixels in its 7×7 window.
  const isO = new Uint8Array(n);
  for (const i of O) isO[i] = 1;
  const trace = new Uint8Array(n);
  const med = (xs: number[]) => {
    xs.sort((p, q) => p - q);
    return xs[xs.length >> 1];
  };
  for (const i of E) {
    const x = i % w,
      y = (i / w) | 0;
    const ls: number[] = [],
      as: number[] = [],
      bs: number[] = [];
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const xx = x + dx,
          yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx;
        if (!isO[j]) continue;
        ls.push(L[j]);
        as.push(A[j]);
        bs.push(B[j]);
      }
    if (!ls.length) continue;
    const dl = L[i] - med(ls),
      dab = Math.hypot(A[i] - med(as), B[i] - med(bs));
    if (Math.abs(dl) > 3 || dab > 3) trace[i] = 1;
  }
  // The largest 8-connected piece of trace pixels.
  const seen = new Uint8Array(n);
  let largest: number[] = [];
  let count = 0;
  for (let s = 0; s < n; s++) {
    if (!trace[s]) continue;
    count++;
    if (seen[s]) continue;
    const piece: number[] = [];
    const stack = [s];
    seen[s] = 1;
    while (stack.length) {
      const p = stack.pop()!;
      piece.push(p);
      const x = p % w,
        y = (p / w) | 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const xx = x + dx,
            yy = y + dy;
          if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
          const q = yy * w + xx;
          if (trace[q] && !seen[q]) {
            seen[q] = 1;
            stack.push(q);
          }
        }
    }
    if (piece.length > largest.length) largest = piece;
  }
  // Vertical seams: mean |ΔL*| between rows inside C over the same outside C within C's box.
  let x0 = w,
    y0 = h,
    x1 = 0,
    y1 = 0;
  for (const i of C) {
    x0 = Math.min(x0, i % w);
    x1 = Math.max(x1, i % w);
    y0 = Math.min(y0, (i / w) | 0);
    y1 = Math.max(y1, (i / w) | 0);
  }
  let inS = 0,
    inN = 0,
    outS = 0,
    outN = 0;
  for (let y = Math.max(1, y0 - 6); y <= Math.min(h - 1, y1 + 6); y++)
    for (let x = Math.max(0, x0 - 6); x <= Math.min(w - 1, x1 + 6); x++) {
      const i = y * w + x,
        up = i - w;
      const d = Math.abs(L[i] - L[up]);
      if (changed[i] && changed[up]) {
        inS += d;
        inN++;
      } else if (!changed[i] && !changed[up]) {
        outS += d;
        outN++;
      }
    }
  const seam = inN && outN && outS ? inS / inN / (outS / outN) : 0;
  // 1-3 (added after looking): a bright lip left 1–4 steps outside C, brighter than the outside
  // ring nearby (3–6 steps... here 5–8, past the lip) by more than 1 L*; and the rows of C whose
  // received ring (x0−8…−4 / x1+4…+8) is more than 6 luma darker than the ring's own median.
  const far = stepsFrom(seeds, w, h, 8);
  let lip = 0;
  for (let i = 0; i < n; i++) {
    if (far[i] < 1 || far[i] > 4) continue;
    const x = i % w,
      y = (i / w) | 0;
    const ls: number[] = [];
    for (let dy = -4; dy <= 4; dy++)
      for (let dx = -4; dx <= 4; dx++) {
        const xx = x + dx,
          yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx;
        if (far[j] >= 5 && far[j] <= 8) ls.push(L[j]);
      }
    if (ls.length >= 5 && L[i] - med(ls) > 1) lip++;
  }
  const Y = luma(rec, n);
  const ringY: number[] = [];
  const rowRings: { y: number; left: number[]; right: number[] }[] = [];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!changed[y * w + x]) continue;
      let x1r = x;
      while (x1r + 1 < w && changed[y * w + x1r + 1]) x1r++;
      const pick = (xs: number[]) => xs.filter((v) => v >= 0 && v < w).map((v) => Y[y * w + v]);
      const left = pick([x - 8, x - 6, x - 4]),
        right = pick([x1r + 4, x1r + 6, x1r + 8]);
      ringY.push(...left, ...right);
      rowRings.push({ y, left, right });
      x = x1r;
    }
  const ringMed = [...ringY].sort((p, q) => p - q)[ringY.length >> 1];
  const avg = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / (xs.length || 1);
  const darkRows = rowRings.filter(
    (r) => (r.left.length && avg(r.left) < ringMed - 6) || (r.right.length && avg(r.right) < ringMed - 6),
  ).length;
  return {
    changed: C.length,
    dLE: +dLE.toFixed(2),
    dabE: +dabE.toFixed(2),
    dLC: +dLC.toFixed(2),
    tracePx: count,
    traceLargest: largest.length,
    seam: +seam.toFixed(2),
    lip,
    darkRows,
    rows: rowRings.length,
    largest,
  };
}

/** The cause of the largest trace piece (1-1절 가름 가–마). */
function causeOf(rec: ArrayLike<number>, fill: ArrayLike<number>, w: number, h: number, t: TraceNumbers) {
  const n = w * h;
  const holes = findBasinHoles(rec, w, h);
  const blob = holes.flatMap((hole) => hole.pixels);
  const steps = stepsFrom(blob, w, h, 40);
  const Y = luma(rec, n);
  const band = (a: number, b: number) => {
    const xs: number[] = [];
    for (let i = 0; i < n; i++) if (steps[i] >= a && steps[i] <= b) xs.push(Y[i]);
    xs.sort((p, q) => p - q);
    return xs[xs.length >> 1];
  };
  const ref = band(BASIN_HOLE_GROW.band[0], BASIN_HOLE_GROW.band[1]);
  const far = band(14, 20);
  const piece = t.largest;
  let dlSmall = 0,
    abBig = 0,
    beyond = 0,
    notDark = 0,
    maxSteps = 0;
  const fl = (i: number) => lab(fill[i * 4], fill[i * 4 + 1], fill[i * 4 + 2]);
  // Against the outside ring medians, as the trace test did, summarised per piece.
  for (const i of piece) {
    const s = steps[i];
    maxSteps = Math.max(maxSteps, s);
    if (s > BASIN_HOLE_GROW.reach + BASIN_HOLE_GROW.pad) beyond++;
    if (Y[i] >= ref - BASIN_HOLE_GROW.below) notDark++;
  }
  // Profile from the blob's centre to the piece's centre and 12 px past it.
  const cx = blob.reduce((s, i) => s + (i % w), 0) / blob.length,
    cy = blob.reduce((s, i) => s + ((i / w) | 0), 0) / blob.length;
  const px = piece.reduce((s, i) => s + (i % w), 0) / piece.length,
    py = piece.reduce((s, i) => s + ((i / w) | 0), 0) / piece.length;
  const len = Math.hypot(px - cx, py - cy);
  const profile = [];
  for (let r = 0; r <= len + 12; r++) {
    const x = Math.round(cx + ((px - cx) * r) / len),
      y = Math.round(cy + ((py - cy) * r) / len);
    if (x < 0 || y < 0 || x >= w || y >= h) break;
    const i = y * w + x;
    const [lr, ar, br] = lab(rec[i * 4], rec[i * 4 + 1], rec[i * 4 + 2]);
    const [lf, af, bf] = fl(i);
    profile.push({
      r,
      steps: steps[i],
      rec: [+lr.toFixed(1), +ar.toFixed(1), +br.toFixed(1)],
      fill: [+lf.toFixed(1), +af.toFixed(1), +bf.toFixed(1)],
    });
  }
  // Per-pixel L* and ab against the median of the outside ring nearby (the trace test's numbers).
  const changed = (i: number) =>
    rec[i * 4] !== fill[i * 4] || rec[i * 4 + 1] !== fill[i * 4 + 1] || rec[i * 4 + 2] !== fill[i * 4 + 2];
  const seeds: number[] = [];
  for (let i = 0; i < n; i++) if (changed(i)) seeds.push(i);
  const dist = stepsFrom(seeds, w, h, 6);
  for (const i of piece) {
    const x = i % w,
      y = (i / w) | 0;
    const ls: number[] = [],
      as: number[] = [],
      bs: number[] = [];
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const xx = x + dx,
          yy = y + dy;
        if (xx < 0 || yy < 0 || xx >= w || yy >= h) continue;
        const j = yy * w + xx;
        if (dist[j] < 3 || dist[j] > 6) continue;
        const [l, a, b] = fl(j);
        ls.push(l);
        as.push(a);
        bs.push(b);
      }
    const m = (xs: number[]) => xs.sort((p, q) => p - q)[xs.length >> 1];
    const [l, a, b] = fl(i);
    if (Math.abs(l - m(ls)) <= 3) dlSmall++;
    if (Math.hypot(a - m(as), b - m(bs)) > 3) abBig++;
  }
  return {
    piece: piece.length,
    ref: +ref.toFixed(1),
    far: +far.toFixed(1),
    gaLightSameColourDiff: { dlSmall, abBig },
    naBeyondReach: beyond,
    maxSteps,
    daNotDarkEnough: notDark,
    raShadowInBand: +(far - ref).toFixed(1),
    seam: t.seam,
    profile,
  };
}

if (process.argv[1]?.endsWith('trace.ts')) {
  const rows = [];
  let sameAs136 = 0;
  for (const answer of allAnswers()) {
    if (!/\/(left|right)-\d+$/.test(answer)) continue;
    const { data, info } = await sharp(join(RUNS, `${answer}.png`))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const w = info.width,
      h = info.height;
    const fill = fillBasinHoles(data, w, h);
    if (!fill) continue;
    const old = await sharp(join(OLD, `${answer}.png`))
      .ensureAlpha()
      .raw()
      .toBuffer();
    if (Buffer.from(fill.buffer).equals(old)) sameAs136++;
    const t = traceOf(data, fill, w, h);
    const cause =
      answer === 'B6/other/N1R/left-1003' || answer === 'B13/other/N1R/left-1003'
        ? causeOf(data, fill, w, h, t)
        : undefined;
    const { largest, ...numbers } = t;
    void largest;
    rows.push({ answer, check: answer.endsWith('-1003'), ...numbers, ...(cause && { cause }) });
  }
  for (const r of rows)
    console.log(
      `${r.answer.padEnd(28)} ${r.check ? 'check' : 'dev  '} C ${String(r.changed).padStart(5)} ΔL_E ${r.dLE.toFixed(2).padStart(6)} Δab_E ${r.dabE.toFixed(2).padStart(5)} ΔL_C ${r.dLC.toFixed(2).padStart(6)} trace ${String(r.tracePx).padStart(4)} largest ${String(r.traceLargest).padStart(4)} seam ${r.seam} | lip ${r.lip} darkRows ${r.darkRows}/${r.rows}`,
    );
  console.log(`filled ${rows.length}, same bytes as step 136: ${sameAs136}/${rows.length}`);
  for (const r of rows)
    if (r.cause) {
      const { profile, ...c } = r.cause;
      console.log(r.answer, JSON.stringify(c));
      for (const p of profile)
        console.log(`  r ${p.r} steps ${p.steps} rec ${p.rec.join('/')} fill ${p.fill.join('/')}`);
    }
  mkdirSync('test-results/hole-trace', { recursive: true });
  writeFileSync('test-results/hole-trace/trace.json', JSON.stringify({ sameAs136, rows }, null, 1));
}
void readFileSync;
