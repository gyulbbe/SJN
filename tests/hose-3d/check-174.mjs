// Step 174 (RELEASE, docs/carried-hose-20261220.md 7절), no AI call: the app default tuning.carried
// 'carried2'. The whole refine re-run in the browser on the saved answers (--run: tests/side-tile-ai/refine.ts)
// on check-173's trees (check-172's 15 and 173173):
//   - the new default = step 173's 'carried2' (refined-s173carried2-b): 328/328;
//   - the new default against ad16551's default (refined-s172default; 173173: refined-s173app): the same but
//     on the 2 pictures with a piece (166166, 171171);
//   - the notice's count: every picture's `trimmed` the same as ad16551's (refine-<rev>-<app>.json);
//   - 'detached' (= ad16551) = ad16551's default on 166166, 171171 and 155;
//   - hose 'paste2' on 171171 against d51350d's default (refined-s172paste2: the same but on the loop picture;
//     --old: 'paste2' + 'detached' = it); 171171 new default three runs the same.
//   Same = the same file or the same decoded pixels.
// --time: three rounds of the new default and 'detached' in turn on photo-white-right-toilet-171171,
//   photo-white-back-basin-171171 and wall-white-back-basin-166166 (refine.ts --only), refineMs medians.
//   node tests/hose-3d/check-174.mjs [--run] [--time]
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';

const R = (...p) => join(ROOT, 'test-results', ...p);
const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.png')) : []);
const raw = (f) => sharp(f).ensureAlpha().raw().toBuffer();
const eq = async (a, b) =>
  existsSync(a) &&
  existsSync(b) &&
  (readFileSync(a).equals(readFileSync(b)) || (await raw(a)).equals(await raw(b)));
// [label, tree, the app's saved pictures (ad16551)]
const TREES = [
  ['155', 'hose-3d-20261208/app'],
  ['155cf', 'hose-3d-20261208/cf'],
  ['150', 'hose-3d-20261209/app'],
  ['153', 'hose-3d-20261210/app'],
  ['155155', 'hose-3d-20261211/app'],
  ['156156', 'hose-3d-20261212/app'],
  ['158158', 'hose-3d-20261213/app'],
  ['159159', 'hose-3d-20261214/app'],
  ['160160', 'hose-3d-20261215/app'],
  ['162162', 'hose-3d-20261216/app'],
  ['164164', 'hose-3d-20261217/app'],
  ['166166', 'hose-3d-20261218/app'],
  ['168168', 'hose-3d-20261219/app'],
  ['170170', 'hose-3d-20261220/app'],
  ['171171', 'hose-3d-20261221/app'],
].map(([label, tree]) => [label, tree, 'refined-s172default']);
TREES.push(['173173', 'hose-3d-20261222/app', 'refined-s173app']);
const T171 = 'hose-3d-20261221/app';
const DETACHED = ['hose-3d-20261218/app', T171, 'hose-3d-20261208/app'];
const summaryOf = (tree, folder) =>
  join(dirname(R(tree)), `refine-${basename(tree)}-${folder.replace(/^refined-/, '')}.json`);
