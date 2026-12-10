// Step 154 (docs/hose-3d-20261208.md 14절), no AI call: the new app default ('dark-d3s') byte for byte.
//   155 answers: refined-s154default = refined-s152dark-d3s, and = refined-s151default (07efd15) where no
//   shower stands on a wall under L* 55; refined-s154mix-light = refined-s151default.
//   150 tree: refined-s154default = refined-s152dark-d3s; refined-s154mix-light = refined-s150mix-light.
//   New tree (21): refined-s154default = refined-s152dark-d3s; refined-s154mix-light = refined-app (07efd15).
//   node tests/hose-3d/check-154.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { TREES } from '../limits-ideas/trees.mjs';
import { ROOT } from '../side-tile-ai/paths.mjs';

const HOSE = join(ROOT, 'test-results', 'hose-3d-20261208');
const T155 = [
  join(HOSE, 'app'),
  join(HOSE, 'cf'),
  ...TREES,
  join(ROOT, 'test-results', 'remain-ideas', 'cf', 'app'),
];
const pngs = (d) => readdirSync(d).filter((f) => f.endsWith('.png'));
const eq = (a, b) => existsSync(b) && readFileSync(a).equals(readFileSync(b));
const walls = (tree, sum) => {
  const f = join(dirname(tree), sum);
  const out = {};
  if (existsSync(f))
    for (const [k, v] of Object.entries(JSON.parse(readFileSync(f, 'utf8'))))
      out[basename(k)] = v.hoses?.walls ?? [];
  return out;
};
const count = (label, pairs) => {
  let same = 0;
  const diff = [];
  for (const [a, b] of pairs) {
    if (eq(a, b)) same++;
    else diff.push(a);
  }
  console.log(label, `${same}/${pairs.length}`, diff.length ? diff.slice(0, 5) : '');
};
const all = (trees, ref, cand) =>
  trees.flatMap((t) => pngs(join(t, cand)).map((f) => [join(t, cand, f), join(t, ref, f)]));

count('155 default = s152dark-d3s', all(T155, 'refined-s152dark-d3s', 'refined-s154default'));
count('155 mix-light = s151default (07efd15)', all(T155, 'refined-s151default', 'refined-s154mix-light'));
const light = [],
  dark = [];
for (const t of T155) {
  const w = walls(t, `refine-${basename(t)}-s151default.json`);
  for (const f of pngs(join(t, 'refined-s154default'))) {
    const isDark = (w[f.replace(/\.png$/, '')] ?? []).some((x) => x.wallL < 55);
    (isDark ? dark : light).push([join(t, 'refined-s154default', f), join(t, 'refined-s151default', f)]);
  }
}
count('155 light/no shower: default = 07efd15', light);
count('155 dark walls: default = 07efd15 (expect changed)', dark);
const t150 = join(ROOT, 'test-results', 'hose-3d-20261209', 'app');
count('150 default = s152dark-d3s', all([t150], 'refined-s152dark-d3s', 'refined-s154default'));
count('150 mix-light = s150mix-light', all([t150], 'refined-s150mix-light', 'refined-s154mix-light'));
const t153 = join(ROOT, 'test-results', 'hose-3d-20261210', 'app');
count('new default = s152dark-d3s (153 D3s)', all([t153], 'refined-s152dark-d3s', 'refined-s154default'));
count('new mix-light = refined-app (07efd15)', all([t153], 'refined-app', 'refined-s154mix-light'));
// Light walls and no shower in the 150 tree and the new tree: default = 07efd15.
for (const [t, ref, sum] of [
  [t150, 'refined-s150mix-light', 'refine-app-s150mix-light.json'],
  [t153, 'refined-app', 'refine-app-app.json'],
]) {
  const w = walls(t, sum);
  const l = [],
    d = [];
  for (const f of pngs(join(t, 'refined-s154default')))
    ((w[f.replace(/\.png$/, '')] ?? []).some((x) => x.wallL < 55) ? d : l).push([
      join(t, 'refined-s154default', f),
      join(t, ref, f),
    ]);
  count(`${basename(dirname(t))} light/no shower: default = 07efd15`, l);
  count(`${basename(dirname(t))} dark walls: default = 07efd15 (expect changed)`, d);
}
