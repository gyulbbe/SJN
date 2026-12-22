// Step 177 (docs/hose-3d-20261208.md 34절), no AI call: the whole refine re-run in the browser on the saved
// answers (--run) on check-176's trees (17), 177177 and 177178:
//   - the default (no tuning) = the app's saved pictures (main d5b63f7);
//   - the pick (--mode, default 'paste5') against the app: a picture whose showers' boxes grown 8 px meet no
//     other fixture's box the same, and with no shower too; every picture 0 px changed outside the showers'
//     boxes grown 8 px (on the answer's grid, moved by the frame);
//   - --again: the pick twice more on 177177, the same each time; --old: `hose: 'paste3'` = the default on
//     177177, and `carried: 'detached'` + 'paste5' = `carried: 'detached'` where nothing overlaps.
//   Same = the same file or the same decoded pixels.
//   node tests/hose-3d/check-177.mjs [--run] [--again] [--old] [--mode paste5] [--trees 155,…]
//   Several runs with other --trees may go at once (each tree has its own files).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { refine, TREES as T176 } from './check-176.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const has = (name) => process.argv.includes(`--${name}`);
const MODE = arg('mode', 'paste5');
const SUFFIX = `s177${MODE.replace(/[^a-z0-9]/g, '')}`;
const R = (...p) => join(ROOT, 'test-results', ...p);
const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.png')) : []);
const rgba = (f) => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const eq = async (a, b) =>
  existsSync(a) &&
  existsSync(b) &&
  (readFileSync(a).equals(readFileSync(b)) || (await rgba(a)).data.equals((await rgba(b)).data));
const only = arg('trees', '').split(',').filter(Boolean);
const NEW = 'hose-3d-20261225/app';
const TREES = [
  ...T176,
  ['177177', NEW, 'refined-s177app'],
  ['177178', 'hose-3d-20261226/app', 'refined-s177app'],
].filter(([label]) => !only.length || only.includes(label));

const same = async (tree, a, b, label) => {
  let k = 0,
    n = 0;
  for (const f of pngs(R(tree, a))) {
    n++;
    if (await eq(R(tree, a, f), R(tree, b, f))) k++;
    else console.log('differs', label, f);
  }
  console.log(label, `${k}/${n}`);
};
if (has('run'))
  for (const [, tree] of TREES) {
    refine(tree, 's177default');
    refine(tree, SUFFIX, { hose: MODE });
  }
if (has('again'))
  for (const again of ['b', 'c']) {
    refine(NEW, `${SUFFIX}-${again}`, { hose: MODE });
    await same(NEW, `refined-${SUFFIX}`, `refined-${SUFFIX}-${again}`, `177177 ${MODE} again ${again}`);
  }
if (has('old')) {
  refine(NEW, 's177paste3', { hose: 'paste3' });
  await same(NEW, 'refined-s177app', 'refined-s177paste3', "177177 hose 'paste3' = app");
}
const total = { default: [0, 0], apart: [0, 0], overlap: 0, changed: 0, outBox: 0 };
for (const [label, tree, app] of TREES) {
  const t = { default: [0, 0], apart: [0, 0], overlap: 0, changed: 0, outBox: 0 };
  for (const f of pngs(R(tree, app))) {
    const id = f.slice(0, -4);
    t.default[1]++;
    if (await eq(R(tree, 'refined-s177default', f), R(tree, app, f))) t.default[0]++;
    else console.log('default differs', label, id);
    const pick = R(tree, `refined-${SUFFIX}`, f);
    if (!existsSync(pick)) {
      console.log('no pick', label, id);
      continue;
    }
    const sceneDir = R(tree, 'scenes', id.replace(/-\d+$/, ''));
    const fixtures = JSON.parse(readFileSync(join(sceneDir, 'grounding.json'), 'utf8')).scene.fixtures;
    const facesFile = R(tree, `${app}-faces`, `${id}.json`);
    const frame = existsSync(facesFile)
      ? JSON.parse(readFileSync(facesFile, 'utf8')).frame
      : { dx: 0, dy: 0 };
    const a = await rgba(R(tree, app, f)),
      b = await rgba(pick);
    const { width: w, height: h } = a.info;
    const rect = (x, grow) => [
      Math.floor(x.box[0] * w + frame.dx) - grow,
      Math.floor(x.box[1] * h + frame.dy) - grow,
      Math.ceil(x.box[2] * w + frame.dx) + grow,
      Math.ceil(x.box[3] * h + frame.dy) + grow,
    ];
    const showers = fixtures.filter((x) => x.kind === 'shower').map((x) => rect(x, 8));
    // Another fixture's pixels are looked for in its box grown 1 px (`otherFixtures`).
    const others = fixtures.filter((x) => x.kind !== 'shower').map((x) => rect(x, 1));
    const meet = showers.some((s) =>
      others.some((o) => s[0] <= o[2] && o[0] <= s[2] && s[1] <= o[3] && o[1] <= s[3]),
    );
    const isSame = a.data.equals(b.data);
    if (!meet) {
      t.apart[1]++;
      if (isSame) t.apart[0]++;
      else console.log('apart but changed', label, id);
    } else {
      t.overlap++;
      if (!isSame) {
        t.changed++;
        console.log('changed', label, id);
      }
    }
    if (isSame) continue;
    for (let i = 0; i < w * h; i++) {
      const x = i % w,
        y = (i / w) | 0;
      if (showers.some(([l, tp, r, bt]) => x >= l && y >= tp && x <= r && y <= bt)) continue;
      if ([0, 1, 2].some((c) => a.data[i * 4 + c] !== b.data[i * 4 + c])) t.outBox++;
    }
  }
  for (const k of ['default', 'apart']) for (const j of [0, 1]) total[k][j] += t[k][j];
  for (const k of ['overlap', 'changed', 'outBox']) total[k] += t[k];
  console.log(label, JSON.stringify({ ...t, default: t.default.join('/'), apart: t.apart.join('/') }));
}
console.log(
  'total',
  JSON.stringify({ ...total, default: total.default.join('/'), apart: total.apart.join('/') }),
);
