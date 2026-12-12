// Step 161 (docs/hose-3d-20261208.md 21절), no AI call: the app default 'photo-dark' (rest-light plus P3 on
// a dark-wall photo shower) byte for byte after the change, on the saved answers (tmp run: refine-147.mjs
// default / rest-light --tag s161 on the 155 answers; refine.ts --suffix s161default on the six hose trees,
// s161default-a/-b/-c and s161rl-a/-b/-c on 160160; the hose step time-158.ts --mode photo-dark --write
// refined-s161hose on the seven hose trees):
//   - the new default = step 160's P3 (refined-s160photo-dark-p3: refine-147 on the 155, the hose step on
//     the others; on 160160 also the refine's refined-s160p3);
//   - with no dark-wall (L* < 55) photo shower, the new default = c466bf5's default (rest-light);
//   - hose: 'rest-light' = c466bf5's default (refined-s157default; 160160: refined-s160default);
//   - the new default three times on 160160: the same each time; the hose step's pictures = the refine's;
//   - whole refine time (refineMs in the summaries), median of 3, new default vs rest-light, for a dark photo
//     picture, a light-wall shower picture (160160) and a picture with no shower (charcoal).
//   Same = the same file or the same decoded pixels.
//   node tests/hose-3d/check-161.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import sharp from 'sharp';
import { TREES } from '../limits-ideas/trees.mjs';
import { ROOT } from '../side-tile-ai/paths.mjs';

const R = (...p) => join(ROOT, 'test-results', ...p);
const HOSE = R('hose-3d-20261208');
const T155 = [join(HOSE, 'app'), join(HOSE, 'cf'), ...TREES, R('remain-ideas', 'cf', 'app')];
const T160 = R('hose-3d-20261215', 'app');
// [tree, the new default, c466bf5's default (the trees made later: their app default before 161), label]
const SETS = [
  ...T155.map((t) => [t, 'refined-s161default', 'refined-s157default', '155']),
  [R('hose-3d-20261209', 'app'), 'refined-s161default', 'refined-s157default', '150'],
  [R('hose-3d-20261210', 'app'), 'refined-s161default', 'refined-s157default', '153'],
  [R('hose-3d-20261211', 'app'), 'refined-s161default', 'refined-s157default', '155155'],
  [R('hose-3d-20261212', 'app'), 'refined-s161default', 'refined-s157default', '156156'],
  [R('hose-3d-20261213', 'app'), 'refined-s161default', 'refined-s158default', '158158'],
  [R('hose-3d-20261214', 'app'), 'refined-s161default', 'refined-s159default', '159159'],
  [T160, 'refined-s161default-a', 'refined-s160default', '160160'],
];
const P3 = 'refined-s160photo-dark-p3';
const LIGHT = 55;
const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.png')) : []);
const raw = (f) => sharp(f).ensureAlpha().raw().toBuffer();
const eq = async (a, b) =>
  existsSync(a) &&
  existsSync(b) &&
  (readFileSync(a).equals(readFileSync(b)) || (await raw(a)).equals(await raw(b)));
const isPhoto = (s) => s.facing !== undefined || s.sizeMm[2] <= 20;
const showersOf = (tree, id) => {
  const g = join(tree, 'scenes', id.replace(/-\d+$/, ''), 'grounding.json');
  return existsSync(g)
    ? JSON.parse(readFileSync(g, 'utf8')).scene.fixtures.filter((f) => f.kind === 'shower')
    : [];
};
const summary = (tree, dir) => {
  const f = join(dirname(tree), `refine-${basename(tree)}-${dir.replace(/^refined-/, '')}.json`);
  const all = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
  return Object.fromEntries(Object.entries(all).map(([k, v]) => [k.split('/').pop(), v]));
};
const count = async (tree, a, b, filter = () => true) => {
  let same = 0,
    n = 0;
  for (const f of pngs(join(tree, a)).filter(filter)) {
    n++;
    if (await eq(join(tree, a, f), join(tree, b, f))) same++;
  }
  return [same, n];
};
const add = (o, k, [s, n]) => {
  o[k] ??= [0, 0];
  o[k][0] += s;
  o[k][1] += n;
};
const show = (o) => Object.fromEntries(Object.entries(o).map(([k, [s, n]]) => [k, `${s}/${n}`]));

const byLabel = {};
for (const [tree, made, def, label] of SETS) {
  const t = (byLabel[label] ??= {});
  const sum = { ...summary(tree, def), ...summary(tree, made) };
  const darkPhoto = (f) => {
    const id = f.replace(/\.png$/, '');
    const walls = sum[id]?.hoses?.walls ?? [];
    return showersOf(tree, id).some((s, k) => isPhoto(s) && (walls[k]?.wallL ?? 100) < LIGHT);
  };
  add(t, '= P3 (step 160)', await count(tree, made, P3));
  add(t, 'no dark photo = c466bf5 default', await count(tree, made, def, (f) => !darkPhoto(f)));
  add(t, 'dark photo pictures', [0, pngs(join(tree, made)).filter(darkPhoto).length]);
  if (label === '155') add(t, "'rest-light' = c466bf5", await count(tree, 'refined-s161rest-light', def));
  else add(t, 'hose step = refine', await count(tree, 'refined-s161hose', made));
}
for (const [label, o] of Object.entries(byLabel)) console.log(label, JSON.stringify(show(o)));

const runs = ['a', 'b', 'c'];
console.log(
  '160160 = refine P3 (refined-s160p3)',
  (await count(T160, 'refined-s161default-a', 'refined-s160p3')).join('/'),
);
for (const r of ['b', 'c'])
  console.log(
    `160160 default-a = default-${r}`,
    (await count(T160, 'refined-s161default-a', `refined-s161default-${r}`)).join('/'),
  );
for (const r of runs)
  console.log(
    `160160 rest-light-${r} = 160 default`,
    (await count(T160, `refined-s161rl-${r}`, 'refined-s160default')).join('/'),
  );
const CH = R('charcoal-20261205', 'app');
for (const r of runs)
  for (const m of ['default', 'rest-light'])
    console.log(
      `charcoal ${m}-${r} = c466bf5`,
      (await count(CH, `refined-s161${r}${m}`, 'refined-s157default')).join('/'),
    );

// Whole refine times.
const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
const ms = (tree, dirs, id) => dirs.map((d) => summary(tree, d)[id]?.refineMs);
const TIMES = [
  ['dark photo', T160, 'photo-black-left-basin-160160', 's161default-', 's161rl-', true],
  ['light-wall shower', T160, 'photo-white-back-toilet-160160', 's161default-', 's161rl-', true],
  ['no shower', CH, 'charcoal-0-424242', 'default', 'rest-light', false],
];
for (const [what, tree, id, newDir, oldDir, suffix] of TIMES) {
  const dirs = (k) => runs.map((r) => (suffix ? `refined-${k}${r}` : `refined-s161${r}${k}`));
  const a = ms(tree, dirs(newDir), id),
    b = ms(tree, dirs(oldDir), id);
  console.log(
    'time',
    what,
    id,
    JSON.stringify({ photoDark: a, restLight: b, median: [med(a), med(b)], diff: med(a) - med(b) }),
  );
}
