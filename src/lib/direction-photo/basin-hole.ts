/**
 * Open issue 7-a (docs/limits-ideas-20261206.md 10–12절; the user's decision 12-06: find and fill
 * quietly): a basin's side photo drawn from a guide shape (N1, no photo sent) sometimes has a round hole
 * in the bowl's far inner wall that the product does not have (an overflow hole). H1 finds it from the
 * picture alone, and the hole is filled with the ceramic around it, row by row. No AI call; the user sees
 * only the filled picture.
 *
 * H1 (step 133, `tests/limits-ideas/hole-detect.ts` with radius 40 / drop 30): a dark blob (luma ≤ its
 * (2·radius+1)² box mean − drop), of 0.04–2 % of the picture, filling half its box at least, not long
 * (box sides ≤ 6 : 1), ringed by brighter ceramic (85 % of the 3-px ring brighter than its mean + 30),
 * in the upper 60 % of the object's box. On step 134's new answers: 7/8 holes, 0/13 false.
 * Step 139 (docs/hole-trace-20261206.md 3·9절, M1): the box mean looks 80 px around (was 40), so a big
 * crescent-shaped hole whose dark part fills less than half its box at 40 is still found (B14). On step
 * 138's new app-path answers: 5/5 clear holes, 0/29 false (40 found 4/5).
 */

import type { ProductDirection } from '../product-direction';

/**
 * Which answers are filled: a basin's left or right side drawn from a guide shape (N1, no photo sent).
 * Not the back, not the front, not other products, not the photo-sending paths (G2).
 */
export const fillsBasinHoles = (
  kind: string | undefined,
  guideShape: boolean,
  direction: ProductDirection,
): boolean => kind === 'basin' && guideShape && (direction === '왼쪽' || direction === '오른쪽');

/** H1's thresholds (step 133's THRESHOLDS with drop 30; radius 80 since step 139, M1). */
export const BASIN_HOLE = {
  drop: 30,
  minArea: 0.0004,
  maxArea: 0.02,
  fill: 0.5,
  aspect: 6,
  ring: 0.85,
  upper: 0.6,
  radius: 80,
} as const;

/**
 * The fill's reach (docs/limits-ideas-20261206.md 12-1절, written before the results): from the blob, up
 * to `reach` 4-way steps into pixels more than `below` darker than the median of the band `band` steps
 * away, then `pad` px more; each row's run is joined between the rings 4–8 px left and right of it.
 *
 * Step 140 (the user's decision 12-07, "초승달까지 메우기", docs/hole-trace-20261206.md 9·11절): a hole's
 * bright lip (3–14 brighter than the band) was left as a pale crescent. Now also
 *   - `brightNear` / `brightAbove`: pixels within 8 steps of the blob and more than 3 brighter than the
 *     band are filled too, even when not joined to it (step 138 X; blind 11 better / 5 same / 0 worse);
 *   - but not a bowl's bright rim: a bright piece (more than `brightAbove` brighter, 8-way joined) that
 *     reaches past the blob's box by more than `rimLength` × the box's size (step 139 G2; B12 rep's rim
 *     notch 735 px with X, 490 with this, 458 before — the user chose this over the old fill);
 *   - each row's end samples only where they are within `below` of the band, else the band's colour
 *     (step 138 T2), so a bright rim or dark edge at a row's end does not streak into the fill.
 */
export const BASIN_HOLE_GROW = {
  band: [8, 12],
  below: 6,
  reach: 10,
  pad: 2,
  brightNear: 8,
  brightAbove: 3,
  rimLength: 2,
} as const;

export type BasinHole = {
  /** The blob's pixels (index y · width + x). */
  pixels: number[];
  area: number;
  box: [number, number, number, number];
};

const lumaOf = (data: ArrayLike<number>, n: number) => {
  const L = new Float32Array(n);
  for (let i = 0; i < n; i++)
    L[i] = 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2];
  return L;
};

/** The mean of the (2r+1)² box around each pixel, clipped at the edges (an integral image). */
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

