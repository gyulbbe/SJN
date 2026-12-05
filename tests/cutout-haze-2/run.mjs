// Item 9-a (step 109): today's refine (tests/side-tile-ai/refine.ts, no AI call) over the saved answers
// of the 11-26 cut-out work (docs/cutout-haze-20261126.md), split into the development set (the trees
// its thresholds were set on) and the held set (only for the last check), with the cut-out verdicts
// collected in test-results/cutout-haze-2/<suffix>/verdicts-<set>.json.
//
//   node tests/cutout-haze-2/run.mjs --suffix b109 [--set dev|held|all] [--tuning '{json}'] [--retry]
import { spawnSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { SETS } from './sets.mjs';

const arg = (name) => {
  const i = process.argv.indexOf(name);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const suffix = arg('--suffix');
if (!suffix) throw new Error('--suffix needed');
const set = arg('--set') ?? 'dev';
const tuning = arg('--tuning');
const only = arg('--only');
const out = join(ROOT, 'test-results', 'cutout-haze-2', suffix);
mkdirSync(out, { recursive: true });
const verdicts = {};
for (const name of set === 'all' ? ['dev', 'held'] : [set]) {
  for (const [tree, rev] of SETS[name]) {
    const args = [
      'tests/run-browser-test.mjs',
      'tests/side-tile-ai/refine.ts',
      '--rev',
      rev,
      '--suffix',
      suffix,
    ];
    if (tuning) args.push('--tuning', tuning);
    if (process.argv.includes('--retry')) args.push('--retry');
    if (only) args.push('--only', only);
    const run = spawnSync(process.execPath, args, {
      cwd: ROOT,
      encoding: 'utf8',
      env: { ...process.env, SIDE_TILE_OUT: join(ROOT, 'test-results', ...tree.split('/')) },
      maxBuffer: 1 << 28,
    });
    writeFileSync(join(out, `log-${name}-${tree.replace(/\//g, '_')}-${rev}.txt`), run.stdout + run.stderr);
    if (run.status !== 0) throw new Error(`${tree} ${rev} failed:\n${run.stderr.slice(-2000)}`);
    for (const line of run.stdout.split('\n')) {
      const m = line.match(/^(\S+) (\S+) (\{.*\})$/);
      if (m && m[1] === rev) verdicts[`${tree}/${rev}/${m[2]}`] = { set: name, ...JSON.parse(m[3]) };
    }
    console.log(tree, rev, 'done');
  }
}
writeFileSync(join(out, `verdicts-${set}.json`), JSON.stringify(verdicts, null, 1));
const failed = Object.entries(verdicts).flatMap(([id, v]) =>
  (v.verdicts ?? [])
    .filter((f) => !f.used || f.retry || f.partial)
    .map(
      (f) =>
        `${id} #${f.fixture} ${f.kind} used ${f.used} iou ${f.iou} ${JSON.stringify(f.rescue ?? {})}` +
        (f.retry ? ` retry ${JSON.stringify(f.retry)}` : '') +
        (f.partial ? ` partial ${JSON.stringify(f.partial)}` : ''),
    ),
);
console.log(`${Object.keys(verdicts).length} answers, ${failed.length} cut-outs failing first (or changed)`);
for (const f of failed) console.log(' ', f);
