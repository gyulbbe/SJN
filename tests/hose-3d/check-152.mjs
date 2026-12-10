// Step 152 (docs/hose-3d-20261208.md 13절), no AI call: each trial switch against the app default, byte for
// byte, per tree. Pictures with no dark-wall shower (L* under 55 in the default's summary, or 45 for grey-45)
// must be equal; the others are counted as changed / same.
//   node tests/hose-3d/check-152.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import { TREES } from '../limits-ideas/trees.mjs';
import { ROOT } from '../side-tile-ai/paths.mjs';

// refine-147.mjs's trees (not imported: it runs refines when loaded).
const HOSE = join(ROOT, 'test-results', 'hose-3d-20261208');
const TREES_147 = [
  join(HOSE, 'app'),
  join(HOSE, 'cf'),
  ...TREES,
  join(ROOT, 'test-results', 'remain-ideas', 'cf', 'app'),
].map((t) => [t]);

const MODES = ['dark-d3', 'dark-d3s', 'grey-45'];
const trees = [
  ...TREES_147.map(([t]) => [t, 'refined-s151default', `refine-${basename(t)}-s151default.json`]),
  ['test-results/hose-3d-20261209/app', 'refined-s150mix-light', 'refine-app-s150mix-light.json'],
  ['test-results/hose-3d-20261210/app', 'refined-app', 'refine-app-app.json'],
];
const total = {};
for (const [tree, ref, sum] of trees) {
  const summaryFile = join(dirname(tree), sum);
  const summary = existsSync(summaryFile) ? JSON.parse(readFileSync(summaryFile, 'utf8')) : {};
  const walls = {};
  for (const [k, v] of Object.entries(summary)) walls[basename(k)] = v.hoses?.walls ?? [];
  for (const mode of MODES) {
    const dir = join(tree, `refined-s152${mode}`);
    const cut = mode === 'grey-45' ? 45 : 0;
    const t = (total[mode] ??= { light: 0, lightSame: 0, dark: 0, darkChanged: 0, missing: 0 });
    for (const f of readdirSync(join(tree, ref)).filter((f) => f.endsWith('.png'))) {
      if (!existsSync(join(dir, f))) {
        t.missing++;
        continue;
      }
      const same = readFileSync(join(tree, ref, f)).equals(readFileSync(join(dir, f)));
      const w = walls[f.replace(/\.png$/, '')] ?? [];
      const dark = w.some((x) => x.wallL < 55 && x.wallL >= cut);
      if (dark) {
        t.dark++;
        if (!same) t.darkChanged++;
      } else {
        t.light++;
        if (same) t.lightSame++;
        else console.log('light changed', mode, tree, f);
      }
    }
  }
}
console.log(JSON.stringify(total, null, 1));
