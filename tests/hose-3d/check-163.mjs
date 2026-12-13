// Step 163 (docs/hose-3d-20261208.md 23절), no AI call: the app default 'photo-tap' byte for byte after the
// change, on the saved answers (tmp run: refine-147.mjs default|photo-dark --tag s163 on the 155, rest-light /
// dark-d3s / mix-light / off --only hose-3d-20261208/app; refine.ts --suffix s163default on the hose trees,
// three times on 162162 with 'photo-dark' beside; charcoal three times):
//   - the new default = step 162's 'photo-tap' (refined-s162photo-tap on the 155 and 162162, the hose step's
//     refined-s162photo-tap-hose on the other trees; a picture the hose step skipped = the app);
//   - a picture with no photo shower = the 416f89f default ('photo-dark', refined-s161default);
//   - hose 'photo-dark' = the 416f89f default; 'rest-light' = step 161's; 'dark-d3s' / 'mix-light' / 'off' =
//     step 160's (one tree);
//   - 162162 three runs the same, charcoal (no shower) three runs = 416f89f.
//   Same = the same file or the same decoded pixels.
//   node tests/hose-3d/check-163.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { TREES } from '../limits-ideas/trees.mjs';
import { ROOT } from '../side-tile-ai/paths.mjs';

const R = (...p) => join(ROOT, 'test-results', ...p);
const HOSE = R('hose-3d-20261208');
const T155 = [join(HOSE, 'app'), join(HOSE, 'cf'), ...TREES, R('remain-ideas', 'cf', 'app')];
const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.png')) : []);
const raw = (f) => sharp(f).ensureAlpha().raw().toBuffer();
const eq = async (a, b) =>
  existsSync(a) &&
  existsSync(b) &&
  (readFileSync(a).equals(readFileSync(b)) || (await raw(a)).equals(await raw(b)));
const isPhoto = (s) => s.facing !== undefined || s.sizeMm[2] <= 20;
const hasPhoto = (tree, id) => {
  const g = join(tree, 'scenes', id.replace(/-\d+$/, ''), 'grounding.json');
  return existsSync(g)
    ? JSON.parse(readFileSync(g, 'utf8')).scene.fixtures.some((f) => f.kind === 'shower' && isPhoto(f))
    : false;
};
const line = (label, o) => console.log(label, JSON.stringify(o));
// [label, tree, the new default, step 162's photo-tap, the 416f89f default]
const SETS = [
  ...T155.map((t) => ['155', t, 'refined-s163default', 'refined-s162photo-tap', 'refined-s161default']),
  ...[
    ['150', 'hose-3d-20261209', 'refined-s161default'],
    ['153', 'hose-3d-20261210', 'refined-s161default'],
    ['155155', 'hose-3d-20261211', 'refined-s161default'],
    ['156156', 'hose-3d-20261212', 'refined-s161default'],
    ['158158', 'hose-3d-20261213', 'refined-s161default'],
    ['159159', 'hose-3d-20261214', 'refined-s161default'],
    ['160160', 'hose-3d-20261215', 'refined-s161default-a'],
  ].map(([label, t, app]) => [label, R(t, 'app'), 'refined-s163default', 'refined-s162photo-tap-hose', app]),
  [
    '162162',
    R('hose-3d-20261216', 'app'),
    'refined-s163default-a',
    'refined-s162photo-tap',
    'refined-s162default',
  ],
];
const total = {};
for (const [label, tree, made, tap, app] of SETS) {
  const t = (total[label] ??= { tap: [0, 0], noPhoto: [0, 0], photo: 0, odd: [] });
  for (const f of pngs(join(tree, made))) {
    const id = f.replace(/\.png$/, '');
    // The hose step skips a picture with no shower: there step 162's photo-tap is the app.
    const want = existsSync(join(tree, tap, f)) ? join(tree, tap, f) : join(tree, app, f);
    t.tap[1]++;
    if (await eq(join(tree, made, f), want)) t.tap[0]++;
    else t.odd.push(`${id} ≠ photo-tap`);
    if (hasPhoto(tree, id)) t.photo++;
    else {
      t.noPhoto[1]++;
      if (await eq(join(tree, made, f), join(tree, app, f))) t.noPhoto[0]++;
      else t.odd.push(`${id} ≠ 416f89f`);
    }
  }
}
for (const [label, t] of Object.entries(total))
  line(label, {
    'new default = photo-tap (162)': `${t.tap[0]}/${t.tap[1]}`,
    'no photo shower = 416f89f': `${t.noPhoto[0]}/${t.noPhoto[1]}`,
    'with a photo shower': t.photo,
    odd: t.odd.slice(0, 6),
  });
// Kept values: [label, trees, made, kept].
const APP155 = [join(HOSE, 'app')];
for (const [label, trees, made, kept] of [
  ["155 'photo-dark' = 416f89f default", T155, 'refined-s163photo-dark', 'refined-s161default'],
  ["155-app 'rest-light' = step 161", APP155, 'refined-s163rest-light', 'refined-s161rest-light'],
  ["155-app 'dark-d3s' = step 160", APP155, 'refined-s163dark-d3s', 'refined-s160dark-d3s'],
  ["155-app 'mix-light' = step 160", APP155, 'refined-s163mix-light', 'refined-s160mix-light'],
  ["155-app 'off' = step 160", APP155, 'refined-s163off', 'refined-s160off'],
]) {
  let same = 0,
    n = 0;
  for (const tree of trees)
    for (const f of pngs(join(tree, made))) {
      n++;
      if (await eq(join(tree, made, f), join(tree, kept, f))) same++;
    }
  line(label, `${same}/${n}`);
}
// 162162 three times each, and 'photo-dark' = the 416f89f default there.
const T162 = R('hose-3d-20261216', 'app');
for (const [label, a, others] of [
  [
    '162162 new default a = b = c',
    'refined-s163default-a',
    ['refined-s163default-b', 'refined-s163default-c'],
  ],
  ["162162 'photo-dark' a = b = c", 'refined-s163pd-a', ['refined-s163pd-b', 'refined-s163pd-c']],
  ["162162 'photo-dark' = 416f89f default", 'refined-s163pd-a', ['refined-s162default']],
]) {
  let same = 0,
    n = 0;
  for (const f of pngs(join(T162, a))) {
    n++;
    let all = true;
    for (const o of others) if (!(await eq(join(T162, a, f), join(T162, o, f)))) all = false;
    if (all) same++;
  }
  line(label, `${same}/${n}`);
}
// charcoal (no shower): three runs of the new default and of 'photo-dark' = the 416f89f default.
const TC = R('charcoal-20261205', 'app');
for (const m of ['default', 'photo-dark']) {
  let same = 0,
    n = 0;
  for (const r of ['a', 'b', 'c'])
    for (const f of pngs(join(TC, `refined-s163${r}${m}`))) {
      n++;
      if (await eq(join(TC, `refined-s163${r}${m}`, f), join(TC, 'refined-s161default', f))) same++;
    }
  line(`charcoal ${m} ×3 = 416f89f`, `${same}/${n}`);
}
