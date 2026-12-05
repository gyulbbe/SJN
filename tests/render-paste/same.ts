/**
 * Open issue 2-d, step 124 (docs/render-paste-20261205.md 4절): the saved answers (tests/cutout-haze-2
 * sets, 87, and basin-photo/app, 16) refined with `suffix` against today's (`refined-<base>`, default r122):
 * which differ by a byte, and whether they are all answers C2 put back (cause.ts RESHAPED).
 *
 *   npx tsx tests/render-paste/same.ts <suffix> [base]
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { SETS } from '../cutout-haze-2/sets.mjs';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { RESHAPED } from './cause';

const [suffix, base = 'r122'] = process.argv.slice(2);
if (!suffix) throw new Error('usage: same.ts <suffix> [base]');
const trees = [...SETS.dev, ...SETS.held, ['basin-photo', 'app']].map(([tree, rev]) =>
  join(ROOT as string, 'test-results', ...tree.split('/'), rev),
);
const reshaped = new Set(RESHAPED.map(([tree, id]) => `${tree}/${id}`));
let total = 0;
const differ: string[] = [];
const missing: string[] = [];
for (const root of trees) {
  const name = root.replace(/\\/g, '/').split('/test-results/')[1];
  for (const file of readdirSync(join(root, `refined-${base}`)).filter((f) => f.endsWith('.png'))) {
    total++;
    const id = `${name}/${file.replace(/\.png$/, '')}`;
    const other = join(root, `refined-${suffix}`, file);
    if (!existsSync(other)) missing.push(id);
    else if (!readFileSync(join(root, `refined-${base}`, file)).equals(readFileSync(other))) differ.push(id);
  }
}
const outside = differ.filter((id) => !reshaped.has(id));
console.log(
  `${suffix} vs ${base}: ${total} answers, ${differ.length} differ (${differ.length - outside.length} put back by C2), ${outside.length} others differ, ${missing.length} missing`,
);
for (const id of [...outside, ...missing]) console.log('  ', id);
