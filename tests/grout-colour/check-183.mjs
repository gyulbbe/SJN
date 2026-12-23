// Step 183 (docs/grout-colour-20261223.md 5절), no AI call: the whole refine re-run in the browser on saved answers
// (tests/side-tile-ai/refine.ts), trees 181181 and 183183:
//   the default (no switch) = main 9d69167 (refined-s182default); 'g2' + 't1' = node's pictures (run-183.ts
//   g2t1), three times the same (181181); then the refine's time, default and switched in turns.
//   node tests/grout-colour/check-183.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { refine } from '../hose-3d/check-176.mjs';

const R = (...p) => join(ROOT, 'test-results', ...p);
const raw = (f) => sharp(f).ensureAlpha().raw().toBuffer();
const eq = async (a, b) => existsSync(a) && existsSync(b) && (await raw(a)).equals(await raw(b));
const compare = async (title, a, b) => {
  const files = readdirSync(b).filter((f) => f.endsWith('.png'));
  const differ = [];
  for (const f of files) if (!(await eq(join(a, f), join(b, f)))) differ.push(f);
  console.log(title, `${files.length - differ.length}/${files.length}`, differ.join(' '));
};
const T181 = 'hose-3d-20261228/app',
  T183 = 'hose-3d-20261229/app';
const PICK = { groutColour: 'g2', lightTint: 't1' };
for (const [label, tree] of [
  ['181181', T181],
  ['183183', T183],
]) {
  refine(tree, 's183default');
  await compare(
    `${label} default = main 9d69167`,
    R(tree, 'refined-s183default'),
    R(tree, 'refined-s182default'),
  );
  refine(tree, 's183g2t1', PICK);
  await compare(`${label} g2t1 browser = node`, R(tree, 'refined-s183g2t1'), R('grout-colour/g2t1', label));
}
for (const run of ['b', 'c']) {
  refine(T181, `s183g2t1-${run}`, PICK);
  await compare(`181181 g2t1 run ${run}`, R(T181, `refined-s183g2t1-${run}`), R(T181, 'refined-s183g2t1'));
}
// The summaries' keys, for the time.
const summary = JSON.parse(
  readFileSync(join(dirname(R(T181)), `refine-${basename(T181)}-s183g2t1.json`), 'utf8'),
);
console.log(Object.keys(Object.values(summary)[0]).join(' '));
