// Step 184 (RELEASE, docs/grout-colour-20261223.md 7절), no AI call: the app default tuning.groutColour 'g2' and
// lightTint 't1'. The whole refine re-run in the browser on the saved answers of all 22 trees:
//   --run [--trees 155,…]  refined-s184default (several with other trees at once)
//   --old false            both false = 9d69167's default (refined-s182default) on 183183, 181181 and 155cf
//   --old paste5           + `hose: 'paste5'` = a2e4f42's default (refined-s181default) on 181181
//   --old again            the new default twice more on 183183
//   (none)                 the new default = step 183's g2 + t1 (run-183.ts in node, all trees; the browser's own
//                          refined-s183g2t1 on 181181 and 183183); the notice's numbers against 9d69167's
//   node tests/grout-colour/check-184.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { refine, TREES as T176 } from '../hose-3d/check-176.mjs';

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? (process.argv[i + 1] ?? '') : '';
};
const only = arg('trees').split(',').filter(Boolean);
const R = (...p) => join(ROOT, 'test-results', ...p);
const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.png')) : []);
const raw = (f) => sharp(f).ensureAlpha().raw().toBuffer();
const eq = async (a, b) => existsSync(a) && existsSync(b) && (await raw(a)).equals(await raw(b));
const T181 = 'hose-3d-20261228/app',
  T183 = 'hose-3d-20261229/app',
  CF = 'hose-3d-20261208/cf';
const TREES = [
  ...T176.map(([label, tree]) => [label, tree]),
  ['177177', 'hose-3d-20261225/app'],
  ['177178', 'hose-3d-20261226/app'],
  ['179179', 'hose-3d-20261227/app'],
  ['181181', T181],
  ['183183', T183],
].filter(([label]) => !only.length || only.includes(label));
const compare = async (title, a, b) => {
  const files = pngs(b);
  const differ = [];
  for (const f of files) if (!(await eq(join(a, f), join(b, f)))) differ.push(f);
  console.log(title, `${files.length - differ.length}/${files.length}`, differ.join(' '));
};
const OFF = { groutColour: false, lightTint: false };
const old = arg('old');
if (process.argv.includes('--run')) for (const [, tree] of TREES) refine(tree, 's184default');
else if (old === 'false')
  for (const tree of [T183, T181, CF]) {
    refine(tree, 's184false', OFF);
    await compare(
      `${tree} both false = 9d69167`,
      R(tree, 'refined-s184false'),
      R(tree, 'refined-s182default'),
    );
  }
else if (old === 'paste5') {
  refine(T181, 's184paste5', { ...OFF, hose: 'paste5' });
  await compare(
    "181181 both false + 'paste5' = a2e4f42",
    R(T181, 'refined-s184paste5'),
    R(T181, 'refined-s181default'),
  );
} else if (old === 'again')
  for (const run of ['b', 'c']) {
    refine(T183, `s184default-${run}`);
    await compare(
      `183183 new default run ${run} = step 183 g2t1`,
      R(T183, `refined-s184default-${run}`),
      R('grout-colour/g2t1/183183'),
    );
  }
else {
  const total = { g2t1: [0, 0], browser: [0, 0], notice: [0, 0] };
  const add = (key, ok, ...what) => {
    total[key][1]++;
    if (ok) total[key][0]++;
    else console.log(key, 'differs', ...what);
  };
  for (const [label, tree] of TREES) {
    const summary = (suffix) =>
      JSON.parse(readFileSync(join(dirname(R(tree)), `refine-${basename(tree)}-${suffix}.json`), 'utf8'));
    for (const f of pngs(R(tree, 'refined-s182default'))) {
      const file = R(tree, 'refined-s184default', f);
      add('g2t1', await eq(file, R('grout-colour/g2t1', label, f)), label, f);
      if (existsSync(R(tree, 'refined-s183g2t1')))
        add('browser', await eq(file, R(tree, 'refined-s183g2t1', f)), label, f);
    }
    const numbers = (v) => JSON.stringify([v?.trimmed ?? [], v?.metal ?? [], v?.reshaped ?? []]);
    const before = summary('s182default'),
      now = summary('s184default');
    for (const k of Object.keys(before)) add('notice', numbers(before[k]) === numbers(now[k]), label, k);
  }
  console.log('total', JSON.stringify(total));
}
