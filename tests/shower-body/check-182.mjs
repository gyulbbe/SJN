// Step 182 (RELEASE, docs/shower-body-20261223.md 6절), no AI call: the app default tuning.hose 'body4'. The whole
// refine re-run in the browser on the saved answers of check-181's trees (21):
//   --run [--trees 155,…]  refined-s182default (several with other trees at once)
//   --old paste5           `hose: 'paste5'` = a2e4f42's default on 181181 and 150
//   --old boxes            + `pasteBoxes: false` = 03923c3's default on 179179
//   --old again            the new default twice more on 181181
//   (none)                 the new default = step 181's 'body4' (refined-s181body4), = a2e4f42's default
//                          (refined-s181default) but on standard showers; the notice's numbers (`trimmed`, `metal`,
//                          `reshaped`) as a2e4f42's in every picture
//   node tests/shower-body/check-182.mjs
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
const eq = async (a, b) =>
  existsSync(a) &&
  existsSync(b) &&
  (readFileSync(a).equals(readFileSync(b)) || (await raw(a)).equals(await raw(b)));
const T179 = 'hose-3d-20261227/app',
  T181 = 'hose-3d-20261228/app',
  T150 = 'hose-3d-20261209/app';
const TREES = [
  ...T176.map(([label, tree]) => [label, tree]),
  ['177177', 'hose-3d-20261225/app'],
  ['177178', 'hose-3d-20261226/app'],
  ['179179', T179],
  ['181181', T181],
].filter(([label]) => !only.length || only.includes(label));
const compare = async (title, tree, a, b) => {
  const files = pngs(R(tree, b));
  const differ = [];
  for (const f of files) if (!(await eq(R(tree, a, f), R(tree, b, f)))) differ.push(f);
  console.log(title, `${files.length - differ.length}/${files.length}`, differ.join(' '));
};
const old = arg('old');
if (process.argv.includes('--run')) for (const [, tree] of TREES) refine(tree, 's182default');
else if (old === 'paste5')
  for (const tree of [T181, T150]) {
    refine(tree, 's182paste5', { hose: 'paste5' });
    await compare(`${tree} 'paste5' = a2e4f42`, tree, 'refined-s182paste5', 'refined-s181default');
  }
else if (old === 'boxes') {
  refine(T179, 's182false', { hose: 'paste5', pasteBoxes: false });
  await compare("179179 'paste5' + boxes false = 03923c3", T179, 'refined-s182false', 'refined-s179main');
} else if (old === 'again')
  for (const run of ['b', 'c']) {
    refine(T181, `s182default-${run}`);
    await compare(
      `181181 new default run ${run} = 'body4'`,
      T181,
      `refined-s182default-${run}`,
      'refined-s181body4',
    );
  }
else {
  const total = { body4: [0, 0], stay: [0, 0], notice: [0, 0], changed: 0 };
  const add = (key, ok, ...what) => {
    total[key][1]++;
    if (ok) total[key][0]++;
    else console.log(key, 'differs', ...what);
  };
  for (const [label, tree] of TREES) {
    const summary = (suffix) =>
      JSON.parse(readFileSync(join(dirname(R(tree)), `refine-${basename(tree)}-${suffix}.json`), 'utf8'));
    for (const f of pngs(R(tree, 'refined-s181default'))) {
      const file = R(tree, 'refined-s182default', f);
      add('body4', await eq(file, R(tree, 'refined-s181body4', f)), label, f);
      const same = await eq(file, R(tree, 'refined-s181default', f));
      if (!/^(rail|set|spray|wall)-/.test(f)) add('stay', same, label, f);
      else if (!same) total.changed++;
    }
    const numbers = (v) => JSON.stringify([v?.trimmed ?? [], v?.metal ?? [], v?.reshaped ?? []]);
    const before = summary('s181default'),
      now = summary('s182default');
    for (const k of Object.keys(before)) add('notice', numbers(before[k]) === numbers(now[k]), label, k);
  }
  console.log('total', JSON.stringify(total));
}
