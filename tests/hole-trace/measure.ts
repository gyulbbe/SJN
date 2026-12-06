/** Step 138 helpers (docs/hole-trace-20261206.md): colour and distance on RGBA pictures. */

/** sRGB (0–255) → CIE L*a*b* (D65). */
export function lab(r: number, g: number, b: number): [number, number, number] {
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const R = lin(r),
    G = lin(g),
    B = lin(b);
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047,
    Y = 0.2126 * R + 0.7152 * G + 0.0722 * B,
    Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
}

/** basin-hole.ts's luma (0.2126 R + 0.7152 G + 0.0722 B). */
export function luma(data: ArrayLike<number>, n: number) {
  const L = new Float32Array(n);
  for (let i = 0; i < n; i++)
    L[i] = 0.2126 * data[i * 4] + 0.7152 * data[i * 4 + 1] + 0.0722 * data[i * 4 + 2];
  return L;
}

/** 4-way steps from the seed pixels, up to `far` (−1 beyond). */
export function stepsFrom(seeds: readonly number[], w: number, h: number, far: number) {
  const n = w * h;
  const dist = new Int16Array(n).fill(-1);
  let front = [...seeds];
  for (const p of front) dist[p] = 0;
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
  return dist;
}
