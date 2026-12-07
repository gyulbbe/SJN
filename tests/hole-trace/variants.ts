/**
 * Step 138 5단계 (docs/hole-trace-20261206.md 3-4절), no AI call: the quick-check candidates, as test
 * copies of main f8288ef's `findBasinHoles`·`fillBasinHoles` (src/lib/direction-photo/basin-hole.ts)
 * with the ideas switched on one by one. With every switch off both give the app's result byte for byte
 * (checked in quick.ts).
 *   detect: M1 `radius` (40 → 80), M2 `low` (two thresholds: a blob is the pixels `low` darker than the
 *     box mean connected to at least one `drop`-darker pixel).
 *   fill: T1 `bright` (grow through pixels more than `below` brighter than the band as well as darker),
 *     T2 `ringFilter` (each row's end colours only from pixels within `below` of the band, else the
 *     band's own colour), T3 `smooth` (2D: Laplace from the whole edge, starting from the row joins),
 *     T4 `grain` (the received picture's fine grain, mirrored in from beside the run).
 */
import { BASIN_HOLE, BASIN_HOLE_GROW, type BasinHole } from '../../src/lib/direction-photo/basin-hole';
import { luma } from './measure';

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

export type DetectOptions = { radius?: number; low?: number };

export function detect(data: ArrayLike<number>, w: number, h: number, o: DetectOptions = {}): BasinHole[] {
  const T = { ...BASIN_HOLE, radius: o.radius ?? BASIN_HOLE.radius };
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
  const local = boxMean(L, w, h, T.radius);
  const dark = new Uint8Array(n);
  // 2 = drop-dark (a seed), 1 = only low-dark (joins a blob that has a seed).
  for (let i = 0; i < n; i++)
    if (L[i] <= local[i] - T.drop) dark[i] = 2;
    else if (o.low !== undefined && L[i] <= local[i] - o.low) dark[i] = 1;
  const seen = new Int32Array(n).fill(-1);
  const holes: BasinHole[] = [];
  let id = 0;
  const stack: number[] = [];
  for (let s = 0; s < n; s++) {
    if (!dark[s] || seen[s] >= 0) continue;
    const blob = id++;
    const px: number[] = [];
    let seeds = 0;
    stack.push(s);
    seen[s] = blob;
    while (stack.length) {
      const p = stack.pop()!;
      px.push(p);
      if (dark[p] === 2) seeds++;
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
    if (!seeds) continue;
    if (px.length < T.minArea * n || px.length > T.maxArea * n) continue;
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
    if (px.length / (bw * bh) < T.fill || Math.max(bw, bh) / Math.min(bw, bh) > T.aspect) continue;
    if (!(oy1 > oy0) || (cy / px.length - oy0) / (oy1 - oy0) > T.upper) continue;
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
    if ((ringN ? ringB / ringN : 0) < T.ring) continue;
    holes.push({ pixels: px, area: px.length, box: [x0, y0, x1, y1] });
  }
  return holes;
}

/**
 * G2: the bright pieces (luma > `above`, 8-connected) that start within `near` steps of the blob and
 * reach past its box by more than twice the box's size: a bowl's rim, not a hole's lip.
 */
function longBright(
  L: Float32Array,
  w: number,
  h: number,
  dist: Int16Array,
  box: readonly number[],
  above: number,
  near: number,
) {
  const n = w * h;
  const [bx0, by0, bx1, by1] = box;
  const size = Math.max(bx1 - bx0 + 1, by1 - by0 + 1);
  const seen = new Uint8Array(n);
  const long = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    if (seen[s] || dist[s] < 0 || dist[s] > near || !(L[s] > above)) continue;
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
          if (!seen[q] && L[q] > above) {
            seen[q] = 1;
            stack.push(q);
          }
        }
    }
    if (Math.max(bx0 - x0, x1 - bx1, by0 - y0, y1 - by1) > 2 * size) for (const p of px) long[p] = 1;
  }
  return long;
}

