// Step 168 (docs/hose-3d-20261208.md 27절), no AI call: the app default 'paste' byte for byte after the 27.1
// switches (finishPaste takes a list of fixes; paste2-* added; every candidate failed 27.2, so nothing is chosen).
// The whole refine re-run on the saved answers of the 12 trees and the new 168168 tree (--run:
// tests/side-tile-ai/refine.ts, refined-s168default and refined-s168photo-tap; the kept values on the 155 app tree;
// 168168 twice more):
//   - the default = 263a9dc 'paste' (refined-s167default; 168168: its first run) on every picture;
//   - hose 'photo-tap' = 263a9dc 'photo-tap' (refined-s167photo-tap) on every tree;
//   - 'photo-dark' / 'rest-light' / 'dark-d3s' / 'mix-light' / 'off' = 263a9dc (155 app tree, refined-s167<mode>);
//   - 168168 three runs of the default the same.
//   Same = the same file or the same decoded pixels.
//   - 'paste2' (27.2, e1 + e2 on the supervisor's picture verdict; --paste2 [run]): a picture with no photo shower
//     and every dark-wall (black/olive/grey L* < 55) photo shower = the default; changes only inside the showers'
//     boxes grown 8 px (on the answer's grid moved by the shift). --mode names another candidate (paste2-full).
//   node tests/hose-3d/check-168.mjs [--run] [--paste2 [--mode paste2-full] [--run]]
import { execFileSync } from 'node:child_process';
import { copyFileSync, existsSync, readdirSync, readFileSync, renameSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';

const R = (...p) => join(ROOT, 'test-results', ...p);
const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.png')) : []);
const raw = (f) => sharp(f).ensureAlpha().raw().toBuffer();
const eq = async (a, b) =>
  existsSync(a) &&
  existsSync(b) &&
  (readFileSync(a).equals(readFileSync(b)) || (await raw(a)).equals(await raw(b)));
// [label, tree, the 2767865 app]
const TREES = [
  ['155', 'hose-3d-20261208/app', 'refined-s163default'],
  ['155cf', 'hose-3d-20261208/cf', 'refined-s163default'],
  ['150', 'hose-3d-20261209/app', 'refined-s163default'],
  ['153', 'hose-3d-20261210/app', 'refined-s163default'],
  ['155155', 'hose-3d-20261211/app', 'refined-s163default'],
  ['156156', 'hose-3d-20261212/app', 'refined-s163default'],
  ['158158', 'hose-3d-20261213/app', 'refined-s163default'],
  ['159159', 'hose-3d-20261214/app', 'refined-s163default'],
  ['160160', 'hose-3d-20261215/app', 'refined-s163default'],
  ['162162', 'hose-3d-20261216/app', 'refined-s163default-a'],
  ['164164', 'hose-3d-20261217/app', 'refined-s164default'],
  ['166166', 'hose-3d-20261218/app', 'refined-s166default'],
];
const NEW = 'hose-3d-20261219/app';
const refine = (tree, suffix, hose) => {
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
      ...(hose ? ['--tuning', JSON.stringify({ hose })] : []),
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
const compare = async (tree, a, b) => {
  let same = 0,
    n = 0;
  for (const f of pngs(R(tree, a))) {
    n++;
    if (await eq(R(tree, a, f), R(tree, b, f))) same++;
  }
  return `${same}/${n}`;
};
const P2 = process.argv.includes('--paste2');
const MODE = process.argv.includes('--mode') ? process.argv[process.argv.indexOf('--mode') + 1] : 'paste2';
const ALL = [...TREES, ['168168', NEW]];
if (P2) {
  const isPhoto = (s) => s.facing !== undefined || s.sizeMm[2] <= 20;
  const sum = { noPhoto: [0, 0], changed: 0, photo: 0, outside: 0, darkChanged: 0 };
  for (const [label, tree] of ALL) {
    const dir = `refined-s168${MODE}`;
    if (process.argv.includes('--run') && !(tree === NEW && existsSync(R(tree, dir))))
      refine(tree, `s168${MODE}`, MODE);
    let noPhotoSame = 0,
      noPhoto = 0,
      changed = 0,
      photo = 0,
      outside = 0,
      darkChanged = [];
    for (const f of pngs(R(tree, dir))) {
      const id = f.replace(/\.png$/, '');
      const g = JSON.parse(
        readFileSync(R(tree, 'scenes', id.replace(/-\d+$/, ''), 'grounding.json'), 'utf8'),
      );
      const showers = g.scene.fixtures.filter((s) => s.kind === 'shower');
      const a = await sharp(R(tree, dir, f))
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true }),
        b = await sharp(R(tree, 'refined-s168default', f))
          .ensureAlpha()
          .raw()
          .toBuffer({ resolveWithObject: true });
      const same = a.data.equals(b.data);
      if (!showers.some(isPhoto)) {
        noPhoto++;
        if (same) noPhotoSame++;
        continue;
      }
      photo++;
      if (same) continue;
      changed++;
      if (/^photo-(black|olive)-/.test(id) || (/^photo-grey-/.test(id) && !/-u\d+-/.test(id)))
        darkChanged.push(id);
      const { width: w, height: h } = a.info;
      const { dx, dy } = JSON.parse(
        readFileSync(R(tree, 'refined-s168default-faces', `${id}.json`), 'utf8'),
      ).frame;
      const boxes = showers.map((s) => [
        Math.floor(s.box[0] * w + dx) - 8,
        Math.floor(s.box[1] * h + dy) - 8,
        Math.ceil(s.box[2] * w + dx) + 8,
        Math.ceil(s.box[3] * h + dy) + 8,
      ]);
      for (let i = 0; i < w * h; i++) {
        const o = i * 4;
        if (a.data[o] === b.data[o] && a.data[o + 1] === b.data[o + 1] && a.data[o + 2] === b.data[o + 2])
          continue;
        const x = i % w,
          y = (i / w) | 0;
        if (!boxes.some(([x0, y0, x1, y1]) => x >= x0 && y >= y0 && x <= x1 && y <= y1)) outside++;
      }
    }
    console.log(
      label,
      MODE,
      JSON.stringify({
        'no photo shower same': `${noPhotoSame}/${noPhoto}`,
        changed: `${changed}/${photo}`,
        outside,
        darkChanged,
      }),
    );
    sum.noPhoto[0] += noPhotoSame;
    sum.noPhoto[1] += noPhoto;
    sum.changed += changed;
    sum.photo += photo;
    sum.outside += outside;
    sum.darkChanged += darkChanged.length;
  }
  console.log(
    'total',
    MODE,
    JSON.stringify({
      'no photo shower same': sum.noPhoto.join('/'),
      changed: `${sum.changed}/${sum.photo}`,
      outside: sum.outside,
      darkChanged: sum.darkChanged,
    }),
  );
  process.exit(0);
}
const KEPT = ['photo-dark', 'rest-light', 'dark-d3s', 'mix-light', 'off'];
if (process.argv.includes('--run')) {
  for (const [, tree] of TREES) {
    refine(tree, 's168default');
    refine(tree, 's168photo-tap', 'photo-tap');
  }
  for (const mode of KEPT) refine('hose-3d-20261208/app', `s168${mode}`, mode);
  refine(NEW, 's168default-b');
  refine(NEW, 's168default-c');
}
const total = { paste: [0, 0], tap: [0, 0] };
for (const [label, tree] of TREES) {
  const paste = await compare(tree, 'refined-s168default', 'refined-s167default');
  const tap = await compare(tree, 'refined-s168photo-tap', 'refined-s167photo-tap');
  console.log(label, JSON.stringify({ "default = 263a9dc 'paste'": paste, "'photo-tap' = 263a9dc": tap }));
  for (const [t, v] of [
    [total.paste, paste],
    [total.tap, tap],
  ]) {
    const [a, b] = v.split('/').map(Number);
    t[0] += a;
    t[1] += b;
  }
}
console.log(
  'total',
  JSON.stringify({
    "default = 263a9dc 'paste'": total.paste.join('/'),
    "'photo-tap' = 263a9dc": total.tap.join('/'),
  }),
);
for (const mode of KEPT)
  console.log(
    `155-app '${mode}' = 263a9dc`,
    await compare('hose-3d-20261208/app', `refined-s168${mode}`, `refined-s167${mode}`),
  );
for (const run of ['b', 'c'])
  console.log(
    `168168 run ${run} = run a`,
    await compare(NEW, `refined-s168default-${run}`, 'refined-s168default'),
  );
