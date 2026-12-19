/**
 * Step 171 (docs/hose-3d-20261208.md 30.0): the wall dot — a dot on the wall beside a photo shower, outside the
 * pasted pixels the spot definition of 25.0 counts. Written before the candidates' results.
 *   wall pixel  a pixel of the box that is not pasted (P), not the render's shower shown strongly (`strong`: the
 *               render photo or hose, render L* more than `drawn` off the design's) and not within 1 px of a
 *               design line (`line`)
 *   wall dot    an 8-connected piece of 1–6 wall pixels each more than 15 L* darker (1) or brighter (2) than
 *               the median of the other wall pixels within 2 px (at least 4)
 *   back        a changed pixel set back to the picture before the hose step: no blotch when within 6 of the
 *               median of the wall pixels within 2 px, else a blotch
 */
export const WALL_DOT_L = 15;
export const WALL_DOT_MAX = 6;
export const WALL_REACH = 2;
export const WALL_MIN = 4;
export const BACK_L = 6;

const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);

export function groups(set: ArrayLike<number>, bw: number, bh: number) {
  const seen = new Uint8Array(bw * bh);
  const out: number[][] = [];
  for (let s = 0; s < bw * bh; s++) {
    if (!set[s] || seen[s]) continue;
    const g = [s];
    seen[s] = 1;
    for (let n = 0; n < g.length; n++) {
      const k = g[n],
        x = k % bw,
        y = (k / bw) | 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const tx = x + dx,
            ty = y + dy;
          if (tx < 0 || ty < 0 || tx >= bw || ty >= bh) continue;
          const q = ty * bw + tx;
          if (set[q] && !seen[q]) {
            seen[q] = 1;
            g.push(q);
          }
        }
    }
    out.push(g);
  }
  return out;
}

export function wallRule(bw: number, bh: number) {
  /** The wall pixels: not P, not `strong`, not within 1 px of `line`. */
  const wallOf = (P: ArrayLike<number>, strong: ArrayLike<number>, line: ArrayLike<number>) => {
    const wall = new Uint8Array(bw * bh);
    for (let k = 0; k < wall.length; k++) {
      if (P[k] || strong[k]) continue;
      const x = k % bw,
        y = (k / bw) | 0;
      let nearLine = false;
      for (let ty = Math.max(0, y - 1); ty <= Math.min(bh - 1, y + 1) && !nearLine; ty++)
        for (let tx = Math.max(0, x - 1); tx <= Math.min(bw - 1, x + 1); tx++)
          if (line[ty * bw + tx]) nearLine = true;
      if (!nearLine) wall[k] = 1;
    }
    return wall;
  };
  /** L* of the wall pixels within 2 px of k (k and `skip` left out). */
  const around = (L: ArrayLike<number>, wall: ArrayLike<number>, k: number, skip?: ArrayLike<number>) => {
    const x = k % bw,
      y = (k / bw) | 0;
    const v: number[] = [];
    for (let ty = Math.max(0, y - WALL_REACH); ty <= Math.min(bh - 1, y + WALL_REACH); ty++)
      for (let tx = Math.max(0, x - WALL_REACH); tx <= Math.min(bw - 1, x + WALL_REACH); tx++) {
        const q = ty * bw + tx;
        if (q !== k && wall[q] && !skip?.[q] && !Number.isNaN(L[q])) v.push(L[q]);
      }
    return v;
  };
  const wallMedian = (L: ArrayLike<number>, wall: ArrayLike<number>, k: number, skip?: ArrayLike<number>) => {
    const v = around(L, wall, k, skip);
    return v.length >= WALL_MIN ? median(v) : NaN;
  };
  /** The wall dots (1 dark, 2 bright) and, for every wall pixel, whether it is that far off (`all`). */
  const dotsOf = (L: ArrayLike<number>, wall: ArrayLike<number>) => {
    const all = new Uint8Array(bw * bh);
    for (let k = 0; k < all.length; k++) {
      if (!wall[k]) continue;
      const m = wallMedian(L, wall, k);
      if (Number.isNaN(m)) continue;
      if (L[k] < m - WALL_DOT_L) all[k] = 1;
      else if (L[k] > m + WALL_DOT_L) all[k] = 2;
    }
    const dot = new Uint8Array(bw * bh);
    for (const kind of [1, 2])
      for (const g of groups(
        all.map((v) => (v === kind ? 1 : 0)),
        bw,
        bh,
      ))
        if (g.length <= WALL_DOT_MAX) for (const k of g) dot[k] = kind;
    return { all, dot };
  };
  /** A pixel set back to the picture before the hose step that is a blotch (more than 6 off the wall). */
  const backBlotch = (L: ArrayLike<number>, wall: ArrayLike<number>, k: number) => {
    const m = wallMedian(L, wall, k);
    return !Number.isNaN(m) && Math.abs(L[k] - m) > BACK_L;
  };
  return { wallOf, around, wallMedian, dotsOf, backBlotch };
}
