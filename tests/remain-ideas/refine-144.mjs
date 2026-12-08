// Step 144 (docs/remain-ideas-20261207.md 8절), no AI call: the 113 answers of step 143 (tests/limits-
// ideas/trees.mjs 105 + remain-ideas/cf/app 8) refined again by the app path (tests/side-tile-ai/refine.ts,
// REFINE_STAGES=1 for the outline) with the D1n switch off (`refined-s144off`) and on
// (`refined-s144on`, tuning { specks: { dark: 15 } }).
//   node tests/remain-ideas/refine-144.mjs [off|on] [--only <tree part>]
import { execFileSync } from 'node:child_process';
import { basename, dirname, join } from 'node:path';
import { TREES } from '../limits-ideas/trees.mjs';
import { ROOT } from '../side-tile-ai/paths.mjs';

const modes = process.argv[2] ? [process.argv[2]] : ['off', 'on'];
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const trees = [...TREES, join(ROOT, 'test-results', 'remain-ideas', 'cf', 'app')].filter(
  (t) => !only || t.replace(/\\/g, '/').includes(only),
);
for (const mode of modes)
  for (const tree of trees) {
    const t0 = Date.now();
    const args = [
      'tests/run-browser-test.mjs',
      'tests/side-tile-ai/refine.ts',
      '--rev',
      basename(tree),
      '--suffix',
      `s144${mode}`,
    ];
    if (mode === 'on') args.push('--tuning', JSON.stringify({ specks: { dark: 15 } }));
    execFileSync('node', args, {
      stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, SIDE_TILE_OUT: dirname(tree), REFINE_STAGES: '1', EXPORT_PHOTOREAL_ROOT: ROOT },
    });
    console.log(mode, tree.split('test-results')[1], `${Math.round((Date.now() - t0) / 1000)} s`);
  }
