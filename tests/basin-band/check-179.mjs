// Step 179 (docs/basin-band-20261223.md), no AI call: tuning.pasteBoxes in the browser (tests/side-tile-ai/
// refine.ts) on check-178's trees and 179179 (19 trees), the saved answers.
//   --run b1       refined-s179b1; --run default: refined-s179default; --run b, c: the default on 177178 again,
//                  and b1 again (179179), for the runs that must be the same
//   (no --run)     compares: the default = main 03923c3's pictures (refined-s178default; 179179: refined-s179main);
//                  b1 = the same but on the pictures with a paste and a shift
//   node tests/basin-band/check-179.mjs [--run b1|default|again] [--trees 155,…]
//   Several --run with other --trees may go at once.
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { refine, TREES as T176 } from '../hose-3d/check-176.mjs';

const arg = (name) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : '';
};
const only = arg('trees').split(',').filter(Boolean);
const R = (...p) => join(ROOT, 'test-results', ...p);
const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.png')) : []);
const raw = (f) => sharp(f).ensureAlpha().raw().toBuffer();
const eq = async (a, b) =>
  existsSync(a) &&
  existsSync(b) &&
  (readFileSync(a).equals(readFileSync(b)) || (await raw(a)).equals(await raw(b)));
const TREES = [
  ...T176.map(([label, tree]) => [label, tree, 'refined-s178default']),
  ['177177', 'hose-3d-20261225/app', 'refined-s178default'],
  ['177178', 'hose-3d-20261226/app', 'refined-s178default'],
  ['179179', 'hose-3d-20261227/app', 'refined-s179main'],
].filter(([label]) => !only.length || only.includes(label));
const B1 = { pasteBoxes: 'b1' };
const run = arg('run');
if (run === 'b1' || run === 'default')
  for (const [, tree] of TREES) refine(tree, `s179${run}`, run === 'b1' ? B1 : undefined);
if (run === 'again') {
  const tree = 'hose-3d-20261227/app';
  for (const again of ['b', 'c'])
    for (const [name, tuning] of [
      ['default', undefined],
      ['b1', B1],
    ]) {
      refine(tree, `s179${name}-${again}`, tuning);
      const files = pngs(R(tree, `refined-s179${name}`));
      let same = 0;
      for (const f of files)
        if (await eq(R(tree, `refined-s179${name}`, f), R(tree, `refined-s179${name}-${again}`, f))) same++;
      console.log(`179179 ${name} again ${again}: ${same}/${files.length}`);
    }
}
if (!run) {
  const total = { default: [0, 0], stay: [0, 0], changed: 0 };
  for (const [label, tree, app] of TREES) {
    const summary = JSON.parse(
      readFileSync(join(dirname(R(tree)), `refine-${basename(tree)}-${app.slice(8)}.json`), 'utf8'),
    );
    for (const f of pngs(R(tree, app))) {
      const id = f.slice(0, -4);
      if (existsSync(R(tree, 'refined-s179default'))) {
        total.default[1]++;
        if (await eq(R(tree, 'refined-s179default', f), R(tree, app, f))) total.default[0]++;
        else console.log('default differs', label, id);
      }
      const key = Object.keys(summary).find((k) => k.endsWith(`/${id}`));
      const { frame } = JSON.parse(readFileSync(R(tree, `${app}-faces`, `${id}.json`), 'utf8'));
      const same = await eq(R(tree, 'refined-s179b1', f), R(tree, app, f));
      if (summary[key]?.metal?.length && (frame.dx || frame.dy)) {
        if (!same) total.changed++;
        continue;
      }
      total.stay[1]++;
      if (same) total.stay[0]++;
      else console.log('no paste or no shift, but changed', label, id);
    }
  }
  console.log('default', total.default.join('/'), 'stay', total.stay.join('/'), 'b1 changed', total.changed);
}
