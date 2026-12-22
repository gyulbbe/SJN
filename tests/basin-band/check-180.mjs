// Step 180 (RELEASE, docs/basin-band-20261223.md 8절), no AI call: the app default tuning.pasteBoxes 'b1'. The
// whole refine re-run in the browser on the saved answers (--run) on check-179's trees (20):
//   - the new default = step 179's 'b1' (refined-s179b1), and = 03923c3's default on the pictures with no paste
//     or no shift; the notice's numbers (`trimmed`, `metal`, `reshaped`) the same as 03923c3's in every picture
// --old: `pasteBoxes: false` = 03923c3's default on 179179 and 177178; + `hose: 'paste3'` = d5b63f7's default on
//   177178; the new default twice more on 179179. (--old and --run of 177178, 179179 not at once.)
//   node tests/basin-band/check-180.mjs [--run] [--old] [--trees 155,…]
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { refine, TREES as T176 } from '../hose-3d/check-176.mjs';

const has = (name) => process.argv.includes(`--${name}`);
const i0 = process.argv.indexOf('--trees');
const only = i0 > 0 ? process.argv[i0 + 1].split(',') : [];
const R = (...p) => join(ROOT, 'test-results', ...p);
const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.png')) : []);
const raw = (f) => sharp(f).ensureAlpha().raw().toBuffer();
const eq = async (a, b) =>
  existsSync(a) &&
  existsSync(b) &&
  (readFileSync(a).equals(readFileSync(b)) || (await raw(a)).equals(await raw(b)));
const T178 = 'hose-3d-20261226/app',
  T179 = 'hose-3d-20261227/app';
const TREES = [
  ...T176.map(([label, tree]) => [label, tree, 'refined-s178default']),
  ['177177', 'hose-3d-20261225/app', 'refined-s178default'],
  ['177178', T178, 'refined-s178default'],
  ['179179', T179, 'refined-s179main'],
].filter(([label]) => !only.length || only.includes(label));
const compare = async (title, tree, a, b) => {
  const files = pngs(R(tree, b));
  const differ = [];
  for (const f of files) if (!(await eq(R(tree, a, f), R(tree, b, f)))) differ.push(f);
  console.log(title, `${files.length - differ.length}/${files.length}`, differ.join(' '));
};
if (has('run')) for (const [, tree] of TREES) refine(tree, 's180default');
if (has('old')) {
  refine(T179, 's180false', { pasteBoxes: false });
  await compare('179179 false = 03923c3', T179, 'refined-s180false', 'refined-s179main');
  refine(T178, 's180false', { pasteBoxes: false });
  await compare('177178 false = 03923c3', T178, 'refined-s180false', 'refined-s178default');
  refine(T178, 's180paste3', { pasteBoxes: false, hose: 'paste3' });
  await compare("177178 false + 'paste3' = d5b63f7", T178, 'refined-s180paste3', 'refined-s177app');
  for (const run of ['b', 'c']) {
    refine(T179, `s180default-${run}`);
    await compare(
      `179179 new default run ${run} = 'b1'`,
      T179,
      `refined-s180default-${run}`,
      'refined-s179b1',
    );
  }
}
if (!has('run') && !has('old')) {
  const total = { b1: [0, 0], stay: [0, 0], notice: [0, 0], changed: 0 };
  const add = (key, ok, ...what) => {
    total[key][1]++;
    if (ok) total[key][0]++;
    else console.log(key, 'differs', ...what);
  };
  for (const [label, tree, app] of TREES) {
    const summary = (folder) =>
      JSON.parse(
        readFileSync(join(dirname(R(tree)), `refine-${basename(tree)}-${folder.slice(8)}.json`), 'utf8'),
      );
    const before = summary(app),
      now = summary('refined-s180default');
    for (const f of pngs(R(tree, app))) {
      const id = f.slice(0, -4);
      const file = R(tree, 'refined-s180default', f);
      add('b1', await eq(file, R(tree, 'refined-s179b1', f)), label, id);
      const { frame } = JSON.parse(readFileSync(R(tree, `${app}-faces`, `${id}.json`), 'utf8'));
      const key = Object.keys(before).find((k) => k.endsWith(`/${id}`));
      const same = await eq(file, R(tree, app, f));
      if (!before[key]?.metal?.length || !(frame.dx || frame.dy)) add('stay', same, label, id);
      else if (!same) total.changed++;
    }
    const numbers = (v) => JSON.stringify([v?.trimmed ?? [], v?.metal ?? [], v?.reshaped ?? []]);
    for (const k of Object.keys(before)) add('notice', numbers(before[k]) === numbers(now[k]), label, k);
  }
  console.log('total', JSON.stringify(total));
}
