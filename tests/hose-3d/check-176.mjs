// task/grey-rule 205b3fc에서만 돎('paste4'가 이 가지에는 없음). TREES와 refine()은 그대로 쓸 수 있다.
// Step 176 (docs/hose-3d-20261208.md 33절), no AI call: the whole refine re-run in the browser on the saved
// answers (--run: tests/side-tile-ai/refine.ts) on check-175's trees (16) and the new 176176:
//   - the default (no tuning) = the app's saved pictures (refined-s174default = main d5b63f7; 176176:
//     refined-s176app);
//   - the pick (--mode, default 'paste4') against the app: a picture with no shower whose wall around (`wallL`
//     of the app's summary, refine-<rev>-<app>.json hoses.walls) is L* 45–65 the same; every picture 0 px
//     changed outside its showers' boxes grown 8 px (on the answer's grid, moved by the frame);
//   - --again: the pick twice more on 176176, the same each time.
//   Same = the same file or the same decoded pixels.
//   node tests/hose-3d/check-176.mjs [--run] [--again] [--mode paste4]
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const MODE = arg('mode', 'paste4');
const SUFFIX = `s176${MODE.replace(/[^a-z0-9]/g, '')}`;
const R = (...p) => join(ROOT, 'test-results', ...p);
const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.png')) : []);
const rgba = (f) => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const eq = async (a, b) =>
  existsSync(a) &&
  existsSync(b) &&
  (readFileSync(a).equals(readFileSync(b)) || (await rgba(a)).data.equals((await rgba(b)).data));
// [label, tree, the app's saved pictures]
export const TREES = [
  ['155', 'hose-3d-20261208/app'],
  ['155cf', 'hose-3d-20261208/cf'],
  ['150', 'hose-3d-20261209/app'],
  ['153', 'hose-3d-20261210/app'],
  ['155155', 'hose-3d-20261211/app'],
  ['156156', 'hose-3d-20261212/app'],
  ['158158', 'hose-3d-20261213/app'],
  ['159159', 'hose-3d-20261214/app'],
  ['160160', 'hose-3d-20261215/app'],
  ['162162', 'hose-3d-20261216/app'],
  ['164164', 'hose-3d-20261217/app'],
  ['166166', 'hose-3d-20261218/app'],
  ['168168', 'hose-3d-20261219/app'],
  ['170170', 'hose-3d-20261220/app'],
  ['171171', 'hose-3d-20261221/app'],
  ['173173', 'hose-3d-20261222/app'],
].map(([label, tree]) => [label, tree, 'refined-s174default']);
TREES.push(['176176', 'hose-3d-20261224/app', 'refined-s176app']);
const T176 = 'hose-3d-20261224/app';
const summaryOf = (tree, folder) =>
  join(dirname(R(tree)), `refine-${basename(tree)}-${folder.replace(/^refined-/, '')}.json`);
