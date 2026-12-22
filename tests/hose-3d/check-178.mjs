// Step 178 (RELEASE, docs/hose-3d-20261208.md 35절), no AI call: the app default tuning.hose 'paste5'. The whole
// refine re-run in the browser on the saved answers (--run) on check-177's trees (18):
//   - the new default = step 177's 'paste5' (refined-s177paste5), and = d5b63f7's default but on the 20 pictures
//     whose shower meets a basin; the notice's `trimmed` the same as d5b63f7's in every picture.
// --old: `hose: 'paste3'` = d5b63f7's default on 171171 (whole) and the 20 pictures; + `carried: 'detached'` =
//   ad16551's default on the 2 pictures with a piece (166166, 171171); 'paste2' + 'detached' = d51350d's default
//   on 171171; the new default twice more on 177178.
// --time: the new default and 'paste3' in turn, three rounds, refineMs medians. Run it alone.
//   node tests/hose-3d/check-178.mjs [--run] [--old] [--time] [--trees 155,…]
//   Several --run with other --trees may go at once (each tree has its own files); so may --old and --run on
//   other trees than 160160, 166166, 171171, 176176, 177177, 177178.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { refine, TREES as T176 } from './check-176.mjs';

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
const ALL = [
  ...T176,
  ['177177', 'hose-3d-20261225/app', 'refined-s177app'],
  ['177178', 'hose-3d-20261226/app', 'refined-s177app'],
];
const TREES = ALL.filter(([label]) => !only.length || only.includes(label));
const treeOf = (label) => ALL.find(([l]) => l === label);
const summaryOf = (tree, folder) =>
  join(dirname(R(tree)), `refine-${basename(tree)}-${folder.replace(/^refined-/, '')}.json`);
const compare = async (title, tree, a, b) => {
  const files = pngs(R(tree, a));
  const differ = [];
  for (const f of files) if (!(await eq(R(tree, a, f), R(tree, b, f)))) differ.push(f);
  console.log(title, `${files.length - differ.length}/${files.length}`, differ.join(' '));
};
if (has('run')) for (const [, tree] of TREES) refine(tree, 's178default');
if (has('old')) {
  const T171 = treeOf('171171')[1];
  refine(T171, 's178paste3', { hose: 'paste3' });
  await compare("171171 'paste3' = d5b63f7", T171, 'refined-s178paste3', 'refined-s174default');
  for (const label of ['160160', '176176', '177177', '177178']) {
    const [, tree, app] = treeOf(label);
    const changed = [];
    for (const f of pngs(R(tree, 'refined-s177paste5')))
      if (!(await eq(R(tree, 'refined-s177paste5', f), R(tree, app, f)))) changed.push(f);
    refine(tree, 's178paste3', { hose: 'paste3' }, changed.map((f) => f.replace(/-\d+\.png$/, '')).join(','));
    await compare(`${label} 'paste3' = d5b63f7`, tree, 'refined-s178paste3', app);
  }
  const detached = { hose: 'paste3', carried: 'detached' };
  const T166 = treeOf('166166')[1];
  refine(T166, 's178detached', detached, 'wall-white-back-basin');
  await compare(
    "166166 'paste3' + 'detached' = ad16551",
    T166,
    'refined-s178detached',
    'refined-s172default',
  );
  refine(T171, 's178detached', detached, 'photo-white-right-toilet');
  await compare(
    "171171 'paste3' + 'detached' = ad16551",
    T171,
    'refined-s178detached',
    'refined-s172default',
  );
  refine(T171, 's178paste2-detached', { hose: 'paste2', carried: 'detached' });
  await compare(
    "171171 'paste2' + 'detached' = d51350d",
    T171,
    'refined-s178paste2-detached',
    'refined-s172paste2',
  );
  const T178 = treeOf('177178')[1];
  for (const run of ['b', 'c']) {
    refine(T178, `s178default-${run}`);
    await compare(
      `177178 new default run ${run} = 'paste5'`,
      T178,
      `refined-s178default-${run}`,
      'refined-s177paste5',
    );
  }
}
if (has('time')) {
  const cases = [
    [treeOf('177178')[1], 'photo-grey-back-basin-u72,set-beige-back-basin-u63'],
    [treeOf('171171')[1], 'photo-white-back-toilet'],
  ];
  const ms = {};
  for (let round = 1; round <= 3; round++)
    for (const [tree, scenes] of cases)
      for (const mode of round % 2 ? ['new', 'paste3'] : ['paste3', 'new']) {
        const suffix = `s178t-${mode}-${round}`;
        refine(tree, suffix, mode === 'new' ? undefined : { hose: 'paste3' }, scenes);
        for (const [id, v] of Object.entries(JSON.parse(readFileSync(summaryOf(tree, suffix), 'utf8'))))
          (ms[id] ??= { new: [], paste3: [] })[mode].push(v.refineMs);
      }
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  for (const [id, m] of Object.entries(ms))
    console.log('time', id, JSON.stringify({ ...m, more: med(m.new) - med(m.paste3) }));
}
if (!has('old') && !has('time')) {
  const total = { paste5: [0, 0], app: [0, 0], notice: [0, 0] };
  const add = (key, ok) => {
    total[key][1]++;
    if (ok) total[key][0]++;
  };
  for (const [label, tree, app] of TREES) {
    const changed = [];
    for (const f of pngs(R(tree, 'refined-s178default'))) {
      const file = R(tree, 'refined-s178default', f);
      const asPick = await eq(file, R(tree, 'refined-s177paste5', f));
      add('paste5', asPick);
      if (!asPick) console.log("not step 177's paste5", label, f);
      const asApp = await eq(file, R(tree, app, f));
      add('app', asApp);
      if (!asApp) changed.push(f);
    }
    const now = JSON.parse(readFileSync(summaryOf(tree, 'refined-s178default'), 'utf8')),
      before = JSON.parse(readFileSync(summaryOf(tree, 'refined-s177default'), 'utf8'));
    for (const [k, v] of Object.entries(now)) {
      const same = k in before && JSON.stringify(v.trimmed ?? []) === JSON.stringify(before[k].trimmed ?? []);
      add('notice', same);
      if (!same) console.log('notice differs', label, k);
    }
    console.log(label, 'changed', changed.length, changed.join(' '));
  }
  console.log(
    'total',
    JSON.stringify(Object.fromEntries(Object.entries(total).map(([k, v]) => [k, v.join('/')]))),
  );
}
