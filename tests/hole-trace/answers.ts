/** Step 138: the 92 saved N1-family Cloudflare answers (step 133's 71 + step 134's 21). */
import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

export const RUNS = 'test-results/basin-side-20261204/runs/cf';

export function allAnswers(): string[] {
  const answers: string[] = [];
  for (const cls of readdirSync(RUNS))
    for (const set of ['other', 'rep'])
      for (const m of ['N1', 'N1R', 'N1C1', 'N1C2']) {
        const dir = join(RUNS, cls, set, m);
        if (!existsSync(dir)) continue;
        for (const f of readdirSync(dir))
          if (f.endsWith('.png')) answers.push(`${cls}/${set}/${m}/${f.slice(0, -4)}`);
      }
  return answers.sort();
}
