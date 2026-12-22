// Step 181 (docs/shower-body-20261223.md 5절), no AI call: the bytes of tuning.hose 'body4' and of the unchanged
// default, the whole refine in the browser (tests/side-tile-ai/refine.ts) on check-180's trees and 181181 (21).
//   --run default|body4 [--trees 155,…]   refined-s181default / refined-s181body4 (several with other trees at once)
//   --run again   both twice more on 181181, the same each time;  --run time  both in turn, five rounds (alone)
//   (no --run)    the default = main a2e4f42's pictures (refined-s180default; 181181: refined-s181main); body4 =
//                 the same on photo showers and with no shower, and = cand-181.ts's picture on standard showers
//   node tests/shower-body/check-181.mjs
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
const NEW = 'hose-3d-20261228/app';
const TREES = [
  ...T176.map(([label, tree]) => [label, tree, 'refined-s180default']),
  ['177177', 'hose-3d-20261225/app', 'refined-s180default'],
  ['177178', 'hose-3d-20261226/app', 'refined-s180default'],
  ['179179', 'hose-3d-20261227/app', 'refined-s180default'],
  ['181181', NEW, 'refined-s181main'],
].filter(([label]) => !only.length || only.includes(label));
const TUNING = { default: undefined, body4: { hose: 'body4' } };
const run = arg('run');
if (run in TUNING) for (const [, tree] of TREES) refine(tree, `s181${run}`, TUNING[run]);
if (run === 'again')
  for (const again of ['b', 'c'])
    for (const [name, tuning] of Object.entries(TUNING)) {
      refine(NEW, `s181${name}-${again}`, tuning);
      const files = pngs(R(NEW, `refined-s181${name}`));
      let same = 0;
      for (const f of files)
        if (await eq(R(NEW, `refined-s181${name}`, f), R(NEW, `refined-s181${name}-${again}`, f))) same++;
      console.log(`181181 ${name} again ${again}: ${same}/${files.length}`);
    }
if (run === 'time') {
  const ms = {};
  const scenes = 'rail-beige-back-toilet,set-olive-left-toilet,wall-black-back-basin,spray-white-left-toilet';
  for (let round = 1; round <= 5; round++)
    for (const name of round % 2 ? ['default', 'body4'] : ['body4', 'default']) {
      refine(NEW, `s181time-${name}`, TUNING[name], scenes);
      const file = join(dirname(R(NEW)), `refine-${basename(NEW)}-s181time-${name}.json`);
      for (const [id, v] of Object.entries(JSON.parse(readFileSync(file, 'utf8'))))
        ((ms[id] ??= {})[name] ??= []).push(v.refineMs);
    }
  const mid = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  for (const [id, v] of Object.entries(ms))
    console.log(id, 'default', mid(v.default), 'body4', mid(v.body4), 'ms', mid(v.body4) - mid(v.default));
}
if (!run) {
  const total = { default: [0, 0], stay: [0, 0], node: [0, 0], changed: 0 };
  const add = (key, ok, ...what) => {
    total[key][1]++;
    if (ok) total[key][0]++;
    else console.log(key, 'differs', ...what);
  };
  for (const [label, tree, app] of TREES)
    for (const f of pngs(R(tree, app))) {
      const now = R(tree, app, f),
        body = R(tree, 'refined-s181body4', f);
      add('default', await eq(R(tree, 'refined-s181default', f), now), label, f);
      const same = await eq(body, now);
      if (!/^(rail|set|spray|wall)-/.test(f)) add('stay', same, label, f);
      else {
        if (!same) total.changed++;
        const node = R('shower-body', 'body4', label, f);
        // Not measured in node: an answer whose framing did not hold (no hose step).
        if (existsSync(node)) add('node', await eq(body, node), label, f);
        else add('stay', same, label, f);
      }
    }
  console.log('total', JSON.stringify(total));
}
