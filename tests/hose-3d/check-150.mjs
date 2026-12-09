// Step 150 (docs/hose-3d-20261208.md 11절), no AI call: tuning.hose 'mix-light' (refined-<tag>mix-light)
// on the 155 saved answers (or the new local tree): each shower's design wall L* around (the refine
// summary's hoses.walls), and the bytes
//   - no shower, or every shower under 55: the same as today's app (ref)
//   - every shower at 55 or more: the same as mix2 (refined-s148mix), where that exists
//   node tests/hose-3d/check-150.mjs [--tag s150] [--tree <dir> --ref refined-app --mix <dir>]
// Output: test-results/hose-3d-20261208/check-<tag>.json (the table), and the counts on stdout.
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { TREES } from '../limits-ideas/trees.mjs';

// The trees of refine-147.mjs (importing it would run it).
const HOSE = join(ROOT, 'test-results', 'hose-3d-20261208');
const TREES_147 = [
  [join(HOSE, 'app'), 'refined-app'],
  [join(HOSE, 'cf'), 'refined-app'],
  ...[...TREES, join(ROOT, 'test-results', 'remain-ideas', 'cf', 'app')].map((t) => [t, 'refined-s145app']),
];

const arg = (name, fallback) =>
  process.argv.includes(`--${name}`) ? process.argv[process.argv.indexOf(`--${name}`) + 1] : fallback;
const TAG = arg('tag', 's150');
const one = arg('tree');
const trees = one ? [[one, arg('ref', 'refined-app')]] : TREES_147;
const mixDir = arg('mix', 'refined-s148mix');
const same = (a, b) => existsSync(a) && existsSync(b) && readFileSync(a).equals(readFileSync(b));
const counts = {
  total: 0,
  noShower: 0,
  noShowerSame: 0,
  dark: 0,
  darkSame: 0,
  light: 0,
  lightMix: 0,
  mixed: 0,
};
const rows = [];
const bad = [];
for (const [tree, ref] of trees) {
  const summaryFile = join(dirname(tree), `refine-${basename(tree)}-${TAG}mix-light.json`);
  const summary = existsSync(summaryFile) ? JSON.parse(readFileSync(summaryFile, 'utf8')) : {};
  const dir = join(tree, `refined-${TAG}mix-light`);
  if (!existsSync(dir)) continue;
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith('.png'))
    .sort()) {
    counts.total++;
    const id = file.replace(/\.png$/, '');
    const entry = Object.entries(summary).find(([k]) => k.endsWith(id))?.[1];
    const walls = entry?.hoses?.walls ?? [];
    const now = join(dir, file);
    const key = `${tree.split('test-results')[1].replace(/\\/g, '/')}/${file}`;
    if (!walls.length) {
      counts.noShower++;
      if (same(now, join(tree, ref, file))) counts.noShowerSame++;
      else bad.push(`샤워 없음 ≠ 앱 ${key}`);
      continue;
    }
    rows.push({ id: key, walls: walls.map((w) => w.wallL), done: walls.map((w) => w.done) });
    if (walls.every((w) => !w.done)) {
      counts.dark++;
      if (same(now, join(tree, ref, file))) counts.darkSame++;
      else bad.push(`55 미만 ≠ 앱 ${key}`);
    } else if (walls.every((w) => w.done)) {
      counts.light++;
      const mix = join(tree, mixDir, file);
      if (!existsSync(mix)) continue;
      if (same(now, mix)) counts.lightMix++;
      else bad.push(`55 이상 ≠ mix2 ${key}`);
    } else counts.mixed++;
  }
}
writeFileSync(
  join(
    ROOT,
    'test-results',
    'hose-3d-20261208',
    `check-${TAG}${one ? '-' + basename(dirname(one)) : ''}.json`,
  ),
  JSON.stringify({ counts, bad, rows }, null, 1),
);
console.log(JSON.stringify(counts), bad.length ? bad : '');
for (const r of rows) console.log(r.id, r.walls.join(','), r.done.map((d) => (d ? 'mix' : '-')).join(','));
