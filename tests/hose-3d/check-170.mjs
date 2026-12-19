// Step 170 (docs/hose-3d-20261208.md 29.3), no AI call: after the paste3-* switches (29.1; none chosen, the app
// default stays 'paste2'), the whole refine re-run on the saved answers of 28절's 13 trees (--run:
// tests/side-tile-ai/refine.ts, refined-s170default and refined-s170paste; the kept values on the 155 app tree;
// the new tree 170170 twice more):
//   - the default = d51350d's (refined-s169default) on every picture;
//   - hose 'paste' = d51350d's 'paste' (refined-s169paste) on every tree;
//   - 'photo-tap' / 'photo-dark' / 'rest-light' / 'dark-d3s' / 'mix-light' / 'off' = d51350d's (155 app tree);
//   - 170170 three runs of the default the same.
//   Same = the same file or the same decoded pixels.
//   node tests/hose-3d/check-170.mjs [--run]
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
// [label, tree, the 2767865 app]
const TREES = [
  ['155', 'hose-3d-20261208/app', 'refined-s163default'],
  ['155cf', 'hose-3d-20261208/cf', 'refined-s163default'],
  ['150', 'hose-3d-20261209/app', 'refined-s163default'],
  ['153', 'hose-3d-20261210/app', 'refined-s163default'],
  ['155155', 'hose-3d-20261211/app', 'refined-s163default'],
  ['156156', 'hose-3d-20261212/app', 'refined-s163default'],
  ['158158', 'hose-3d-20261213/app', 'refined-s163default'],
  ['159159', 'hose-3d-20261214/app', 'refined-s163default'],
  ['160160', 'hose-3d-20261215/app', 'refined-s163default'],
  ['162162', 'hose-3d-20261216/app', 'refined-s163default-a'],
  ['164164', 'hose-3d-20261217/app', 'refined-s164default'],
  ['166166', 'hose-3d-20261218/app', 'refined-s166default'],
];
const OLD = 'hose-3d-20261219/app';
const NEW = 'hose-3d-20261220/app';
const refine = (tree, suffix, hose) => {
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
      ...(hose ? ['--tuning', JSON.stringify({ hose })] : []),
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
  return `${same}/${n}`;
};
const ALL = [...TREES, ['168168', OLD]];
const KEPT = ['photo-tap', 'photo-dark', 'rest-light', 'dark-d3s', 'mix-light', 'off'];
if (process.argv.includes('--run')) {
  for (const [, tree] of ALL) {
    refine(tree, 's170default');
    refine(tree, 's170paste', 'paste');
  }
  for (const mode of KEPT) refine('hose-3d-20261208/app', `s170${mode}`, mode);
  refine(NEW, 's170default-b');
  refine(NEW, 's170default-c');
}
const total = { def: [0, 0], paste: [0, 0] };
const add = (t, v) => {
  const [a, b] = v.split('/').map(Number);
  t[0] += a;
  t[1] += b;
};
for (const [label, tree] of ALL) {
  const def = await compare(tree, 'refined-s170default', 'refined-s169default');
  const paste = await compare(tree, 'refined-s170paste', 'refined-s169paste');
  console.log(label, JSON.stringify({ 'default = d51350d': def, "'paste' = d51350d": paste }));
  add(total.def, def);
  add(total.paste, paste);
}
console.log(
  'total',
  JSON.stringify({ 'default = d51350d': total.def.join('/'), "'paste' = d51350d": total.paste.join('/') }),
);
for (const mode of KEPT)
  console.log(
    `155-app '${mode}' = d51350d`,
    await compare('hose-3d-20261208/app', `refined-s170${mode}`, `refined-s169${mode}`),
  );
for (const run of ['b', 'c'])
  console.log(
    `170170 run ${run} = run a`,
    await compare(NEW, `refined-s170default-${run}`, 'refined-s170default'),
  );
