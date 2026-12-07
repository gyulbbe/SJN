/**
 * Step 139 (docs/hole-trace-20261206.md 8-1절), no AI call: why X widens the groove on B12 rep's bright
 * rim. For each saved side answer H1 fills, the pixels X adds over the app's fill (now) that X's bright
 * pick-up brought in: how much brighter than the band they are (luma) and how many steps from the blob,
 * and whether they belong to a long bright run (a bright piece, luma > band + 3, 8-connected, reaching
 * more than 2 × the blob's box size beyond the blob's box).
 *   npx tsx tests/hole-trace/rim.ts
 */
import { join } from 'node:path';
import sharp from 'sharp';
import { BASIN_HOLE_GROW, fillBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { allAnswers, RUNS } from './answers';
import { luma, stepsFrom } from './measure';
import { detect, fillVariant } from './variants';

const X = { brightNear: 8, brightBelow: 3, ringFilter: true } as const;
const q = (xs: number[], f: number) =>
  xs.length ? [...xs].sort((a, b) => a - b)[Math.floor(f * (xs.length - 1))] : NaN;
for (const a of allAnswers()) {
  if (!/\/(left|right)-\d+$/.test(a)) continue;
  const { data, info } = await sharp(join(RUNS, `${a}.png`))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width,
    h = info.height,
    n = w * h;
  const holes = detect(data, w, h, { radius: 40 }); // H1 as on main f8288ef
  if (!holes.length) continue;
  const now = fillBasinHoles(data, w, h, holes)!;
  const x = fillVariant(data, w, h, holes, X)!;
  const L = luma(data, n);
  for (const hole of holes) {
    const dist = stepsFrom(hole.pixels, w, h, 20);
    const band: number[] = [];
    for (let i = 0; i < n; i++)
      if (dist[i] >= BASIN_HOLE_GROW.band[0] && dist[i] <= BASIN_HOLE_GROW.band[1]) band.push(L[i]);
    const ref = q(band, 0.5);
    // Bright pieces (luma > ref + 3) near this blob, and how far each reaches past the blob's box.
    const [bx0, by0, bx1, by1] = hole.box;
    const size = Math.max(bx1 - bx0 + 1, by1 - by0 + 1);
    const seen = new Int32Array(n).fill(-1);
    const long = new Uint8Array(n);
    let id = 0;
    for (let s = 0; s < n; s++) {
      if (seen[s] >= 0 || dist[s] < 0 || dist[s] > 8 || !(L[s] > ref + 3)) continue;
      const px: number[] = [];
      const stack = [s];
      seen[s] = id;
      let x0 = w,
        y0 = h,
        x1 = 0,
        y1 = 0;
      while (stack.length) {
        const p = stack.pop()!;
        px.push(p);
        const px_ = p % w,
          py = (p / w) | 0;
        x0 = Math.min(x0, px_);
        x1 = Math.max(x1, px_);
        y0 = Math.min(y0, py);
        y1 = Math.max(y1, py);
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = px_ + dx,
              ny = py + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const r = ny * w + nx;
            if (seen[r] < 0 && L[r] > ref + 3) {
              seen[r] = id;
              stack.push(r);
            }
          }
      }
      const reach = Math.max(bx0 - x0, x1 - bx1, by0 - y0, y1 - by1);
      if (reach > 2 * size) for (const p of px) long[p] = 1;
      id++;
    }
    const added: { d: number; s: number; long: boolean }[] = [];
    for (let i = 0; i < n; i++) {
      if (dist[i] < 0 || dist[i] > 12) continue;
      const changedX = [0, 1, 2].some((c) => x[i * 4 + c] !== data[i * 4 + c]);
      const changedNow = [0, 1, 2].some((c) => now[i * 4 + c] !== data[i * 4 + c]);
      if (changedX && !changedNow && L[i] > ref + 3)
        added.push({ d: L[i] - ref, s: dist[i], long: !!long[i] });
    }
    const inLong = added.filter((p) => p.long);
    const local = added.filter((p) => !p.long);
    const show = (ps: typeof added) =>
      ps.length
        ? `${ps.length}px 밝기 +${q(
            ps.map((p) => p.d),
            0.1,
          ).toFixed(0)}/+${q(
            ps.map((p) => p.d),
            0.5,
          ).toFixed(0)}/+${q(
            ps.map((p) => p.d),
            0.9,
          ).toFixed(0)} 걸음 ${q(
            ps.map((p) => p.s),
            0.1,
          )}/${q(
            ps.map((p) => p.s),
            0.5,
          )}/${q(
            ps.map((p) => p.s),
            0.9,
          )}`
        : '0';
    console.log(
      `${a.padEnd(28)} hole ${hole.box.join(',')} ref ${ref.toFixed(0)} | 긴 밝은 띠 ${show(inLong)} | 입술 ${show(local)}`,
    );
  }
}
