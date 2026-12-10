// Step 147 (docs/hose-3d-20261208.md 8절), no AI call: every saved answer refined by the app path with
// tuning.hose 'off' | 'band' | 'mix' (refined-s147<mode>), then the byte check of 'off' against today's app
// (refined-app of the hose trees, refined-s145app of the 113 answers of steps 143–145).
//   node tests/hose-3d/refine-147.mjs [off|band|mix|mix-light|default] [--only <tree part>] [--tag s148]
// --tag: the folder and summary prefix (step 148 reruns off and mix as refined-s148<mode>).
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { TREES } from '../limits-ideas/trees.mjs';
import { ROOT } from '../side-tile-ai/paths.mjs';

const modes =
  process.argv[2] && !process.argv[2].startsWith('--') ? [process.argv[2]] : ['off', 'band', 'mix'];
const only = process.argv.includes('--only') ? process.argv[process.argv.indexOf('--only') + 1] : null;
const TAG = process.argv.includes('--tag') ? process.argv[process.argv.indexOf('--tag') + 1] : 's147';
const HOSE = join(ROOT, 'test-results', 'hose-3d-20261208');
export const TREES_147 = [
  [join(HOSE, 'app'), 'refined-app'],
  [join(HOSE, 'cf'), 'refined-app'],
  ...[...TREES, join(ROOT, 'test-results', 'remain-ideas', 'cf', 'app')].map((t) => [t, 'refined-s145app']),
].filter(([t]) => !only || t.replace(/\\/g, '/').includes(only));
for (const mode of modes)
  for (const [tree] of TREES_147) {
    const t0 = Date.now();
    // refine.ts writes refine-<rev>.json beside the tree: keep the one there, save this run's as -s147<mode>.
    const summary = join(dirname(tree), `refine-${basename(tree)}.json`);
    const kept = existsSync(summary) ? `${summary}.keep` : null;
    if (kept) copyFileSync(summary, kept);
    execFileSync(
      'node',
      [
        'tests/run-browser-test.mjs',
        'tests/side-tile-ai/refine.ts',
        '--rev',
        basename(tree),
        '--suffix',
        `${TAG}${mode}`,
        // 'default' (step 151): no tuning, the app as it is.
        ...(mode === 'default' ? [] : ['--tuning', JSON.stringify({ hose: mode })]),
      ],
      {
        stdio: ['ignore', 'ignore', 'inherit'],
        env: {
          ...process.env,
          SIDE_TILE_OUT: dirname(tree),
          EXPORT_PHOTOREAL_ROOT: ROOT,
          REFINE_STAGES: '1',
        },
      },
    );
    renameSync(summary, summary.replace(/\.json$/, `-${TAG}${mode}.json`));
    if (kept) renameSync(kept, summary);
    console.log(mode, tree.split('test-results')[1], `${Math.round((Date.now() - t0) / 1000)} s`);
  }
// Byte check: off against today's app.
if (modes.includes('off')) {
  let same = 0,
    total = 0;
  const diff = [];
  for (const [tree, ref] of TREES_147) {
    const dir = join(tree, `refined-${TAG}off`);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir).filter((n) => n.endsWith('.png'))) {
      total++;
      if (readFileSync(join(dir, f)).equals(readFileSync(join(tree, ref, f)))) same++;
      else diff.push(`${tree.split('test-results')[1]}/${f}`);
    }
  }
  console.log('off 대 지금 앱', `바이트 같음 ${same}/${total}`, diff.length ? diff : '');
}
