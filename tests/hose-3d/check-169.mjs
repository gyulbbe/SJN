// Step 169 (docs/hose-3d-20261208.md 28절), no AI call: the app default 'paste2' (step 168's 'paste' + e1 + e2)
// byte for byte after the change, the whole refine re-run on the saved answers of 27절's 13 trees (--run:
// tests/side-tile-ai/refine.ts, refined-s169default and refined-s169paste; the kept values on the 155 app tree;
// 168168 twice more):
//   - the new default = step 168's 'paste2' (refined-s168paste2) on every picture;
//   - of those, a picture with no light-wall photo shower = the 263a9dc default ('paste', refined-s167default;
//     168168: refined-s168default);
//   - hose 'paste' = the 263a9dc default on every tree;
//   - 'photo-tap' / 'photo-dark' / 'rest-light' / 'dark-d3s' / 'mix-light' / 'off' = 263a9dc's (155 app tree);
//   - 168168 three runs of the new default the same.
//   Same = the same file or the same decoded pixels.
//   node tests/hose-3d/check-169.mjs [--run]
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
const NEW = 'hose-3d-20261219/app';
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
const ALL = [...TREES, ['168168', NEW]];
const old = (tree) => (tree === NEW ? 'refined-s168default' : 'refined-s167default');
const KEPT = ['photo-tap', 'photo-dark', 'rest-light', 'dark-d3s', 'mix-light', 'off'];
if (process.argv.includes('--run')) {
  for (const [, tree] of ALL) {
    refine(tree, 's169default');
    refine(tree, 's169paste', 'paste');
  }
  for (const mode of KEPT) refine('hose-3d-20261208/app', `s169${mode}`, mode);
  refine(NEW, 's169default-b');
  refine(NEW, 's169default-c');
}
const total = { p2: [0, 0], same: [0, 0], changed: 0, paste: [0, 0] };
const add = (t, v) => {
  const [a, b] = v.split('/').map(Number);
  t[0] += a;
  t[1] += b;
};
for (const [label, tree] of ALL) {
  const p2 = await compare(tree, 'refined-s169default', 'refined-s168paste2');
  // the pictures 'paste2' left as 'paste' (no light-wall photo shower there) are the 263a9dc default
  let same = 0,
    n = 0,
    changed = 0;
  for (const f of pngs(R(tree, 'refined-s169default'))) {
    if (await eq(R(tree, 'refined-s168paste2', f), R(tree, 'refined-s168default', f))) {
      n++;
      if (await eq(R(tree, 'refined-s169default', f), R(tree, old(tree), f))) same++;
    } else changed++;
  }
  const paste = await compare(tree, 'refined-s169paste', old(tree));
  console.log(
    label,
    JSON.stringify({
      "default = 168 'paste2'": p2,
      'no light-wall photo shower = 263a9dc': `${same}/${n}`,
      'changed by paste2': changed,
      "'paste' = 263a9dc": paste,
    }),
  );
  add(total.p2, p2);
  add(total.same, `${same}/${n}`);
  add(total.paste, paste);
  total.changed += changed;
}
console.log(
  'total',
  JSON.stringify({
    "default = 168 'paste2'": total.p2.join('/'),
    'no light-wall photo shower = 263a9dc': total.same.join('/'),
    'changed by paste2': total.changed,
    "'paste' = 263a9dc": total.paste.join('/'),
  }),
);
for (const mode of KEPT)
  console.log(
    `155-app '${mode}' = 263a9dc`,
    await compare('hose-3d-20261208/app', `refined-s169${mode}`, `refined-s167${mode}`),
  );
for (const run of ['b', 'c'])
  console.log(
    `168168 run ${run} = run a`,
    await compare(NEW, `refined-s169default-${run}`, 'refined-s169default'),
  );
