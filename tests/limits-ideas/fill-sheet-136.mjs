// Step 136 (docs/limits-ideas-20261206.md 12절), no AI call: the blind sheet of the new answers' side
// holes (step 134, seed 1003) the app fills: product photo | as received · step 134's box fill · the
// app's widened fill, shuffled (sheet.mjs: ½, 1:1 crop around the differences, ×4). Back views are not
// in it. Which is which only in key.json.
//   node tests/limits-ideas/fill-sheet-136.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PREP } from '../sanitary-guides/paths.mjs';

const RUNS = 'test-results/basin-side-20261204/runs/cf';
const OUT = 'docs/plans/pictures/limits/fill-step-136';
const manifest = JSON.parse(readFileSync(join(PREP, 'manifest.json'), 'utf8'));
const rows = JSON.parse(readFileSync('test-results/limits-ideas/hole-fill-136.json', 'utf8')).rows.filter(
  (r) => r.changed && r.answer.endsWith('-1003'),
);
const places = rows.map((r, i) => {
  const [cls, who] = r.answer.split('/');
  return {
    id: `p${String(i + 1).padStart(2, '0')}`,
    design: manifest[cls][who].photo,
    designLabel: '제품 사진',
    answers: {
      received: join(RUNS, `${r.answer}.png`),
      box: join('test-results/limits-ideas/hole-fill', `${r.answer}.png`),
      wide: join('test-results/limits-ideas/hole-fill-136', `${r.answer}.png`),
    },
  };
});
const cfg = 'test-results/limits-ideas/fill-sheet-136.json';
writeFileSync(cfg, JSON.stringify({ seed: 136, places }, null, 1));
execFileSync(process.execPath, ['tests/limits-ideas/sheet.mjs', cfg, OUT], { stdio: 'inherit' });
console.log(`${places.length} places`);
