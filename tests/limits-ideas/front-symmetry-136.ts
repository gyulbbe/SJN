// Step 136 (docs/limits-ideas-20261206.md 12절, 13-b), no AI call: the app's mirrorSymmetry
// (src/lib/front-symmetry.ts) on the 26 local catalogue front photos of step 133
// (test-results/layout-width/oblique.json, read as the app reads them: longest side ≤ 1024), with the
// eye labels written before step 133 ran (angled = 1–3, 15–23). Hint = symmetry < OBLIQUE_FRONT.
//   npx tsx tests/limits-ideas/front-symmetry-136.ts
// Output: test-results/limits-ideas/front-symmetry-136.json + table on stdout
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';
import { OBLIQUE_FRONT, looksObliqueFront, mirrorSymmetry } from '../../src/lib/front-symmetry';

const ANGLED = new Set([1, 2, 3, 15, 16, 17, 18, 19, 20, 21, 22, 23]);
const list: { name: string; file: string }[] = JSON.parse(
  readFileSync('test-results/layout-width/oblique.json', 'utf8'),
);
const tool: { rows: { mirror: number }[] } = JSON.parse(
  readFileSync('test-results/limits-ideas/oblique-symmetry.json', 'utf8'),
);
const rows = [];
for (const [i, photo] of list.entries()) {
  const { data, info } = await sharp(photo.file)
    .ensureAlpha()
    .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
    .raw()
    .toBuffer({ resolveWithObject: true });
  const alpha = new Uint8Array(info.width * info.height);
  for (let p = 0; p < alpha.length; p++) alpha[p] = data[p * 4 + 3];
  const symmetry = mirrorSymmetry(alpha, info.width, info.height)!;
  const angled = ANGLED.has(i + 1);
  rows.push({
    n: i + 1,
    name: photo.name,
    angled,
    symmetry: +symmetry.toFixed(3),
    step133: tool.rows[i].mirror,
    hint: looksObliqueFront(symmetry),
  });
}
for (const r of rows)
  console.log(
    `${String(r.n).padStart(2)} ${r.angled ? 'angled ' : 'face-on'} ${r.symmetry.toFixed(3)} (133: ${r.step133.toFixed(3)}) ${r.hint ? 'HINT' : '-   '} ${r.name}`,
  );
const right = rows.filter((r) => r.hint === r.angled).length;
const angled = rows.filter((r) => r.angled);
const faceOn = rows.filter((r) => !r.angled);
const summary = {
  threshold: OBLIQUE_FRONT,
  right,
  of: rows.length,
  angledHint: angled.filter((r) => r.hint).length,
  angled: angled.length,
  faceOnHint: faceOn.filter((r) => r.hint).length,
  faceOn: faceOn.length,
  angledRange: [Math.min(...angled.map((r) => r.symmetry)), Math.max(...angled.map((r) => r.symmetry))],
  faceOnRange: [Math.min(...faceOn.map((r) => r.symmetry)), Math.max(...faceOn.map((r) => r.symmetry))],
  maxDiffFrom133: Math.max(...rows.map((r) => Math.abs(r.symmetry - r.step133))),
};
console.log(JSON.stringify(summary));
mkdirSync('test-results/limits-ideas', { recursive: true });
writeFileSync(
  'test-results/limits-ideas/front-symmetry-136.json',
  JSON.stringify({ summary, rows }, null, 1),
);
