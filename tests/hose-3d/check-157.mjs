// Step 157 (docs/hose-3d-20261208.md 17절), no AI call: the app default 'rest-light' byte for byte.
//   - new default (refined-s157default) = step 156's trial 'rest-light' on the 155 answers and the 150, 153,
//     155155 and 156156 trees (156156 run three times: s157default, -b, -c);
//   - 'dark-d3s' = 064965c's default, 'mix-light' = 07efd15's default (refine-147.mjs prints 'off' itself).
//   node tests/hose-3d/check-157.mjs
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { TREES } from '../limits-ideas/trees.mjs';
import { ROOT } from '../side-tile-ai/paths.mjs';
const R = (...p) => join(ROOT, 'test-results', ...p);
const H = R('hose-3d-20261208');
const T155 = [join(H, 'app'), join(H, 'cf'), ...TREES, R('remain-ideas', 'cf', 'app')];
const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.png')) : []);
const pairs = [];
for (const t of T155) {
  pairs.push(['155 default=rest-light', t, 'refined-s157default', 'refined-s156rest-light']);
  pairs.push(['155 dark-d3s=064965c', t, 'refined-s157dark-d3s', 'refined-s154default']);
  pairs.push(['155 mix-light=07efd15', t, 'refined-s157mix-light', 'refined-s151default']);
}
pairs.push(['150 default', R('hose-3d-20261209', 'app'), 'refined-s157default', 'refined-s156rest-light']);
pairs.push(['153 default', R('hose-3d-20261210', 'app'), 'refined-s157default', 'refined-s156rest-light']);
pairs.push(['155155 default', R('hose-3d-20261211', 'app'), 'refined-s157default', 'refined-s156rest-light']);
pairs.push([
  '156156 default run1',
  R('hose-3d-20261212', 'app'),
  'refined-s157default',
  'refined-s156rest-light',
]);
pairs.push([
  '156156 default run2',
  R('hose-3d-20261212', 'app'),
  'refined-s157default-b',
  'refined-s156rest-light',
]);
pairs.push([
  '156156 default run3',
  R('hose-3d-20261212', 'app'),
  'refined-s157default-c',
  'refined-s156rest-light',
]);
pairs.push(['150 dark-d3s', R('hose-3d-20261209', 'app'), 'refined-s157dark-d3s', 'refined-s154default']);
pairs.push(['153 dark-d3s', R('hose-3d-20261210', 'app'), 'refined-s157dark-d3s', 'refined-s154default']);
pairs.push(['155155 dark-d3s', R('hose-3d-20261211', 'app'), 'refined-s157dark-d3s', 'refined-s155default']);
pairs.push(['156156 dark-d3s', R('hose-3d-20261212', 'app'), 'refined-s157dark-d3s', 'refined-s156default']);
const tot = {};
for (const [label, t, a, b] of pairs) {
  const fs = pngs(join(t, a));
  const s = (tot[label] ??= { eq: 0, n: 0, diff: [] });
  for (const f of fs) {
    s.n++;
    const B = join(t, b, f);
    if (existsSync(B) && readFileSync(join(t, a, f)).equals(readFileSync(B))) s.eq++;
    else s.diff.push(t.replace(ROOT, '') + '/' + f);
  }
}
for (const [k, v] of Object.entries(tot)) console.log(k, `${v.eq}/${v.n}`, v.diff.slice(0, 10).join(' '));