const refine = (tree, suffix, tuning, only) => {
  const dir = R(tree);
  const t0 = Date.now();
  // refine.ts writes refine-<rev>.json beside the tree: keep the one there.
  const summary = join(dirname(dir), `refine-${basename(dir)}.json`);
  const kept = existsSync(summary) ? `${summary}.keep` : null;
  if (kept) copyFileSync(summary, kept);
  execFileSync(
    'node',
    [
      'tests/run-browser-test.mjs',
      'tests/side-tile-ai/refine.ts',
      '--rev',
      basename(dir),
      '--suffix',
      suffix,
      ...(tuning ? ['--tuning', JSON.stringify(tuning)] : []),
      ...(only ? ['--only', only] : []),
    ],
    {
      cwd: ROOT,
      stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, SIDE_TILE_OUT: dirname(dir), EXPORT_PHOTOREAL_ROOT: ROOT, REFINE_STAGES: '1' },
    },
  );
  renameSync(summary, summary.replace(/\.json$/, `-${suffix}.json`));
  if (kept) renameSync(kept, summary);
  console.log('ran', tree, suffix, `${Math.round((Date.now() - t0) / 1000)} s`);
};
const compare = async (tree, a, b) => {
  let same = 0,
    n = 0;
  for (const f of pngs(R(tree, a))) {
    n++;
    if (await eq(R(tree, a, f), R(tree, b, f))) same++;
  }
  return [same, n];
};
const trimmedOf = (tree, folder) => {
  const file = summaryOf(tree, folder);
  if (!existsSync(file)) return null;
  const json = JSON.parse(readFileSync(file, 'utf8'));
  return Object.fromEntries(Object.entries(json).map(([k, v]) => [k, v.trimmed ?? []]));
};
if (process.argv.includes('--run')) {
  for (const [, tree] of TREES) refine(tree, 's174default');
  for (const tree of DETACHED) refine(tree, 's174detached', { carried: 'detached' });
  refine(T171, 's174paste2', { hose: 'paste2' });
  refine(T171, 's174default-c');
  refine(T171, 's174default-d');
}
// --old: d51350d's app is 'paste2' with the carried pieces as then ('detached'): 18/18 on 171171 (the new
// default 'paste2' differs on photo-white-right-toilet-171171 only, the loop it takes).
if (process.argv.includes('--old')) {
  refine(T171, 's174paste2-detached', { hose: 'paste2', carried: 'detached' });
  console.log(
    "171171 'paste2' + 'detached' = d51350d default (refined-s172paste2)",
    (await compare(T171, 'refined-s174paste2-detached', 'refined-s172paste2')).join('/'),
  );
  process.exit(0);
}
if (process.argv.includes('--time')) {
  const cases = [
    [T171, 'photo-white-right-toilet,photo-white-back-basin'],
    ['hose-3d-20261218/app', 'wall-white-back-basin'],
  ];
  for (let round = 1; round <= 3; round++)
    for (const [tree, only] of cases) {
      refine(tree, `s174t-new-${round}`, undefined, only);
      refine(tree, `s174t-det-${round}`, { carried: 'detached' }, only);
    }
  const ms = {};
  for (const [tree] of cases)
    for (let round = 1; round <= 3; round++)
      for (const [mode, suffix] of [
        ['new', `s174t-new-${round}`],
        ['detached', `s174t-det-${round}`],
      ]) {
        const json = JSON.parse(readFileSync(summaryOf(tree, suffix), 'utf8'));
        for (const [id, v] of Object.entries(json))
          (ms[id] ??= { new: [], detached: [] })[mode].push(v.refineMs);
      }
  const med = (a) => [...a].sort((x, y) => x - y)[Math.floor(a.length / 2)];
  for (const [id, { new: n, detached: d }] of Object.entries(ms))
    console.log(
      'time',
      id,
      JSON.stringify({
        new: n,
        detached: d,
        medianNew: med(n),
        medianDetached: med(d),
        diff: med(n) - med(d),
      }),
    );
}
if (!process.argv.includes('--run') && process.argv.includes('--time')) process.exit(0);
const total = { c2: [0, 0], app: [0, 0], notice: [0, 0] };
const add = (t, [a, b]) => {
  t[0] += a;
  t[1] += b;
};
for (const [label, tree, app] of TREES) {
  const c2 = await compare(tree, 'refined-s174default', 'refined-s173carried2-b');
  const vsApp = await compare(tree, 'refined-s174default', app);
  const now = trimmedOf(tree, 'refined-s174default'),
    before = trimmedOf(tree, app);
  const notice = [0, 0];
  for (const [k, v] of Object.entries(now ?? {})) {
    notice[1]++;
    const b = before?.[k];
    if (b && JSON.stringify(b) === JSON.stringify(v)) notice[0]++;
    else console.log('  notice differs', k, v.length, b?.length);
    if (/wall-white-back-basin-166166|photo-white-right-toilet-171171/.test(k))
      console.log('  notice', k, `trimmed ${v.length} (ad16551 ${b?.length})`);
  }
  console.log(
    label,
    JSON.stringify({
      "new default = 173 'carried2'": c2.join('/'),
      'new default = ad16551': vsApp.join('/'),
      'notice count = ad16551': notice.join('/'),
    }),
  );
  add(total.c2, c2);
  add(total.app, vsApp);
  add(total.notice, notice);
}
console.log(
  'total',
  JSON.stringify({
    "new default = 173 'carried2'": total.c2.join('/'),
    'new default = ad16551': total.app.join('/'),
    'notice count = ad16551': total.notice.join('/'),
  }),
);
for (const tree of DETACHED) {
  const app = TREES.find(([, t]) => t === tree)[2];
  console.log(`'detached' = ad16551`, tree, (await compare(tree, 'refined-s174detached', app)).join('/'));
}
console.log(
  "171171 'paste2' = d51350d default (refined-s172paste2)",
  (await compare(T171, 'refined-s174paste2', 'refined-s172paste2')).join('/'),
);
for (const run of ['c', 'd'])
  console.log(
    `171171 new default run ${run} = run 1`,
    (await compare(T171, `refined-s174default-${run}`, 'refined-s174default')).join('/'),
  );
