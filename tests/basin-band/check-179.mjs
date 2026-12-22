// Step 179 (docs/basin-band-20261223.md), no AI call: tuning.pasteBoxes in the browser (tests/side-tile-ai/
// refine.ts) on check-178's trees and 179179 (20 trees), the saved answers.
//   --run b1       refined-s179b1; --run default: refined-s179default; --run again: both twice more on 179179
//                  (the same each time); --run time: both in turn, five rounds (alone)
//   (no --run)     compares: the default = main 03923c3's pictures (refined-s178default; 179179: refined-s179main);
//                  b1 = the same but on the pictures with a paste and a shift
//   node tests/basin-band/check-179.mjs [--run b1|default|again|time] [--trees 155,…]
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
if (run === 'time') {
  const cases = [
    ['hose-3d-20261227/app', 'basin-grey-back-u30,basin-stone-back-u70-shower60'],
    ['hose-3d-20261226/app', 'photo-grey-back-basin-u72'],
  ];
  const ms = {};
  for (let round = 1; round <= 5; round++)
    for (const [tree, scenes] of cases)
      for (const mode of round % 2 ? ['now', 'b1'] : ['b1', 'now']) {
        const suffix = `s179t-${mode}-${round}`;
        refine(tree, suffix, mode === 'b1' ? B1 : undefined, scenes);
        const file = join(dirname(R(tree)), `refine-app-${suffix}.json`);
        for (const [id, v] of Object.entries(JSON.parse(readFileSync(file, 'utf8'))))
          (ms[id] ??= { now: [], b1: [] })[mode].push(v.refineMs);
      }
  const med = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  for (const [id, m] of Object.entries(ms))
    console.log('time', id, JSON.stringify({ ...m, more: med(m.b1) - med(m.now) }));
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
