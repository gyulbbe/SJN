// Step 134 (docs/limits-ideas-20261206.md 9절), no AI call: the check sheet of the F9 places where the
// app default (F9 + pst, refined-d134) differs from F9 alone (refined-f133): design | the two, shuffled,
// ½ · 1:1 · ×4 (sheet.mjs). Which is which only in key.json.
//   node tests/limits-ideas/check-sheet-134.mjs   (after check-134.mjs)
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const R = 'C:/dev/SJN-dev/test-results';
const OUT = 'C:/dev/SJN-dev/docs/plans/pictures/limits/check-step-134';
const check = JSON.parse(readFileSync('test-results/limits-ideas/check-134.json', 'utf8'));
const places = check.def.f9
  .filter((r) => r.px > 0)
  .map((r, i) => {
    const [, ...parts] = r.id.split('/');
    const file = parts.pop();
    const tree = `${R}/${parts.join('/')}`;
    return {
      id: `p${String(i + 1).padStart(2, '0')}`,
      design: `${tree}/scenes/${file.replace(/-\d+\.png$/, '')}/capture.png`,
      answers: { f133: `${tree}/refined-f133/${file}`, app: `${tree}/refined-d134/${file}` },
    };
  });
const cfg = join(R, 'limits-ideas', 'check-sheet-134.json');
writeFileSync(cfg, JSON.stringify({ seed: 1341, places }, null, 1));
if (places.length)
  execFileSync(process.execPath, ['tests/limits-ideas/sheet.mjs', cfg, OUT], { stdio: 'inherit' });
console.log(`${places.length} places`);
