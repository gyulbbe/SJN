// Step 145 (docs/remain-ideas-20261207.md 9절), no AI call: the 113 answers of steps 143–144 refined by
// the app with D1n on by default (`refined-s145app`) and with `specks: false` (`refined-s145false`), for
// the byte check against step 144's on / off sets (tests/remain-ideas/refine-144.mjs).
//   node tests/remain-ideas/refine-145.mjs [app|false] [--only <tree part>]
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { TREES } from '../limits-ideas/trees.mjs';
import { ROOT } from '../side-tile-ai/paths.mjs';

const modes = process.argv[2] && !process.argv[2].startsWith('--') ? [process.argv[2]] : ['app', 'false'];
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
      `s145${mode}`,
    ];
    if (mode === 'false') args.push('--tuning', JSON.stringify({ specks: false }));
    execFileSync('node', args, {
      stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, SIDE_TILE_OUT: dirname(tree), EXPORT_PHOTOREAL_ROOT: ROOT },
    });
    console.log(mode, tree.split('test-results')[1], `${Math.round((Date.now() - t0) / 1000)} s`);
  }
// Byte check: app against step 144 on, false against step 144 off.
const pairs = { app: 'refined-s144on', false: 'refined-s144off' };
for (const mode of modes) {
  let same = 0,
    total = 0;
  const diff = [];
  for (const tree of trees) {
    const dir = join(tree, `refined-s145${mode}`);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.png'))) {
      total++;
      if (readFileSync(join(dir, f)).equals(readFileSync(join(tree, pairs[mode], f)))) same++;
      else diff.push(`${tree.split('test-results')[1]}/${f}`);
    }
  }
  console.log(mode, '대', pairs[mode], `바이트 같음 ${same}/${total}`, diff.length ? diff : '');
}
