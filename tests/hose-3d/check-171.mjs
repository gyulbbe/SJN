// Step 171 (docs/hose-3d-20261208.md 30.3), no AI call: `paste3` (= `paste2` + w3, 30.2) against the app default
// 'paste2', the whole refine re-run on the saved answers of 29절's trees (13 + 170170; --run:
// tests/side-tile-ai/refine.ts, refined-s171default and refined-s171paste3; 'paste' and the kept values on the
// 155 app tree; the new tree 171171 twice more):
//   - the default = d51350d's on every picture (refined-s169default; 170170: refined-s170default);
//   - `paste3` = the default on every picture but a light-wall photo shower's, and there nothing changed
//     outside its shower boxes (+8 px);
//   - hose 'paste' and 'photo-tap' / 'photo-dark' / 'rest-light' / 'dark-d3s' / 'mix-light' / 'off' = d51350d's
//     (155 app tree);
//   - 171171 three runs of the default and two of `paste3` the same.
//   Same = the same file or the same decoded pixels.
//   node tests/hose-3d/check-171.mjs [--run]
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
const NEW = 'hose-3d-20261221/app';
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
const ALL = [...TREES, ['168168', 'hose-3d-20261219/app'], ['170170', 'hose-3d-20261220/app']];
const OLD = (tree) => (tree === 'hose-3d-20261220/app' ? 'refined-s170default' : 'refined-s169default');
const KEPT = ['paste', 'photo-tap', 'photo-dark', 'rest-light', 'dark-d3s', 'mix-light', 'off'];
const LIGHT = /^photo-(white|beige|stone)-/;
if (process.argv.includes('--run')) {
  for (const [, tree] of ALL) {
    refine(tree, 's171default');
    refine(tree, 's171paste3', 'paste3');
  }
  for (const mode of KEPT) refine('hose-3d-20261208/app', `s171${mode}`, mode);
  refine(NEW, 's171default-b');
  refine(NEW, 's171default-c');
  refine(NEW, 's171paste3-b', 'paste3');
}
// The pixels of a picture outside every shower box (+8 px) that differ between a and b.
const outsideBoxes = async (tree, file, a, b) => {
  const id = file.slice(0, -4);
  const scene = JSON.parse(
    readFileSync(R(tree, 'scenes', id.replace(/-\d+$/, ''), 'grounding.json'), 'utf8'),
  ).scene;
  const facesDir = existsSync(R(tree, `${a}-faces`)) ? `${a}-faces` : `${b}-faces`;
  const { dx, dy } = JSON.parse(readFileSync(R(tree, facesDir, `${id}.json`), 'utf8')).frame;
  const A = await sharp(R(tree, a, file))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const B = await sharp(R(tree, b, file))
    .ensureAlpha()
    .raw()
    .toBuffer();
  const { width: w, height: h } = A.info;
  const inBox = new Uint8Array(w * h);
  for (const f of scene.fixtures.filter((x) => x.kind === 'shower')) {
    const x0 = Math.max(0, Math.floor(f.box[0] * w + dx) - 8),
      y0 = Math.max(0, Math.floor(f.box[1] * h + dy) - 8),
      x1 = Math.min(w - 1, Math.ceil(f.box[2] * w + dx) + 8),
      y1 = Math.min(h - 1, Math.ceil(f.box[3] * h + dy) + 8);
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) inBox[y * w + x] = 1;
  }
  let n = 0;
  for (let i = 0; i < w * h; i++)
    if (!inBox[i] && [0, 1, 2].some((c) => A.data[i * 4 + c] !== B[i * 4 + c])) n++;
  return n;
};
const total = { def: [0, 0], same: [0, 0], changed: 0, changedDark: 0, outside: 0 };
const add = (t, v) => {
  const [a, b] = v.split('/').map(Number);
  t[0] += a;
  t[1] += b;
};
for (const [label, tree] of ALL) {
  const def = await compare(tree, 'refined-s171default', OLD(tree));
  let same = 0,
    n = 0,
    changed = 0,
    changedDark = 0,
    outside = 0;
  for (const f of pngs(R(tree, 'refined-s171paste3'))) {
    if (await eq(R(tree, 'refined-s171paste3', f), R(tree, 'refined-s171default', f))) {
      if (!LIGHT.test(f)) same++;
      if (!LIGHT.test(f)) n++;
      continue;
    }
    changed++;
    if (!LIGHT.test(f)) {
      changedDark++;
      n++;
    }
    outside += await outsideBoxes(tree, f, 'refined-s171default', 'refined-s171paste3');
  }
  console.log(
    label,
    JSON.stringify({
      'default = d51350d': def,
      'not light photo: paste3 = default': `${same}/${n}`,
      'changed by paste3': changed,
      'outside boxes': outside,
    }),
  );
  add(total.def, def);
  add(total.same, `${same}/${n}`);
  total.changed += changed;
  total.changedDark += changedDark;
  total.outside += outside;
}
console.log(
  'total',
  JSON.stringify({
    'default = d51350d': total.def.join('/'),
    'not light photo: paste3 = default': total.same.join('/'),
    'changed by paste3': total.changed,
    'of them not light photo': total.changedDark,
    'outside boxes': total.outside,
  }),
);
for (const mode of KEPT)
  console.log(
    `155-app '${mode}' = d51350d`,
    await compare('hose-3d-20261208/app', `refined-s171${mode}`, `refined-s169${mode}`),
  );
for (const run of ['b', 'c'])
  console.log(
    `171171 default run ${run} = run a`,
    await compare(NEW, `refined-s171default-${run}`, 'refined-s171default'),
  );
console.log('171171 paste3 run b = run a', await compare(NEW, 'refined-s171paste3-b', 'refined-s171paste3'));
