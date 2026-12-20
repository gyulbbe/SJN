// Step 173 (docs/carried-hose-20261220.md), no AI call: tuning.carried 'carried2' (2.1절) against the app.
// The whole refine re-run in the browser on the saved answers (--run: tests/side-tile-ai/refine.ts) on
// check-172's trees and the new 173173 tree:
//   - the default (no tuning) = the app's saved pictures (refined-s172default; 173173: refined-s173app);
//   - 'carried2' in the browser = 'carried2' in node on the pictures it changes (tests/carried-hose/run.ts
//     --pictures …, refined-s173c2);
//   - 'carried2' against the app: changed pictures, and on them the changed px within the render fixtures
//     + 3 px and outside every cut-out crop + 8 px (both must be 0; tests/carried-hose/compare.ts);
//   - hose 'paste2' on 171171 = step 172's (refined-s172paste2); 171171 'carried2' three runs the same.
//   Same = the same file or the same decoded pixels.
//   node tests/hose-3d/check-173.mjs [--run]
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
const refine = (tree, suffix, tuning) => {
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
if (process.argv.includes('--run')) {
  for (const [, tree] of TREES) {
    refine(tree, 's173default-b');
    refine(tree, 's173carried2-b', { carried: 'carried2' });
  }
  refine(T171, 's173paste2-b', { hose: 'paste2' });
  refine(T171, 's173carried2-c', { carried: 'carried2' });
  refine(T171, 's173carried2-d', { carried: 'carried2' });
}
const total = { def: [0, 0], node: [0, 0], app: [0, 0] };
const add = (t, [a, b]) => {
  t[0] += a;
  t[1] += b;
};
for (const [label, tree, app] of TREES) {
  const def = await compare(tree, 'refined-s173default-b', app);
  const node = await compare(tree, 'refined-s173c2', 'refined-s173carried2-b');
  const vsApp = await compare(tree, 'refined-s173carried2-b', app);
  console.log(
    label,
    JSON.stringify({
      'default = app': def.join('/'),
      "'carried2' browser = node": node.join('/'),
      "'carried2' = app": vsApp.join('/'),
    }),
  );
  add(total.def, def);
  add(total.node, node);
  add(total.app, vsApp);
}
console.log(
  'total',
  JSON.stringify({
    'default = app': total.def.join('/'),
    "'carried2' browser = node": total.node.join('/'),
    "'carried2' = app": total.app.join('/'),
  }),
);
// The changed pictures: within the render fixtures + 3 px and outside the crops + 8 px (both 0).
const out = execFileSync(
  'npx',
  ['tsx', 'tests/carried-hose/compare.ts', '--cand', 'refined-s173carried2-b'],
  { cwd: ROOT, encoding: 'utf8', shell: true },
);
console.log(out.trim().split('\n').slice(-4).join('\n'));
console.log(
  "171171 'paste2' = step 172",
  (await compare(T171, 'refined-s173paste2-b', 'refined-s172paste2')).join('/'),
);
for (const run of ['c', 'd'])
  console.log(
    `171171 'carried2' run ${run} = run b`,
    (await compare(T171, `refined-s173carried2-${run}`, 'refined-s173carried2-b')).join('/'),
  );
