/**
 * Step 146 (docs/hose-3d-20261208.md 1절), no AI call: the standard shower's hose in each scene's AI
 * input capture (tests/side-tile-ai/capture.ts with HOSE_PARTS=1) as pixels:
 *   - hose: where hose-noshadow.png and hose-hidden.png differ (ΔL* > 3): its pixels, length and width
 *     (area over half the outline), also at the AI input's scale (layout.scale), and its L* against the
 *     wall behind it (hose-hidden.png at the same pixels)
 *   - shadow: where capture.png and hose-noshadow.png differ (ΔL* > 1.5) outside the hose: pixels, mean
 *     darkening, and the median distance of a shadow pixel to the nearest hose pixel (how far the shadow
 *     sits from the hose: the gap a hose off the wall shows)
 *   - the 3D view (editor-3d vs editor-3d-hidden): hose and shadow pixels together
 * Writes hose-mask.png (255 hose, 128 shadow) into each scene folder.
 *   npx tsx tests/hose-3d/parts.ts
 *   HOSE_TREE=<tree> (step 150: the new local tree, test-results/hose-3d-20261209/app): parts.json beside it
 * Output: test-results/hose-3d-20261208/parts.json
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { rgbToLab } from '../../src/lib/ai-export/color';

const TREE = process.env.HOSE_TREE ?? 'test-results/hose-3d-20261208/app';
const ROOT = `${TREE}/scenes`;
const rgba = async (f: string) => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const lab = (d: Buffer, i: number) => rgbToLab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])[0];
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
/** Chebyshev-free: 8-neighbour BFS distance from the set pixels (in px steps). */
const distanceFrom = (set: Uint8Array, w: number, h: number) => {
  const dist = new Int32Array(w * h).fill(-1);
  const queue: number[] = [];
  for (let i = 0; i < w * h; i++) if (set[i]) ((dist[i] = 0), queue.push(i));
  for (let q = 0; q < queue.length; q++) {
    const p = queue[q],
      x = p % w,
      y = (p / w) | 0;
    for (let dy = -1; dy <= 1; dy++)
      for (let dx = -1; dx <= 1; dx++) {
        const nx = x + dx,
          ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (dist[j] < 0) ((dist[j] = dist[p] + 1), queue.push(j));
      }
  }
  return dist;
};
const out: Record<string, unknown> = {};
for (const scene of readdirSync(ROOT).sort()) {
  const dir = join(ROOT, scene);
  if (!existsSync(join(dir, 'hose-hidden.png'))) {
    out[scene] = { hose: 'photo product (no hose mesh)' };
    continue;
  }
  const [cap, noShadow, hidden] = await Promise.all(
    ['capture.png', 'hose-noshadow.png', 'hose-hidden.png'].map((f) => rgba(join(dir, f))),
  );
  const { width: w, height: h } = cap.info;
  const hose = new Uint8Array(w * h),
    shadow = new Uint8Array(w * h);
  let hoseN = 0,
    outline = 0,
    shadowN = 0,
    darkSum = 0;
  const hoseL: number[] = [],
    wallL: number[] = [];
  for (let i = 0; i < w * h; i++)
    if (Math.abs(lab(noShadow.data, i) - lab(hidden.data, i)) > 3) {
      hose[i] = 1;
      hoseN++;
      hoseL.push(lab(noShadow.data, i));
      wallL.push(lab(hidden.data, i));
    }
  for (let i = 0; i < w * h; i++) {
    if (!hose[i]) {
      const d = lab(noShadow.data, i) - lab(cap.data, i);
      if (d > 1.5) {
        shadow[i] = 1;
        shadowN++;
        darkSum += d;
      }
      continue;
    }
    const x = i % w,
      y = (i / w) | 0;
    if (
      x === 0 ||
      y === 0 ||
      x === w - 1 ||
      y === h - 1 ||
      !hose[i - 1] ||
      !hose[i + 1] ||
      !hose[i - w] ||
      !hose[i + w]
    )
      outline++;
  }
  const toHose = distanceFrom(hose, w, h);
  const gaps: number[] = [];
  for (let i = 0; i < w * h; i++) if (shadow[i]) gaps.push(toHose[i]);
  const { scale } = (
    JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as { layout: { scale: number } }
  ).layout;
  const length = outline / 2;
  const mask = Buffer.alloc(w * h);
  for (let i = 0; i < w * h; i++) mask[i] = hose[i] ? 255 : shadow[i] ? 128 : 0;
  await sharp(mask, { raw: { width: w, height: h, channels: 1 } })
    .png()
    .toFile(join(dir, 'hose-mask.png'));
  // The 3D view: hose and shadow together.
  const [ed, edHidden] = await Promise.all(
    ['editor-3d.png', 'editor-3d-hidden.png'].map((f) => rgba(join(dir, f))),
  );
  let viewN = 0;
  for (let i = 0; i < ed.info.width * ed.info.height; i++)
    if (Math.abs(lab(ed.data, i) - lab(edHidden.data, i)) > 1.5) viewN++;
  out[scene] = {
    hosePx: hoseN,
    lengthPx: Math.round(length),
    widthPx: +(hoseN / Math.max(1, length)).toFixed(2),
    widthInputPx: +((hoseN / Math.max(1, length)) * scale).toFixed(2),
    hoseL: +median(hoseL).toFixed(1),
    wallBehindL: +median(wallL).toFixed(1),
    shadowPx: shadowN,
    shadowPerHose: +(shadowN / Math.max(1, hoseN)).toFixed(2),
    shadowDarkL: +(darkSum / Math.max(1, shadowN)).toFixed(1),
    shadowGapPx: {
      median: median(gaps),
      p90: gaps.length ? [...gaps].sort((a, b) => a - b)[Math.floor(gaps.length * 0.9)] : NaN,
    },
    view3dPx: viewN,
  };
  console.log(scene, JSON.stringify(out[scene]));
}
writeFileSync(`${TREE}/../parts.json`, JSON.stringify(out, null, 1));
