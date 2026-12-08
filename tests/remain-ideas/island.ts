/**
 * Step 141 5절 6a-D1 (docs/remain-ideas-20261207.md 3-4), no AI call, a stand-in on the final picture:
 * in the result mask the joints step used (`<refined>-outline`, 255 = fixture, region × 40 otherwise),
 * a fixture piece of at most 4 px (8-connected) whose every neighbour is one wall region goes back to that
 * wall, and so does a one-pixel ring around it: those pixels take the median colour of the same wall 3–6
 * px from the piece in the final. (In the app this would run before the colour step, which then colours
 * them; here the wall's own colour stands for it.) Over the 105 saved finals (refined-d134) and today's
 * 8 new ones (remain-ideas/cf/app refined-d141): which change, by how much, and the valve dot.
 *   npx tsx tests/remain-ideas/island.ts [--narrow]
 * Output: test-results/remain-ideas/island.json, changed finals test-results/remain-ideas/island/
 *
 * Step 143 `--narrow` (D1n, written before the results in progress.md): only a 1-px piece, and only when
 * all eight pixels around it are at least 15 L* darker than that wall (the median 3–6 px out). Output
 * island-narrow.json and island-narrow/. Every piece also notes whether another fixture pixel is within
 * 2 px (a product edge) and whether a ring pixel is brighter than the wall + 8 (a grout line).
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { lab } from '../hole-trace/measure';
import { TREES } from '../limits-ideas/trees.mjs';

const narrow = process.argv.includes('--narrow');
const MAX = narrow ? 1 : 4;
const DARK = 15;
const TAG = narrow ? 'island-narrow' : 'island';
const sets: [string, string][] = [
  ...(TREES as string[]).map((t) => [t, 'refined-d134'] as [string, string]),
  [join(process.cwd(), 'test-results/remain-ideas/cf/app'), 'refined-d141'],
];
const regionsOf = (root: string, scene: string) =>
  JSON.parse(readFileSync(join(root, 'scenes', scene, 'regions.json'), 'utf8')).regions as { kind: string }[];
mkdirSync(`test-results/remain-ideas/${TAG}`, { recursive: true });
const rows = [];
let total = 0;
for (const [root, dir] of sets) {
  for (const file of readdirSync(join(root, dir)).filter((f) => f.endsWith('.png'))) {
    total++;
    const scene = file.replace(/-\d+\.png$/, '');
    const regions = existsSync(join(root, 'scenes', scene, 'regions.json')) ? regionsOf(root, scene) : [];
    const m = await sharp(join(root, `${dir}-outline`, file))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const pic = await sharp(join(root, dir, file))
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const w = m.info.width,
      h = m.info.height,
      mc = m.info.channels;
    if (pic.info.width !== w || pic.info.height !== h) throw new Error(`${file}: size`);
    const lbl = (i: number) => m.data[i * mc];
    const seen = new Uint8Array(w * h);
    const out = Buffer.from(pic.data);
    const pieces: Record<string, unknown>[] = [];
    for (let s = 0; s < w * h; s++) {
      if (seen[s] || lbl(s) !== 255) continue;
      const px: number[] = [];
      const stack = [s];
      seen[s] = 1;
      const around = new Set<number>();
      while (stack.length && px.length <= MAX) {
        const p = stack.pop()!;
        px.push(p);
        const x = p % w,
          y = (p / w) | 0;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx,
              ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const q = ny * w + nx;
            if (lbl(q) === 255) {
              if (!seen[q]) {
                seen[q] = 1;
                stack.push(q);
              }
            } else around.add(lbl(q));
          }
      }
      if (px.length > MAX || stack.length) {
        // a big piece: mark the rest seen without collecting
        while (stack.length) {
          const p = stack.pop()!;
          const x = p % w,
            y = (p / w) | 0;
          for (let dy = -1; dy <= 1; dy++)
            for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx,
                ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
              const q = ny * w + nx;
              if (lbl(q) === 255 && !seen[q]) {
                seen[q] = 1;
                stack.push(q);
              }
            }
        }
        continue;
      }
      if (around.size !== 1) continue;
      const wallLbl = [...around][0];
      const region = wallLbl / 40;
      if (regions[region - 1]?.kind !== 'wall') continue;
      // the piece + 1-px ring; the wall colour 3–6 px out
      const xs = px.map((p) => p % w),
        ys = px.map((p) => (p / w) | 0);
      const x0 = Math.min(...xs),
        x1 = Math.max(...xs),
        y0 = Math.min(...ys),
        y1 = Math.max(...ys);
      const ring: number[] = [];
      const ref: number[][] = [];
      for (let y = Math.max(0, y0 - 6); y <= Math.min(h - 1, y1 + 6); y++)
        for (let x = Math.max(0, x0 - 6); x <= Math.min(w - 1, x1 + 6); x++) {
          const d = Math.max(x0 - x, x - x1, y0 - y, y - y1, 0);
          const i = y * w + x;
          if (d <= 1) ring.push(i);
          else if (d >= 3 && lbl(i) === wallLbl) ref.push([0, 1, 2].map((c) => pic.data[i * 4 + c]));
        }
      if (ref.length < 8) continue;
      const med = [0, 1, 2].map((c) => ref.map((r) => r[c]).sort((a, b) => a - b)[ref.length >> 1]);
      const wallL = lab(med[0], med[1], med[2])[0];
      const Lat = (i: number) => lab(pic.data[i * 4], pic.data[i * 4 + 1], pic.data[i * 4 + 2])[0];
      const around8 = ring.filter((i) => !px.includes(i));
      const ringDark = Math.min(...around8.map((i) => wallL - Lat(i)));
      const grout = around8.some((i) => Lat(i) > wallL + 8);
      let edge = false;
      for (let y = Math.max(0, y0 - 2); y <= Math.min(h - 1, y1 + 2); y++)
        for (let x = Math.max(0, x0 - 2); x <= Math.min(w - 1, x1 + 2); x++)
          if (lbl(y * w + x) === 255 && !px.includes(y * w + x)) edge = true;
      if (narrow && ringDark < DARK) continue;
      let before = 0;
      for (const i of ring) {
        before = Math.max(
          before,
          Math.abs(
            lab(pic.data[i * 4], pic.data[i * 4 + 1], pic.data[i * 4 + 2])[0] -
              lab(med[0], med[1], med[2])[0],
          ),
        );
        for (let c = 0; c < 3; c++) out[i * 4 + c] = med[c];
      }
      pieces.push({
        at: [x0, y0],
        px: px.length,
        region,
        maxDeltaL: +before.toFixed(1),
        ringDark: +ringDark.toFixed(1),
        edge,
        grout,
      });
    }
    const changed = pieces.length > 0;
    const name = `${root.split('test-results')[1].replace(/\\/g, '/')}/${file}`;
    if (changed) {
      await sharp(out, { raw: { width: w, height: h, channels: 4 } })
        .png()
        .toFile(join(`test-results/remain-ideas/${TAG}`, name.replace(/^\//, '').replace(/\//g, '_')));
      rows.push({ name, pieces });
      console.log(name, JSON.stringify(pieces));
    }
  }
}
console.log(`${total}장 중 바뀐 것 ${rows.length}`);
writeFileSync(`test-results/remain-ideas/${TAG}.json`, JSON.stringify({ total, rows }, null, 1));
