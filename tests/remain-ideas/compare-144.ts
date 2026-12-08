/**
 * Step 144 (docs/remain-ideas-20261207.md 8절), no AI call: the 113 answers refined by the app path with
 * the D1n switch off (refined-s144off) and on (refined-s144on, tests/remain-ideas/refine-144.mjs).
 *   - off against refined-d134 (and remain-ideas/cf/app refined-d141): bytes, or pixels when not
 *   - on against off: bytes; a changed answer: changed pixels, their 8-connected groups (box, size), the
 *     L* of the valve dot place, and whether a changed group reaches a fixture pixel of the off outline
 *     within 2 px (a product edge) or a pixel lighter than the wall + 8 there (a grout line)
 *   - the places of step 143: three shower hoses, the white showers' dots by the mixer
 *   npx tsx tests/remain-ideas/compare-144.ts
 * Output: test-results/remain-ideas/compare-144.json
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { rgbToLab } from '../../src/lib/ai-export/color';
import { TREES } from '../limits-ideas/trees.mjs';

const roots = [...(TREES as string[]), join(process.cwd(), 'test-results/remain-ideas/cf/app')];
const rgba = async (f: string) => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const name = (root: string, file: string) => `${root.split('test-results')[1].replace(/\\/g, '/')}/${file}`;
const L = (d: Buffer, i: number) => rgbToLab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])[0];
const result: Record<string, unknown> = {};
let total = 0,
  offSame = 0,
  onSame = 0;
const offDiff: { id: string; px: number }[] = [];
const changed: Record<string, unknown>[] = [];
for (const root of roots) {
  const ref = existsSync(join(root, 'refined-d134')) ? 'refined-d134' : 'refined-d141';
  for (const file of readdirSync(join(root, 'refined-s144off')).filter((f) => f.endsWith('.png'))) {
    total++;
    const id = name(root, file);
    const off = join(root, 'refined-s144off', file),
      on = join(root, 'refined-s144on', file),
      before = join(root, ref, file);
    if (readFileSync(off).equals(readFileSync(before))) offSame++;
    else {
      const [a, b] = [await rgba(off), await rgba(before)];
      let px = 0;
      for (let i = 0; i < a.info.width * a.info.height; i++)
        if ([0, 1, 2].some((c) => a.data[i * 4 + c] !== b.data[i * 4 + c])) px++;
      offDiff.push({ id, px });
    }
    if (readFileSync(on).equals(readFileSync(off))) {
      onSame++;
      continue;
    }
    const [a, b] = [await rgba(on), await rgba(off)];
    const w = a.info.width,
      h = a.info.height;
    const diff = new Uint8Array(w * h);
    let px = 0;
    for (let i = 0; i < w * h; i++)
      if ([0, 1, 2].some((c) => a.data[i * 4 + c] !== b.data[i * 4 + c])) {
        diff[i] = 1;
        px++;
      }
    const ol = await sharp(join(root, 'refined-s144off-outline', file))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const olOn = await sharp(join(root, 'refined-s144on-outline', file))
      .raw()
      .toBuffer({ resolveWithObject: true });
    const turned: number[][] = [];
    for (let i = 0; i < w * h; i++)
      if (ol.data[i * ol.info.channels] === 255 && olOn.data[i * olOn.info.channels] !== 255)
        turned.push([i % w, (i / w) | 0]);
    const seen = new Uint8Array(w * h);
    const groups = [];
    for (let s = 0; s < w * h; s++) {
      if (!diff[s] || seen[s]) continue;
      const stack = [s];
      seen[s] = 1;
      let n = 0,
        x0 = w,
        y0 = h,
        x1 = 0,
        y1 = 0,
        maxDL = 0;
      while (stack.length) {
        const p = stack.pop()!;
        n++;
        const x = p % w,
          y = (p / w) | 0;
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
        maxDL = Math.max(maxDL, Math.abs(L(a.data, p) - L(b.data, p)));
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx,
              ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const q = ny * w + nx;
            if (diff[q] && !seen[q]) {
              seen[q] = 1;
              stack.push(q);
            }
          }
      }
      groups.push({ box: [x0, y0, x1, y1], px: n, maxDL: +maxDL.toFixed(1) });
    }
    changed.push({ id, px, turned, groups });
    console.log(id, `바뀐 픽셀 ${px}`, '벽으로 돌린 점', JSON.stringify(turned), JSON.stringify(groups));
  }
}
// The valve dot place (775, 496): L* of the dot and its ring, before (refined-d134) and on.
const valve = join(process.cwd(), 'test-results/big-fixture-20261124/app');
const ringL = async (f: string) => {
  const p = await rgba(f);
  const at = (x: number, y: number) => +L(p.data, y * p.info.width + x).toFixed(1);
  const ring = [];
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++) if (dx || dy) ring.push(at(775 + dx, 496 + dy));
  return {
    dot: at(775, 496),
    ring: [Math.min(...ring), Math.max(...ring)],
    wall: [at(781, 496), at(775, 502)],
  };
};
result.valve = {
  before: await ringL(join(valve, 'refined-d134/bath-white-90-424242.png')),
  on: await ringL(join(valve, 'refined-s144on/bath-white-90-424242.png')),
};
// Step 143's places.
const places: [string, string][] = [
  ['photo-colour-20261126/cur', 'shower-beige-0-424242.png'],
  ['photo-colour-20261126/cur', 'shower-beige-0-777001.png'],
  ['photo-colour-20261126/w1', 'shower-beige-0-777001.png'],
  ['photo-colour-20261126/cur', 'shower-white-0-424242.png'],
  ['photo-colour-20261126/w1', 'shower-white-0-424242.png'],
];
result.places = places.map(([t, f]) => {
  const root = join(process.cwd(), 'test-results', t);
  return {
    id: `${t}/${f}`,
    onSameAsOff: readFileSync(join(root, 'refined-s144on', f)).equals(
      readFileSync(join(root, 'refined-s144off', f)),
    ),
  };
});
Object.assign(result, { total, offSame, offDiff, onSame, changed });
console.log(
  JSON.stringify({ total, offSame, offDiff, onSame, valve: result.valve, places: result.places }, null, 1),
);
writeFileSync('test-results/remain-ideas/compare-144.json', JSON.stringify(result, null, 1));
