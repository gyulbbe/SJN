// Item 9-a (step 109): which refined pictures differ between two run.mjs suffixes (decoded RGBA), with
// the changed pixel count, over a set's trees. The app's default (d109) must equal the baseline (b109);
// a candidate must leave every answer whose cut-outs all passed byte for byte as it was.
//   node tests/cutout-haze-2/same.mjs <a> <b> [dev|held|all]
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { SETS } from './sets.mjs';

const [a, b, set = 'dev'] = process.argv.slice(2);
if (!a || !b) throw new Error('two suffixes needed');
const pairs = (set === 'all' ? ['dev', 'held'] : [set]).flatMap((name) => SETS[name]);
const rows = [];
let same = 0;
for (const [tree, rev] of pairs) {
  const root = join(ROOT, 'test-results', ...tree.split('/'), rev);
  const dir = join(root, `refined-${a}`);
  if (!existsSync(dir)) continue;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.png'))) {
    const other = join(root, `refined-${b}`, file);
    if (!existsSync(other)) continue;
    const [x, y] = await Promise.all(
      [join(dir, file), other].map((p) => sharp(p).ensureAlpha().raw().toBuffer()),
    );
    if (x.equals(y)) {
      same++;
      continue;
    }
    let changed = 0;
    for (let i = 0; i < x.length; i += 4)
      if (x[i] !== y[i] || x[i + 1] !== y[i + 1] || x[i + 2] !== y[i + 2]) changed++;
    rows.push({ tree, rev, file, changed });
  }
}
console.log({ same, differ: rows.length });
for (const r of rows) console.log(' ', r.tree, r.rev, r.file, r.changed);
writeFileSync(
  join(ROOT, 'test-results', 'cutout-haze-2', `same-${a}-${b}-${set}.json`),
  JSON.stringify({ same, differ: rows }, null, 1),
);
