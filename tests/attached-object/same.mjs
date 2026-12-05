// Item 6-a (step 117): are the app's refined answers byte-identical to the D2 trial's?
//   node tests/attached-object/same.mjs <app suffix> <trial suffix> <trial suffix for new answers>
// Saved answers: the 13 trees of tests/cutout-haze-2/sets.mjs; new answers: test-results/attached-object.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { SETS } from '../cutout-haze-2/sets.mjs';

const [app, trial, trialNew] = process.argv.slice(2);
if (!app || !trial || !trialNew) throw new Error('usage: same.mjs <app> <trial> <trial-new>');
const pairs = [];
for (const [tree, rev] of [...SETS.dev, ...SETS.held])
  pairs.push([join(ROOT, 'test-results', ...tree.split('/'), rev), trial]);
for (const tree of ['side', 'big', 'held'])
  pairs.push([join(ROOT, 'test-results', 'attached-object', tree, 'app'), trialNew]);
let same = 0;
const differ = [];
for (const [dir, other] of pairs) {
  const a = join(dir, `refined-${app}`);
  const b = join(dir, `refined-${other}`);
  if (!existsSync(a) || !existsSync(b)) throw new Error(`missing ${a} or ${b}`);
  for (const file of readdirSync(b).filter((f) => f.endsWith('.png'))) {
    const pa = join(a, file);
    if (existsSync(pa) && readFileSync(pa).equals(readFileSync(join(b, file)))) same++;
    else differ.push(`${dir} ${file}`);
  }
}
console.log(JSON.stringify({ same, total: same + differ.length, differ }, null, 1));
