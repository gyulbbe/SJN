// Step 168 (docs/hose-3d-20261208.md 27.0): the spot rule on pasted pixels and the fixed blotch definition (38),
// shared by tap-162.ts and its unit test.
//   - a spot: a pasted pixel more than `SPOT_L` darker (1) or brighter (2) than the median L* of the other pasted
//     pixels within 2 px (at least 4), in 8-connected pieces of 1–4 px;
//   - a fixed render defect: a changed pixel the render had off its pasted neighbours by more than `SPOT_L`, and
//     the candidate brought within `FIXED_L` of its neighbours' median (it is not a new blotch).
export const SPOT_L = 15;
export const FIXED_L = 6;

const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);

/** 8-connected groups of the set pixels. */
export const groups = (set: Uint8Array, bw: number, bh: number) => {
  const seen = new Uint8Array(bw * bh);
  const out: number[][] = [];
  for (let s0 = 0; s0 < set.length; s0++) {
    if (!set[s0] || seen[s0]) continue;
    const g = [s0];
    seen[s0] = 1;
    for (let n = 0; n < g.length; n++) {
      const x = g[n] % bw,
        y = (g[n] / bw) | 0;
      for (let ty = Math.max(0, y - 1); ty <= Math.min(bh - 1, y + 1); ty++)
        for (let tx = Math.max(0, x - 1); tx <= Math.min(bw - 1, x + 1); tx++) {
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
};

export const spotRule = (bw: number, bh: number) => {
  /** L* of the other pasted pixels within 2 px (not in `skip`). */
  const around = (L: Float32Array, P: Uint8Array, k: number, skip?: Uint8Array) => {
    const x = k % bw,
      y = (k / bw) | 0;
    const v: number[] = [];
    for (let ty = Math.max(0, y - 2); ty <= Math.min(bh - 1, y + 2); ty++)
      for (let tx = Math.max(0, x - 2); tx <= Math.min(bw - 1, x + 2); tx++) {
        const q = ty * bw + tx;
        if (q !== k && P[q] && !(skip && skip[q]) && !Number.isNaN(L[q])) v.push(L[q]);
      }
    return v;
  };
  /** `all` every pixel off its neighbours (1 dark, 2 bright), `spot` those in 1–4 px pieces. */
  const spotsOf = (L: Float32Array, P: Uint8Array) => {
    const all = new Uint8Array(bw * bh);
    for (let k = 0; k < P.length; k++) {
      if (!P[k] || Number.isNaN(L[k])) continue;
      const v = around(L, P, k);
      if (v.length < 4) continue;
      const m2 = median(v);
      if (L[k] < m2 - SPOT_L) all[k] = 1;
      else if (L[k] > m2 + SPOT_L) all[k] = 2;
    }
    const spot = new Uint8Array(bw * bh);
    for (const kind of [1, 2])
      for (const p of groups(
        all.map((v2) => (v2 === kind ? 1 : 0)),
        bw,
        bh,
      ))
        if (p.length <= 4) for (const k of p) spot[k] = kind;
    return { all, spot };
  };
  /** A changed pixel that is a fixed render defect, not a blotch (38). */
  const fixedDefect = (Lrend: Float32Array, Lcand: Float32Array, P: Uint8Array, k: number) => {
    if (!P[k] || Number.isNaN(Lrend[k])) return false;
    const vr = around(Lrend, P, k);
    if (vr.length < 4 || Math.abs(Lrend[k] - median(vr)) <= SPOT_L) return false;
    const vc = around(Lcand, P, k);
    return vc.length >= 4 && Math.abs(Lcand[k] - median(vc)) <= FIXED_L;
  };
  /**
   * A changed pixel that fixes a spot of the app's picture (38b, step 170): a spot (dark or bright, 25.0) of
   * `appSpot` brought within 6 of the median of the candidate's pasted pixels within 2 px (at least 4).
   */
  const fixedApp = (appSpot: Uint8Array, Lcand: Float32Array, P: Uint8Array, k: number) => {
    if (!P[k] || !appSpot[k]) return false;
    const vc = around(Lcand, P, k);
    return vc.length >= 4 && Math.abs(Lcand[k] - median(vc)) <= FIXED_L;
  };
  /** Spot px of `cand` (1 dark, 2 bright) that neither the render nor the app has there (a new spot). */
  const newSpots = (Lrend: Float32Array, Lapp: Float32Array, Lcand: Float32Array, P: Uint8Array) => {
    const r = spotsOf(Lrend, P).spot,
      a = spotsOf(Lapp, P).spot,
      c = spotsOf(Lcand, P).spot;
    return c.map((v, k) => (v && r[k] !== v && a[k] !== v ? v : 0));
  };
  return { around, spotsOf, fixedDefect, fixedApp, newSpots };
};
