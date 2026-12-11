// Step 155 (docs/hose-3d-20261208.md 15절), no AI call: the trial `rest` (F1 + F3) byte for byte.
//   - Today's values reproduced: refined-s155dark-d3s = 064965c (s154default), s155mix-light = 07efd15
//     (s151default), s155off = 8cc9c07 (refined-app / refined-s145app), on the 155 answers; dark-d3s also on
//     the 150 and 153 trees.
//   - `rest` against today's default: a picture with no shower is the same; changed pictures are counted per
//     fix (rest-f1 / rest-f3 against the default where those were refined, else by the shower's kind), and no pixel changes outside a
//     shower's box grown 8 px (the tiles' joints and pattern stay).
//   node tests/hose-3d/check-155.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import sharp from 'sharp';
import { TREES } from '../limits-ideas/trees.mjs';
import { ROOT } from '../side-tile-ai/paths.mjs';

const HOSE = join(ROOT, 'test-results', 'hose-3d-20261208');
const T155 = [
  join(HOSE, 'app'),
  join(HOSE, 'cf'),
  ...TREES,
  join(ROOT, 'test-results', 'remain-ideas', 'cf', 'app'),
];
const OLD_OFF = (t) => (t.startsWith(HOSE) ? 'refined-app' : 'refined-s145app');
const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.png')) : []);
const eq = (a, b) => existsSync(a) && existsSync(b) && readFileSync(a).equals(readFileSync(b));
const count = (label, pairs) => {
  let same = 0;
  const diff = [];
  for (const [a, b] of pairs) {
    if (eq(a, b)) same++;
    else diff.push(basename(a));
  }
  console.log(label, `${same}/${pairs.length}`, diff.length ? diff.slice(0, 6) : '');
};
const pairsOf = (trees, a, b) =>
  trees.flatMap((t) => pngs(join(t, a)).map((f) => [join(t, a, f), join(t, b, f)]));

count('155 dark-d3s = 064965c', pairsOf(T155, 'refined-s155dark-d3s', 'refined-s154default'));
count('155 mix-light = 07efd15', pairsOf(T155, 'refined-s155mix-light', 'refined-s151default'));
count(
  '155 off = 8cc9c07',
  T155.flatMap((t) =>
    pngs(join(t, 'refined-s155off')).map((f) => [join(t, 'refined-s155off', f), join(t, OLD_OFF(t), f)]),
  ),
);
const T150 = join(ROOT, 'test-results', 'hose-3d-20261209', 'app');
const T153 = join(ROOT, 'test-results', 'hose-3d-20261210', 'app');
const TNEW = join(ROOT, 'test-results', 'hose-3d-20261211', 'app');
count('150/153 dark-d3s = 064965c', pairsOf([T150, T153], 'refined-s155dark-d3s', 'refined-s154default'));

// rest against the default, per tree: no shower → same; changed per fix; nothing outside the boxes.
const showersOf = (tree, id) => {
  const sd = join(tree, 'scenes', id.replace(/-\d+$/, ''));
  const g = join(sd, 'grounding.json');
  return existsSync(g)
    ? JSON.parse(readFileSync(g, 'utf8')).scene.fixtures.filter((f) => f.kind === 'shower')
    : [];
};
const frameOf = (tree, dir, id) => {
  const f = join(tree, `${dir}-faces`, `${id}.json`);
  return existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')).frame : { dx: 0, dy: 0 };
};
const outside = async (tree, a, b, id) => {
  const [A, B] = await Promise.all(
    [a, b].map((d) =>
      sharp(join(tree, d, `${id}.png`))
        .ensureAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true }),
    ),
  );
  const w = A.info.width,
    h = A.info.height;
  const { dx, dy } = frameOf(tree, a, id);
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
const restTrees = [
  ...T155.map((t) => [t, 'refined-s154default']),
  [T150, 'refined-s154default'],
  [T153, 'refined-s154default'],
  [TNEW, 'refined-s155default'],
];
for (const [tree, def] of restTrees) {
  let noShower = 0,
    noShowerSame = 0,
    changed = 0,
    f1 = 0,
    f3 = 0,
    out = 0;
  for (const f of pngs(join(tree, 'refined-s155rest'))) {
    const id = f.replace(/\.png$/, '');
    const same = eq(join(tree, 'refined-s155rest', f), join(tree, def, f));
    if (!showersOf(tree, id).length) {
      noShower++;
      if (same) noShowerSame++;
      continue;
    }
    if (same) continue;
    changed++;
    // Per fix: from rest-f1 / rest-f3 where refined, else by the shower (a photo product's is F3's).
    if (existsSync(join(tree, 'refined-s155rest-f1'))) {
      if (!eq(join(tree, 'refined-s155rest-f1', f), join(tree, def, f))) f1++;
      if (!eq(join(tree, 'refined-s155rest-f3', f), join(tree, def, f))) f3++;
    } else if (showersOf(tree, id).some((s) => s.facing !== undefined || s.sizeMm[2] <= 20)) f3++;
    else f1++;
    out += await outside(tree, 'refined-s155rest', def, id);
  }
  console.log(
    tree.split('test-results')[1],
    JSON.stringify({ noShower: `${noShowerSame}/${noShower}`, changed, f1, f3, outsideBoxPx: out }),
  );
}
