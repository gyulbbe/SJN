// Step 162 (docs/hose-3d-20261208.md 22절), no AI call: a `photo-tap` candidate byte for byte against the
// app (main 416f89f, 'photo-dark'), per picture from its showers (grounding) and their design wall L* (the
// app's refine summary):
//   - a picture with no photo shower: the same as the app;
//   - a picture whose photo showers are all on the side the candidate does not touch (light walls for the
//     26 fixes `lN`, dark walls for the 34 fixes `dN`; --side light|dark|both): the same as the app;
//   - every picture that changed: no pixel off its showers' boxes grown 8 px;
//   - today's values again on the 155 answers (refine-147.mjs ... --tag s162): the default = step 161's,
//     'rest-light' = step 161's, 'dark-d3s' / 'mix-light' / 'off' = step 160's;
//   - the test switches again on the 159159 tree (the hose step, --write): photo-dark-p1 / p3 / p4 = 19–20절.
//   Same = the same file or the same decoded pixels.
//   node tests/hose-3d/check-162.mjs --cand refined-s162photo-tap --side both
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import sharp from 'sharp';
import { TREES } from '../limits-ideas/trees.mjs';
import { ROOT } from '../side-tile-ai/paths.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const R = (...p) => join(ROOT, 'test-results', ...p);
const HOSE = R('hose-3d-20261208');
const T155 = [join(HOSE, 'app'), join(HOSE, 'cf'), ...TREES, R('remain-ideas', 'cf', 'app')];
const CAND = arg('cand', 'refined-s162photo-tap');
const SIDE = arg('side', 'both');
// [tree, the app, label, the candidate's folder there]
const SETS = [
  ...T155.map((t) => [t, 'refined-s162default', '155', CAND]),
  [R('hose-3d-20261209', 'app'), 'refined-s161default', '150', `${CAND}-hose`],
  [R('hose-3d-20261210', 'app'), 'refined-s161default', '153', `${CAND}-hose`],
  [R('hose-3d-20261211', 'app'), 'refined-s161default', '155155', `${CAND}-hose`],
  [R('hose-3d-20261212', 'app'), 'refined-s161default', '156156', `${CAND}-hose`],
  [R('hose-3d-20261213', 'app'), 'refined-s161default', '158158', `${CAND}-hose`],
  [R('hose-3d-20261214', 'app'), 'refined-s161default', '159159', `${CAND}-hose`],
  [R('hose-3d-20261215', 'app'), 'refined-s161default-a', '160160', `${CAND}-hose`],
  [R('hose-3d-20261216', 'app'), 'refined-s162default', '162162', CAND],
];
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
const summaryOf = (tree, dir) => {
  const f = join(dirname(tree), `refine-${basename(tree)}-${dir.replace(/^refined-/, '')}.json`);
  const all = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
  return Object.fromEntries(Object.entries(all).map(([k, v]) => [k.split('/').pop(), v]));
};
const frameOf = (tree, app, id) => {
  const f = join(tree, `${app}-faces`, `${id}.json`);
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')).frame : { dx: 0, dy: 0 };
};
const outside = async (tree, app, cand, id) => {
  const [A, B] = await Promise.all(
    [cand, app].map((d) =>
      sharp(join(tree, d, `${id}.png`))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true }),
    ),
  );
  const w = A.info.width,
    h = A.info.height;
  const { dx, dy } = frameOf(tree, app, id);
  const boxes = showersOf(tree, id).map((s) => [
    Math.floor(s.box[0] * w + dx) - 8,
    Math.floor(s.box[1] * h + dy) - 8,
    Math.ceil(s.box[2] * w + dx) + 8,
    Math.ceil(s.box[3] * h + dy) + 8,
  ]);
  let n = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4;
      if (A.data[i] === B.data[i] && A.data[i + 1] === B.data[i + 1] && A.data[i + 2] === B.data[i + 2])
        continue;
      if (!boxes.some(([x0, y0, x1, y1]) => x >= x0 && x <= x1 && y >= y0 && y <= y1)) n++;
    }
  return n;
};
const total = {};
for (const [tree, app, label, cand] of SETS) {
  const files = pngs(join(tree, cand));
  if (!files.length) continue;
  const sum = summaryOf(tree, app);
  const t = (total[label] ??= { same: [0, 0], touched: 0, changed: 0, outsidePx: 0, odd: [] });
  for (const f of files) {
    const id = f.replace(/\.png$/, '');
    const walls = sum[id]?.hoses?.walls ?? [];
    const kinds = showersOf(tree, id).map((s, k) =>
      isPhoto(s) ? ((walls[k]?.wallL ?? 0) >= LIGHT ? 'light' : 'dark') : 'standard',
    );
    const touched = kinds.some((k) => (k === 'light' || k === 'dark') && (SIDE === 'both' || SIDE === k));
    const same = await eq(join(tree, cand, f), join(tree, app, f));
    if (!same) {
      t.changed++;
      t.outsidePx += await outside(tree, app, cand, id);
    }
    if (touched) t.touched++;
    else {
      t.same[1]++;
      if (same) t.same[0]++;
      else t.odd.push(`${id} ${kinds.join(',')}`);
    }
  }
}
for (const [label, t] of Object.entries(total))
  console.log(
    label,
    JSON.stringify({
      'untouched = app': `${t.same[0]}/${t.same[1]}`,
      'with a touched photo shower': t.touched,
      changed: t.changed,
      outsideBoxPx: t.outsidePx,
    }),
    t.odd.length ? t.odd.slice(0, 8) : '',
  );
// Today's values again (refine-147.mjs ... --tag s162): [label, made, kept].
const AGAIN = [
  ["default 'photo-dark' = step 161", 'refined-s162default', 'refined-s161default'],
  ["'rest-light' = step 161", 'refined-s162rest-light', 'refined-s161rest-light'],
  ["'dark-d3s' = step 160", 'refined-s162dark-d3s', 'refined-s160dark-d3s'],
  ["'mix-light' = step 160", 'refined-s162mix-light', 'refined-s160mix-light'],
  ["'off' = step 160", 'refined-s162off', 'refined-s160off'],
];
for (const [label, made, kept] of AGAIN) {
  let same = 0,
    n = 0;
  for (const tree of T155)
    for (const f of pngs(join(tree, made))) {
      n++;
      if (await eq(join(tree, made, f), join(tree, kept, f))) same++;
    }
  if (n) console.log('155', label, `${same}/${n}`);
}
// The test switches again on 159159 (the hose step on the saved inputs).
const T159 = R('hose-3d-20261214', 'app');
for (const [p, kept] of [
  ['p1', 'refined-s159p1'],
  ['p3', 'refined-s159p3'],
  ['p4', 'refined-s160p4'],
]) {
  const made = join(T159, `refined-s162${p}again`);
  const files = pngs(made);
  let same = 0;
  for (const f of files) if (await eq(join(made, f), join(T159, kept, f))) same++;
  if (files.length) console.log('159159', `'photo-dark-${p}' again`, `${same}/${files.length}`);
}
