// Step 175 (backlog 43, docs/hose-3d-20261208.md 32절), no AI call: wall dots left beside side-wall photo
// showers. The whole refine re-run in the browser on the saved answers (tests/side-tile-ai/refine.ts) on
// check-174's trees (check-172's 15 and 173173):
//   --off: hose 'off' (the picture before the hose step, for walldots-175.ts), refined-s175off;
//   --run: the default again (refined-s175default, = check-174's refined-s174default).
//   node tests/hose-3d/check-175.mjs [--off] [--run]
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
// [label, tree, the app's saved pictures (d5b63f7)]
export const TREES = [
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
  ['173173', 'hose-3d-20261222/app'],
].map(([label, tree]) => [label, tree, 'refined-s174default']);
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
if (process.argv[1]?.endsWith('check-175.mjs')) {
  if (process.argv.includes('--off')) for (const [, tree] of TREES) refine(tree, 's175off', { hose: 'off' });
  if (process.argv.includes('--run')) {
    for (const [, tree] of TREES) refine(tree, 's175default');
    let same = 0,
      n = 0;
    for (const [label, tree, app] of TREES) {
      const [a, b] = await compare(tree, 'refined-s175default', app);
      console.log(label, `default = d5b63f7 ${a}/${b}`);
      same += a;
      n += b;
    }
    console.log('total', `default = d5b63f7 ${same}/${n}`);
  }
}
