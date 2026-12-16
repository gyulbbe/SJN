// Step 166 (docs/hose-3d-20261208.md 25.4), no AI call: 'paste' (photo-tap + k3) byte for byte against the app
// (main 2767865's default 'photo-tap'), the hose step re-run from the saved inputs (time-158.ts --write):
//   - kept values: the hose step's 'photo-tap' / 'photo-dark' / 'rest-light' / 'dark-d3s' / 'mix-light' written
//     with this branch (refined-s166m-<mode>) = step 163's refine with main 2767865 (refined-s163<mode>,
//     'photo-tap' = refined-s163default) on the 155 app tree; the test switches 'photo-tap-l1'…'d3' and
//     'photo-dark-p1'…'p4' = step 162's / 160's pictures where they were saved (159159);
//   - per tree (--run): the app 'photo-tap' re-run = the saved app picture (all shower pictures); 'paste'
//     (refined-s166paste-hose): a picture with no photo shower = the app; a photo shower's picture changed
//     only inside the showers' boxes grown 8 px (on the answer's grid moved by the shift).
//   Same = the same file or the same decoded pixels.
//   node tests/hose-3d/check-166.mjs [--run]
import { execFileSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';

const R = (...p) => join(ROOT, 'test-results', ...p);
const pngs = (d) => (existsSync(d) ? readdirSync(d).filter((f) => f.endsWith('.png')) : []);
const raw = (f) => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const eq = async (a, b) =>
  existsSync(a) &&
  existsSync(b) &&
  (readFileSync(a).equals(readFileSync(b)) || (await raw(a)).data.equals((await raw(b)).data));
const time = (tree, off, app, mode, write, only = '') =>
  JSON.parse(
    execFileSync(
      'npx',
      [
        'tsx',
        'tests/hose-3d/time-158.ts',
        '--tree',
        `test-results/${tree}`,
        '--off',
        off,
        '--app',
        app,
        '--appMode',
        'photo-tap',
        '--mode',
        mode,
        '--runs',
        '1',
        '--write',
        write,
        ...(only ? ['--only', only] : []),
      ],
      { cwd: ROOT, encoding: 'utf8', shell: true, env: { ...process.env } },
    )
      .trim()
      .split('\n')
      .pop(),
  );
const compare = async (tree, a, b) => {
  let same = 0,
    n = 0;
  for (const f of pngs(R(tree, a))) {
    n++;
    if (await eq(R(tree, a, f), R(tree, b, f))) same++;
  }
  return `${same}/${n}`;
};
const run = process.argv.includes('--run');
if (run) {
  // Kept values on the 155 app tree.
  for (const mode of ['photo-tap', 'photo-dark', 'rest-light', 'dark-d3s', 'mix-light']) {
    time('hose-3d-20261208/app', 'refined-s160off', 'refined-s163default', mode, `refined-s166m-${mode}`);
    const saved = mode === 'photo-tap' ? 'refined-s163default' : `refined-s163${mode}`;
    console.log(
      `155-app '${mode}' = 2767865`,
      await compare('hose-3d-20261208/app', `refined-s166m-${mode}`, saved),
    );
  }
  // Test switches where step 162 / 160 saved them (159159).
  for (const [mode, saved] of [
    ['photo-tap-l1', 'refined-s162l1'],
    ['photo-tap-l2', 'refined-s162l2'],
    ['photo-tap-l3', 'refined-s162l3'],
    ['photo-tap-d1', 'refined-s162d1'],
    ['photo-tap-d2', 'refined-s162d2'],
    ['photo-tap-d3', 'refined-s162d3'],
    ['photo-dark-p1', 'refined-s162p1again'],
    ['photo-dark-p3', 'refined-s162p3again'],
    ['photo-dark-p4', 'refined-s162p4again'],
  ]) {
    time(
      'hose-3d-20261214/app',
      'refined-s159off',
      'refined-s163default',
      mode,
      `refined-s166t-${mode}`,
      'photo',
    );
    let same = 0,
      n = 0;
    for (const f of pngs(R('hose-3d-20261214/app', saved))) {
      if (!existsSync(R('hose-3d-20261214/app', `refined-s166t-${mode}`, f))) continue;
      n++;
      if (
        await eq(R('hose-3d-20261214/app', `refined-s166t-${mode}`, f), R('hose-3d-20261214/app', saved, f))
      )
        same++;
    }
    console.log(`159159 '${mode}' = ${saved}`, `${same}/${n}`);
  }
}
// [label, tree, off, app]
const TREES = [
  ['155', 'hose-3d-20261208/app', 'refined-s160off', 'refined-s163default'],
  ['155cf', 'hose-3d-20261208/cf', 'refined-s160off', 'refined-s163default'],
  ['150', 'hose-3d-20261209/app', 'refined-app', 'refined-s163default'],
  ['153', 'hose-3d-20261210/app', 'refined-s152off', 'refined-s163default'],
  ['155155', 'hose-3d-20261211/app', 'refined-s155off', 'refined-s163default'],
  ['156156', 'hose-3d-20261212/app', 'refined-s156off', 'refined-s163default'],
  ['158158', 'hose-3d-20261213/app', 'refined-s158off', 'refined-s163default'],
  ['159159', 'hose-3d-20261214/app', 'refined-s159off', 'refined-s163default'],
  ['160160', 'hose-3d-20261215/app', 'refined-s160off', 'refined-s163default'],
  ['162162', 'hose-3d-20261216/app', 'refined-s162off', 'refined-s163default-a'],
  ['164164', 'hose-3d-20261217/app', 'refined-s164off', 'refined-s164default'],
  ['166166', 'hose-3d-20261218/app', 'refined-s166off', 'refined-s166default'],
];
const isPhoto = (s) => s.facing !== undefined || s.sizeMm[2] <= 20;
for (const [label, tree, off, app] of TREES) {
  if (run) {
    const r = time(tree, off, app, 'paste', 'refined-s166paste-hose');
    console.log(`${label} photo-tap = saved`, `${r.appEqualsSaved}/${r.pictures}`);
  }
  let noPhotoSame = 0,
    noPhoto = 0,
    photoChanged = 0,
    photo = 0,
    outside = 0;
  for (const f of pngs(R(tree, 'refined-s166paste-hose'))) {
    const id = f.replace(/\.png$/, '');
    const g = JSON.parse(readFileSync(R(tree, 'scenes', id.replace(/-\d+$/, ''), 'grounding.json'), 'utf8'));
    const showers = g.scene.fixtures.filter((s) => s.kind === 'shower');
    const a = await raw(R(tree, 'refined-s166paste-hose', f)),
      b = await raw(R(tree, app, f));
    if (!showers.some(isPhoto)) {
      noPhoto++;
      if (a.data.equals(b.data)) noPhotoSame++;
      continue;
    }
    photo++;
    if (!a.data.equals(b.data)) photoChanged++;
    const { width: w, height: h } = a.info;
    const { dx, dy } = JSON.parse(readFileSync(R(tree, `${app}-faces`, `${id}.json`), 'utf8')).frame;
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
    JSON.stringify({
      noPhotoSame: `${noPhotoSame}/${noPhoto}`,
      photoChanged: `${photoChanged}/${photo}`,
      outside,
    }),
  );
}