export type FillOptions = {
  /** T5: the darker-pixel growth's reach (BASIN_HOLE_GROW.reach 10). */
  reach?: number;
  /** T1 tuned on the saved answers (4절): pixels this many steps from the blob, brighter than the band by `brightBelow`, joined even when not connected. */
  brightNear?: number;
  brightBelow?: number;
  /** G1 (9-2절): only pixels at most this much brighter than the band. */
  brightMax?: number;
  /** G2 (9-2절): not the pixels of a long bright run (a bowl's rim) past the blob's box. */
  skipLongBright?: boolean;
  bright?: boolean;
  ringFilter?: boolean;
  smooth?: boolean;
  grain?: boolean;
};

export function fillVariant(
  data: ArrayLike<number>,
  w: number,
  h: number,
  holes: readonly BasinHole[],
  o: FillOptions = {},
): Uint8ClampedArray | undefined {
  if (!holes.length) return undefined;
  const n = w * h;
  const L = luma(data, n);
  const G = BASIN_HOLE_GROW;
  const mask = new Uint8Array(n);
  // The band's luma and colour for each masked pixel (T2).
  const refL = new Float32Array(n);
  const refC = new Float32Array(n * 3);
  for (const hole of holes) {
    const dist = new Int16Array(n).fill(-1);
    let front = [...hole.pixels];
    for (const p of front) dist[p] = 0;
    const reach = o.reach ?? G.reach;
    const far = Math.max(G.band[1], reach);
    for (let step = 1; step <= far && front.length; step++) {
      const next: number[] = [];
      for (const p of front) {
        const x = p % w;
        for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
          if (q < 0 || q >= n || dist[q] >= 0) continue;
          dist[q] = step;
          next.push(q);
        }
      }
      front = next;
    }
    const band: number[] = [];
    for (let i = 0; i < n; i++) if (dist[i] >= G.band[0] && dist[i] <= G.band[1]) band.push(L[i]);
    band.sort((a, b) => a - b);
    const ref = band.length ? band[band.length >> 1] : 255;
    const colour = [0, 0, 0];
    let cn = 0;
    for (let i = 0; i < n; i++)
      if (dist[i] >= G.band[0] && dist[i] <= G.band[1] && Math.abs(L[i] - ref) <= 3) {
        for (let c = 0; c < 3; c++) colour[c] += data[i * 4 + c];
        cn++;
      }
    for (let c = 0; c < 3; c++) colour[c] = cn ? colour[c] / cn : ref;
    const grows = (v: number) => v < ref - G.below || (!!o.bright && v > ref + G.below);
    const grown = new Uint8Array(n);
    front = [...hole.pixels];
    for (const p of front) grown[p] = 1;
    for (let step = 1; step <= reach && front.length; step++) {
      const next: number[] = [];
      for (const p of front) {
        const x = p % w;
        for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
          if (q < 0 || q >= n || grown[q] || !grows(L[q])) continue;
          grown[q] = 1;
          next.push(q);
        }
      }
      front = next;
    }
    if (o.brightNear) {
      const lo = ref + (o.brightBelow ?? G.below),
        hi = o.brightMax === undefined ? Infinity : ref + o.brightMax;
      const long = o.skipLongBright ? longBright(L, w, h, dist, hole.box, ref + 3, o.brightNear) : undefined;
      for (let i = 0; i < n; i++)
        if (dist[i] >= 0 && dist[i] <= o.brightNear && L[i] > lo && L[i] <= hi && !long?.[i]) grown[i] = 1;
    }
    for (let i = 0; i < n; i++)
      if (grown[i]) {
        const x = i % w,
          y = (i / w) | 0;
        for (let dy = -G.pad; dy <= G.pad; dy++)
          for (let dx = -G.pad; dx <= G.pad; dx++) {
            const xx = x + dx,
              yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < w && yy < h) {
              const q = yy * w + xx;
              mask[q] = 1;
              refL[q] = ref;
              for (let c = 0; c < 3; c++) refC[q * 3 + c] = colour[c];
            }
          }
      }
  }
  const out = new Uint8ClampedArray(n * 4);
  out.set(data as ArrayLike<number>);
  const work = new Float32Array(n * 3);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      const x0 = x;
      let x1 = x;
      while (x1 + 1 < w && mask[y * w + x1 + 1]) x1++;
      const ref = refL[y * w + x0];
      const keep = (v: number) =>
        v >= 0 && v < w && !mask[y * w + v] && (!o.ringFilter || Math.abs(L[y * w + v] - ref) <= G.below);
      const left = [x0 - 8, x0 - 6, x0 - 4].filter(keep),
        right = [x1 + 4, x1 + 6, x1 + 8].filter(keep);
      const mean = (xs: number[], c: number) =>
        xs.reduce((s, v) => s + data[(y * w + v) * 4 + c], 0) / xs.length;
      for (let xx = x0; xx <= x1; xx++) {
        const t = (xx - x0 + 1) / (x1 - x0 + 2);
        for (let c = 0; c < 3; c++) {
          const own = o.ringFilter ? refC[(y * w + x0) * 3 + c] : data[(y * w + xx) * 4 + c];
          const a = left.length ? mean(left, c) : right.length ? mean(right, c) : own;
          const b = right.length ? mean(right, c) : a;
          const v = (1 - t) * a + t * b;
          work[(y * w + xx) * 3 + c] = v;
          out[(y * w + xx) * 4 + c] = Math.round(v);
        }
      }
      x = x1;
    }
  if (o.smooth) {
    // Gauss–Seidel on the masked pixels, the unmasked neighbours fixed (the received picture).
    const idx: number[] = [];
    for (let i = 0; i < n; i++) if (mask[i]) idx.push(i);
    const val = (q: number, c: number) => (mask[q] ? work[q * 3 + c] : data[q * 4 + c]);
    for (let it = 0; it < 400; it++)
      for (const p of idx) {
        const x = p % w;
        const nb = [
          x > 0 ? p - 1 : -1,
          x < w - 1 ? p + 1 : -1,
          p - w >= 0 ? p - w : -1,
          p + w < n ? p + w : -1,
        ];
        for (let c = 0; c < 3; c++) {
          let s = 0,
            k = 0;
          for (const q of nb) {
            if (q < 0) continue;
            // With T2 an unmasked neighbour far from the band counts as the band's colour.
            const v =
              o.ringFilter && !mask[q] && Math.abs(L[q] - refL[p]) > G.below ? refC[p * 3 + c] : val(q, c);
            s += v;
            k++;
          }
          work[p * 3 + c] = s / k;
        }
      }
    for (const p of idx) for (let c = 0; c < 3; c++) out[p * 4 + c] = Math.round(work[p * 3 + c]);
  }
  if (o.grain) {
    const means = [0, 1, 2].map((c) => {
      const C = new Float32Array(n);
      for (let i = 0; i < n; i++) C[i] = data[i * 4 + c];
      return boxMean(C, w, h, 2);
    });
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (!mask[y * w + x]) continue;
        const x0 = x;
        let x1 = x;
        while (x1 + 1 < w && mask[y * w + x1 + 1]) x1++;
        for (let xx = x0; xx <= x1; xx++) {
          // Mirrored across the run's right end (6 px out), else its left end.
          let s = x1 + 6 + (x1 - xx);
          const ok = (v: number) =>
            v >= 0 && v < w && !mask[y * w + v] && Math.abs(L[y * w + v] - refL[y * w + x0]) <= G.below;
          if (!ok(s)) s = x0 - 6 - (xx - x0);
          if (!ok(s)) continue;
          for (let c = 0; c < 3; c++)
            out[(y * w + xx) * 4 + c] = Math.round(
              out[(y * w + xx) * 4 + c] + data[(y * w + s) * 4 + c] - means[c][y * w + s],
            );
        }
        x = x1;
      }
  }
  return out;
}
