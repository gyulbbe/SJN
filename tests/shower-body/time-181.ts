/**
 * Step 181 (docs/shower-body-20261223.md 5.3), no AI call: the hose step's own time, 'paste5' against 'body4' in
 * turn (3 times each, the order swapped every time) on 181181's 24 answers; per picture the medians. Run it with
 * nothing else running. npx tsx tests/shower-body/time-181.ts
 */
import { join } from 'node:path';
import { finishHoses } from '../../src/lib/ai-export/hose-finish';
import { answers, median, readScene, rgba } from './scene-181';

const diffs: [string, number, number][] = [];
for (const { root, file, id } of answers(['181181'])) {
  const s = (await readScene(root, id, 'refined-s181main'))!;
  const shown = await rgba(join(root, 'refined-s181off', file));
  const ms: Record<string, number[]> = { paste5: [], body4: [] };
  for (let run = 0; run < 3; run++)
    for (const mode of run % 2 ? (['body4', 'paste5'] as const) : (['paste5', 'body4'] as const)) {
      const t0 = performance.now();
      finishHoses({ ...s, shown, mode });
      ms[mode].push(performance.now() - t0);
    }
  diffs.push([id, median(ms.paste5), median(ms.body4) - median(ms.paste5)]);
}
diffs.sort((a, b) => a[2] - b[2]);
for (const [id, base, d] of diffs) console.log(id, Math.round(base), `+${Math.round(d)} ms`);
console.log('median', Math.round(median(diffs.map((d) => d[2]))), 'max', Math.round(diffs.at(-1)![2]));
