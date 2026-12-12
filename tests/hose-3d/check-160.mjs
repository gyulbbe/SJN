// Step 160 (docs/hose-3d-20261208.md 20절), no AI call: the chosen `photo-dark` (a dark-wall photo shower's
// lost pieces pasted from the render; step 159's tool with the 160160 tree) byte for byte, per picture from
// its showers (grounding) and their design wall L* (the candidate's refine summary, else the default's):
//   - no dark-wall (L* < 55) photo shower (light-wall showers, dark-wall standard showers, light-wall photo
//     showers, none): the same as today's app default (c466bf5: refined-s157default; the trees made later
//     refined-s158default, refined-s159default, refined-s160default);
//   - every picture that changed: no pixel off its showers' boxes grown 8 px;
//   - today's values again on the 155 answers (refine-147.mjs ... --tag s160): the default = c466bf5,
//     'dark-d3s' = 064965c, 'mix-light' = 07efd15, 'off' = 8cc9c07, 'dark2-g1' = step 158's; and on the
//     159159 tree 'photo-dark-p1' / 'p3' = step 159's (the hose step again: refined-s160p1again, …p3again).
//   Same = the same file or the same decoded pixels. The trees other than the 155 answers get the candidate from the hose step on the saved inputs
//   (time-158.ts --write, the refine's own pixels as its app check shows).
//   node tests/hose-3d/check-160.mjs [--cand refined-s160photo-dark-p3]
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
// [tree, today's default, the summary with the walls, label]
const SETS = [
  ...T155.map((t) => [t, 'refined-s157default', '155']),
  [R('hose-3d-20261209', 'app'), 'refined-s157default', '150'],
  [R('hose-3d-20261210', 'app'), 'refined-s157default', '153'],
  [R('hose-3d-20261211', 'app'), 'refined-s157default', '155155'],
  [R('hose-3d-20261212', 'app'), 'refined-s157default', '156156'],
  [R('hose-3d-20261213', 'app'), 'refined-s158default', '158158'],
  [R('hose-3d-20261214', 'app'), 'refined-s159default', '159159'],
  [R('hose-3d-20261215', 'app'), 'refined-s160default', '160160'],
];
const CAND = arg('cand', 'refined-s160photo-dark-p3');
const LIGHT = 55;
const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.png')) : []);
// The same file, else the same pixels (the hose step on the saved inputs writes its own PNG encoding).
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
// The candidate's own summary (written beside the tree by refine.ts / refine-147.mjs), else the default's
// (the design wall L* does not hang on the hose mode).
const summaryOf = (tree, def) => {
  const at = (dir) => join(dirname(tree), `refine-${basename(tree)}-${dir.replace(/^refined-/, '')}.json`);
  const f = [at(CAND), at(def)].find((p) => existsSync(p));
  const all = f ? JSON.parse(readFileSync(f, 'utf8')) : {};
  return Object.fromEntries(Object.entries(all).map(([k, v]) => [k.split('/').pop(), v]));
};
const frameOf = (tree, id) => {
  const f = join(tree, `${CAND}-faces`, `${id}.json`);
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')).frame : { dx: 0, dy: 0 };
};
const outside = async (tree, def, id) => {
  const [A, B] = await Promise.all(
    [CAND, def].map((d) =>
      sharp(join(tree, d, `${id}.png`))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true }),
    ),
  );
  const w = A.info.width,
    h = A.info.height;
  const { dx, dy } = frameOf(tree, id);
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
for (const [tree, def, label] of SETS) {
  const files = pngs(join(tree, CAND));
  if (!files.length) continue;
  const sum = summaryOf(tree, def);
  const t = (total[label] ??= { asDefault: [0, 0], darkPhoto: 0, changed: 0, outsidePx: 0, odd: [] });
  for (const f of files) {
    const id = f.replace(/\.png$/, '');
    const showers = showersOf(tree, id);
    const walls = sum[id]?.hoses?.walls ?? [];
    const kinds = showers.map(
      (s, k) => ((walls[k]?.wallL ?? 0) >= LIGHT ? 'L' : 'D') + (isPhoto(s) ? 'P' : 'S'),
    );
    const toDefault = await eq(join(tree, CAND, f), join(tree, def, f));
    if (!toDefault) {
      t.changed++;
      t.outsidePx += await outside(tree, def, id);
    }
    if (kinds.includes('DP')) t.darkPhoto++;
    else {
      t.asDefault[1]++;
      if (toDefault) t.asDefault[0]++;
      else t.odd.push(`${id} ${kinds.join('')}`);
    }
  }
}
for (const [label, t] of Object.entries(total))
  console.log(
    label,
    JSON.stringify({
      'no dark photo = default': `${t.asDefault[0]}/${t.asDefault[1]}`,
      'with a dark photo': t.darkPhoto,
      changed: t.changed,
      outsideBoxPx: t.outsidePx,
    }),
    t.odd.length ? t.odd.slice(0, 8) : '',
  );
// Today's values again (refine-147.mjs ... --tag s160): [label, made, kept].
const AGAIN = [
  ['default = c466bf5', 'refined-s160default', 'refined-s157default'],
  ["'dark-d3s' = 064965c", 'refined-s160dark-d3s', 'refined-s154default'],
  ["'mix-light' = 07efd15", 'refined-s160mix-light', 'refined-s151default'],
  ["'off' = 8cc9c07", 'refined-s160off', 'refined-s158off'],
  ["'dark2-g1' = step 158", 'refined-s160dark2-g1', 'refined-s158dark2-g1'],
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
// Step 159's photo-dark again on its own tree (the hose step on the saved inputs, --write).
const T159 = R('hose-3d-20261214', 'app');
for (const p of ['p1', 'p3']) {
  const made = join(T159, `refined-s160${p}again`),
    kept = join(T159, `refined-s159${p}`);
  const files = pngs(made);
  let same = 0;
  for (const f of files) if (await eq(join(made, f), join(kept, f))) same++;
  if (files.length) console.log('159159', `'photo-dark-${p}' = step 159`, `${same}/${files.length}`);
}