/** H1 on an RGBA picture (the side photo, product on white). */
export function findBasinHoles(data: ArrayLike<number>, w: number, h: number): BasinHole[] {
  const T = BASIN_HOLE;
  const n = w * h;
  const L = lumaOf(data, n);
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
  for (let i = 0; i < n; i++) if (L[i] <= local[i] - T.drop) dark[i] = 1;
  const seen = new Int32Array(n).fill(-1);
  const holes: BasinHole[] = [];
  let id = 0;
  const stack: number[] = [];
  for (let s = 0; s < n; s++) {
    if (!dark[s] || seen[s] >= 0) continue;
    const blob = id++;
    const px: number[] = [];
    stack.push(s);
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
 * A bowl's bright rim beside a hole (step 139 G2): the bright pieces (luma > `above`, 8-way joined) that
 * start within `brightNear` steps of the blob and reach past its box by more than `rimLength` × its size.
 */
function longBrightRuns(
  L: Float32Array,
  w: number,
  h: number,
  dist: Int16Array,
  box: readonly number[],
  above: number,
) {
  const G = BASIN_HOLE_GROW;
  const n = w * h;
  const [bx0, by0, bx1, by1] = box;
  const size = Math.max(bx1 - bx0 + 1, by1 - by0 + 1);
  const seen = new Uint8Array(n);
  const rim = new Uint8Array(n);
  for (let s = 0; s < n; s++) {
    if (seen[s] || dist[s] < 0 || dist[s] > G.brightNear || !(L[s] > above)) continue;
    const piece: number[] = [];
    const stack = [s];
    seen[s] = 1;
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0;
    while (stack.length) {
      const p = stack.pop()!;
      piece.push(p);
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
    if (Math.max(bx0 - x0, x1 - bx1, by0 - y0, y1 - by1) > G.rimLength * size)
      for (const p of piece) rim[p] = 1;
  }
  return rim;
}

/**
 * The holes filled (BASIN_HOLE_GROW): a new RGBA array, or undefined when there is no hole (the picture
 * is then kept byte for byte).
 */
export function fillBasinHoles(
  data: ArrayLike<number>,
  w: number,
  h: number,
  holes: readonly BasinHole[] = findBasinHoles(data, w, h),
): Uint8ClampedArray<ArrayBuffer> | undefined {
  if (!holes.length) return undefined;
  const n = w * h;
  const L = lumaOf(data, n);
  const G = BASIN_HOLE_GROW;
  const mask = new Uint8Array(n);
  // For each filled pixel, its hole's band luma and colour (the last hole's where two overlap).
  const bandL = new Float32Array(n);
  const bandC = new Float32Array(n * 3);
  for (const hole of holes) {
    // Steps from the blob, out to the band's far edge.
    const dist = new Int16Array(n).fill(-1);
    let front = [...hole.pixels];
    for (const p of front) dist[p] = 0;
    const far = Math.max(G.band[1], G.reach);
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
    // The band's colour: the mean of its pixels within 3 of its median luma.
    const colour = [0, 0, 0];
    let cn = 0;
    for (let i = 0; i < n; i++)
      if (dist[i] >= G.band[0] && dist[i] <= G.band[1] && Math.abs(L[i] - ref) <= 3) {
        for (let c = 0; c < 3; c++) colour[c] += data[i * 4 + c];
        cn++;
      }
    for (let c = 0; c < 3; c++) colour[c] = cn ? colour[c] / cn : ref;
    // Grow through darker pixels only, at most `reach` steps.
    const grown = new Uint8Array(n);
    front = [...hole.pixels];
    for (const p of front) grown[p] = 1;
    for (let step = 1; step <= G.reach && front.length; step++) {
      const next: number[] = [];
      for (const p of front) {
        const x = p % w;
        for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w]) {
          if (q < 0 || q >= n || grown[q] || L[q] >= ref - G.below) continue;
          grown[q] = 1;
          next.push(q);
        }
      }
      front = next;
    }
    // The bright lip near the blob, but not a long bright rim.
    const rim = longBrightRuns(L, w, h, dist, hole.box, ref + G.brightAbove);
    for (let i = 0; i < n; i++)
      if (dist[i] >= 0 && dist[i] <= G.brightNear && L[i] > ref + G.brightAbove && !rim[i]) grown[i] = 1;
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
              bandL[q] = ref;
              for (let c = 0; c < 3; c++) bandC[q * 3 + c] = colour[c];
            }
          }
      }
  }
  const out = new Uint8ClampedArray(new ArrayBuffer(n * 4));
  out.set(data as ArrayLike<number>);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      if (!mask[y * w + x]) continue;
      const x0 = x;
      let x1 = x;
      while (x1 + 1 < w && mask[y * w + x1 + 1]) x1++;
      const ref = bandL[y * w + x0];
      const ring = (xs: number[]) =>
        xs.filter((v) => v >= 0 && v < w && !mask[y * w + v] && Math.abs(L[y * w + v] - ref) <= G.below);
      const left = ring([x0 - 8, x0 - 6, x0 - 4]),
        right = ring([x1 + 4, x1 + 6, x1 + 8]);
      const mean = (xs: number[], c: number) =>
        xs.reduce((s, v) => s + data[(y * w + v) * 4 + c], 0) / xs.length;
      for (let xx = x0; xx <= x1; xx++) {
        const t = (xx - x0 + 1) / (x1 - x0 + 2);
        for (let c = 0; c < 3; c++) {
          const a = left.length ? mean(left, c) : right.length ? mean(right, c) : bandC[(y * w + x0) * 3 + c];
          const b = right.length ? mean(right, c) : a;
          out[(y * w + xx) * 4 + c] = Math.round((1 - t) * a + t * b);
        }
      }
      x = x1;
    }
  return out;
}
