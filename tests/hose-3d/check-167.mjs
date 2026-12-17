// Step 167 (docs/hose-3d-20261208.md 26절), no AI call: the app default 'paste' byte for byte after the change,
// the whole refine re-run on the saved answers of 25절's 12 trees (--run: tests/side-tile-ai/refine.ts,
// refined-s167default and refined-s167photo-tap; the kept values on the 155 app tree; 166166 twice more):
//   - the new default = step 166's 'paste' (the hose step re-run, refined-s166paste-hose);
//   - a picture with no dark-wall photo shower = the 2767865 default ('photo-tap', the saved app);
//   - hose 'photo-tap' = the 2767865 default on every tree;
//   - 'photo-dark' / 'rest-light' / 'dark-d3s' / 'mix-light' / 'off' = step 163's (155 app tree);
//   - 166166 three runs of the new default the same.
//   Same = the same file or the same decoded pixels.
//   node tests/hose-3d/check-167.mjs [--run]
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
const KEPT = ['photo-dark', 'rest-light', 'dark-d3s', 'mix-light', 'off'];
if (process.argv.includes('--run')) {
  for (const [, tree] of TREES) {
    refine(tree, 's167default');
    refine(tree, 's167photo-tap', 'photo-tap');
  }
  for (const mode of KEPT) refine('hose-3d-20261208/app', `s167${mode}`, mode);
  refine('hose-3d-20261218/app', 's167default-b');
  refine('hose-3d-20261218/app', 's167default-c');
}
const isPhoto = (s) => s.facing !== undefined || s.sizeMm[2] <= 20;
const total = { paste: [0, 0], app: [0, 0], tap: [0, 0], changed: 0 };
for (const [label, tree, app] of TREES) {
  let paste = 0,
    nPaste = 0,
    same = 0,
    nSame = 0,
    changed = 0;
  for (const f of pngs(R(tree, 'refined-s167default'))) {
    const now = R(tree, 'refined-s167default', f);
    nPaste++;
    if (await eq(now, R(tree, 'refined-s166paste-hose', f))) paste++;
    const g = JSON.parse(
      readFileSync(R(tree, 'scenes', f.replace(/-\d+\.png$/, ''), 'grounding.json'), 'utf8'),
    );
    const photo = g.scene.fixtures.some((s) => s.kind === 'shower' && isPhoto(s));
    const old = await eq(now, R(tree, app, f));
    if (!old) changed++;
    if (!photo) {
      nSame++;
      if (old) same++;
    }
  }
  const tap = await compare(tree, 'refined-s167photo-tap', app);
  console.log(
    label,
    JSON.stringify({
      'default = 166 paste': `${paste}/${nPaste}`,
      'no photo shower = 2767865': `${same}/${nSame}`,
      'changed from 2767865': changed,
      "'photo-tap' = 2767865": tap,
    }),
  );
  total.paste[0] += paste;
  total.paste[1] += nPaste;
  total.app[0] += same;
  total.app[1] += nSame;
  const [a, b] = tap.split('/').map(Number);
  total.tap[0] += a;
  total.tap[1] += b;
  total.changed += changed;
}
console.log(
  'total',
  JSON.stringify({
    'default = 166 paste': total.paste.join('/'),
    'no photo shower = 2767865': total.app.join('/'),
    'changed from 2767865': total.changed,
    "'photo-tap' = 2767865": total.tap.join('/'),
  }),
);
for (const mode of KEPT)
  console.log(
    `155-app '${mode}' = 2767865`,
    await compare('hose-3d-20261208/app', `refined-s167${mode}`, `refined-s163${mode}`),
  );
for (const run of ['b', 'c'])
  console.log(
    `166166 run ${run} = run a`,
    await compare('hose-3d-20261218/app', `refined-s167default-${run}`, 'refined-s167default'),
  );
