// Step 158 (docs/hose-3d-20261208.md 18절), no AI call: the trial `dark2` (G1, the dark wall's second line)
// byte for byte, per picture from its showers (grounding) and their design wall L* (the refine summary):
//   - no dark-wall (L* < 55) standard shower (light-wall and photo showers, none): the same as today's app
//     default (c466bf5, refined-s157default; the new tree's refined-s158default);
//   - every picture that changed: no pixel off its showers' boxes grown 8 px;
//   - today's values stay: the default again (refined-s158default) = c466bf5, 'dark-d3s' = 064965c,
//     'mix-light' = 07efd15 (refine-147.mjs prints 'off' = 8cc9c07 itself).
//   node tests/hose-3d/check-158.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import sharp from 'sharp';
import { TREES } from '../limits-ideas/trees.mjs';
import { ROOT } from '../side-tile-ai/paths.mjs';

const R = (...p) => join(ROOT, 'test-results', ...p);
const HOSE = R('hose-3d-20261208');
const T155 = [join(HOSE, 'app'), join(HOSE, 'cf'), ...TREES, R('remain-ideas', 'cf', 'app')];
// [tree, today's default, label]
const SETS = [
  ...T155.map((t) => [t, 'refined-s157default', '155']),
  [R('hose-3d-20261209', 'app'), 'refined-s157default', '150'],
  [R('hose-3d-20261210', 'app'), 'refined-s157default', '153'],
  [R('hose-3d-20261211', 'app'), 'refined-s157default', '155155'],
  [R('hose-3d-20261212', 'app'), 'refined-s157default', '156156'],
  [R('hose-3d-20261213', 'app'), 'refined-s158default', '158158'],
];
const CAND = 'refined-s158dark2-g1';
const LIGHT = 55;
const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.png')) : []);
const eq = (a, b) => existsSync(a) && existsSync(b) && readFileSync(a).equals(readFileSync(b));
const isPhoto = (s) => s.facing !== undefined || s.sizeMm[2] <= 20;
const showersOf = (tree, id) => {
  const g = join(tree, 'scenes', id.replace(/-\d+$/, ''), 'grounding.json');
  return existsSync(g)
    ? JSON.parse(readFileSync(g, 'utf8')).scene.fixtures.filter((f) => f.kind === 'shower')
    : [];
};
const summaryOf = (tree) => {
  const f = join(dirname(tree), `refine-${basename(tree)}-s158dark2-g1.json`);
  const all = existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : {};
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
  const sum = summaryOf(tree);
  const t = (total[label] ??= { asDefault: [0, 0], dark: 0, changed: 0, outsidePx: 0, odd: [] });
  for (const f of files) {
    const id = f.replace(/\.png$/, '');
    const showers = showersOf(tree, id);
    const walls = sum[id]?.hoses?.walls ?? [];
    const kinds = showers.map((s, k) => (isPhoto(s) ? 'P' : (walls[k]?.wallL ?? 0) >= LIGHT ? 'L' : 'D'));
    const toDefault = eq(join(tree, CAND, f), join(tree, def, f));
    if (!toDefault) {
      t.changed++;
      t.outsidePx += await outside(tree, def, id);
    }
    if (kinds.includes('D')) t.dark++;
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
      'no dark standard = default': `${t.asDefault[0]}/${t.asDefault[1]}`,
      'with a dark standard': t.dark,
      changed: t.changed,
      outsideBoxPx: t.outsidePx,
    }),
    t.odd.length ? t.odd.slice(0, 8) : '',
  );
// Today's values again (refine-147.mjs ... --tag s158): [label, made, kept].
const AGAIN = [
  ['default = c466bf5', 'refined-s158default', 'refined-s157default'],
  ["'dark-d3s' = 064965c", 'refined-s158dark-d3s', 'refined-s154default'],
  ["'mix-light' = 07efd15", 'refined-s158mix-light', 'refined-s151default'],
];
for (const [label, made, kept] of AGAIN) {
  let same = 0,
    n = 0;
  for (const tree of T155)
    for (const f of pngs(join(tree, made))) {
      n++;
      if (eq(join(tree, made, f), join(tree, kept, f))) same++;
    }
  if (n) console.log('155', label, `${same}/${n}`);
}