export const refine = (tree, suffix, tuning, only) => {
  const dir = R(tree);
  const t0 = Date.now();
  // refine.ts writes refine-<rev>.json beside the tree: keep the one there.
  const summary = join(dirname(dir), `refine-${basename(dir)}.json`);
  const kept = existsSync(summary) ? `${summary}.keep` : null;
  if (kept) copyFileSync(summary, kept);
  execFileSync(
    'node',
    [
      'tests/run-browser-test.mjs',
      'tests/side-tile-ai/refine.ts',
      '--rev',
      basename(dir),
      '--suffix',
      suffix,
      ...(tuning ? ['--tuning', JSON.stringify(tuning)] : []),
      ...(only ? ['--only', only] : []),
    ],
    {
      cwd: ROOT,
      stdio: ['ignore', 'ignore', 'inherit'],
      env: { ...process.env, SIDE_TILE_OUT: dirname(dir), EXPORT_PHOTOREAL_ROOT: ROOT, REFINE_STAGES: '1' },
    },
  );
  renameSync(summary, summary.replace(/\.json$/, `-${suffix}.json`));
  if (kept) renameSync(kept, summary);
  console.log('ran', tree, suffix, `${Math.round((Date.now() - t0) / 1000)} s`);
};
if (!process.argv[1]?.endsWith('check-176.mjs')) {
  // imported
} else {
  if (process.argv.includes('--run'))
    for (const [, tree] of TREES) {
      refine(tree, 's176default');
      refine(tree, SUFFIX, { hose: MODE });
    }
  if (process.argv.includes('--again')) {
    refine(T176, `${SUFFIX}-b`, { hose: MODE });
    refine(T176, `${SUFFIX}-c`, { hose: MODE });
    for (const again of ['b', 'c']) {
      let same = 0,
        n = 0;
      for (const f of pngs(R(T176, `refined-${SUFFIX}`))) {
        n++;
        if (await eq(R(T176, `refined-${SUFFIX}`, f), R(T176, `refined-${SUFFIX}-${again}`, f))) same++;
      }
      console.log(`176176 ${MODE} again ${again}: ${same}/${n}`);
    }
  }
  const total = { default: [0, 0], outsideSame: [0, 0], outBox: 0, changed: 0, inBand: 0 };
  for (const [label, tree, app] of TREES) {
    const appSummary = JSON.parse(readFileSync(summaryOf(tree, app), 'utf8'));
    let d = 0,
      dn = 0,
      o = 0,
      on = 0,
      out = 0,
      changed = 0;
    for (const f of pngs(R(tree, app))) {
      const id = f.slice(0, -4);
      dn++;
      if (await eq(R(tree, 'refined-s176default', f), R(tree, app, f))) d++;
      else console.log('default differs', label, id);
      const key = Object.keys(appSummary).find((k) => k.endsWith(`/${id}`));
      const walls = appSummary[key]?.hoses?.walls ?? [];
      const band = walls.some((w) => w.wallL >= 45 && w.wallL <= 65);
      const pick = R(tree, `refined-${SUFFIX}`, f);
      if (!existsSync(pick)) continue;
      const same = await eq(pick, R(tree, app, f));
      if (!band) {
        on++;
        if (same) o++;
        else console.log('outside the band but changed', label, id);
        continue;
      }
      total.inBand++;
      if (same) continue;
      changed++;
      // 0 px outside the showers' boxes grown 8 px.
      const sceneDir = R(tree, 'scenes', id.replace(/-\d+$/, ''));
      const fixtures = JSON.parse(readFileSync(join(sceneDir, 'grounding.json'), 'utf8')).scene.fixtures;
      const frame = JSON.parse(readFileSync(R(tree, `${app}-faces`, `${id}.json`), 'utf8')).frame;
      const a = await rgba(R(tree, app, f)),
        b = await rgba(pick);
      const { width: w, height: h } = a.info;
      const inBox = new Uint8Array(w * h);
      for (const s of fixtures.filter((x) => x.kind === 'shower')) {
        const x0 = Math.max(0, Math.floor(s.box[0] * w + frame.dx) - 8),
          y0 = Math.max(0, Math.floor(s.box[1] * h + frame.dy) - 8),
          x1 = Math.min(w - 1, Math.ceil(s.box[2] * w + frame.dx) + 8),
          y1 = Math.min(h - 1, Math.ceil(s.box[3] * h + frame.dy) + 8);
        for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) inBox[y * w + x] = 1;
      }
      for (let i = 0; i < w * h; i++)
        if (
          !inBox[i] &&
          (a.data[i * 4] !== b.data[i * 4] ||
            a.data[i * 4 + 1] !== b.data[i * 4 + 1] ||
            a.data[i * 4 + 2] !== b.data[i * 4 + 2])
        )
          out++;
    }
    total.default[0] += d;
    total.default[1] += dn;
    total.outsideSame[0] += o;
    total.outsideSame[1] += on;
    total.outBox += out;
    total.changed += changed;
    console.log(
      label,
      JSON.stringify({ default: `${d}/${dn}`, outsideBand: `${o}/${on}`, changed, outBox: out }),
    );
  }
  console.log(
    'total',
    JSON.stringify({
      default: total.default.join('/'),
      outsideBand: total.outsideSame.join('/'),
      inBand: total.inBand,
      changed: total.changed,
      outBox: total.outBox,
    }),
  );
}
