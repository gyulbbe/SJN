// Step 144 blind A/B sheets (6-a D1n in the app path, docs/remain-ideas-20261207.md 8절), no AI call:
// the app's re-refine with the D1n switch off (refined-s144off) against on (refined-s144on,
// tests/remain-ideas/refine-144.mjs) at the valve dot, at side-effect places in the same picture (tank
// edge, wall tile line, the wall far off where the colour step moved 1–2 levels), and at the places the
// old D1 changed in step 141 (three shower hoses, the white shower's dot by the mixer, toilet / basin /
// bath edges, grout). The switch leaves those pictures as they are, so there both letters show the same
// bytes. 3D input | A · B, ½ · 1:1 · ×4 (tests/limits-ideas/sheet.mjs), with -swap; answers only in
// key.json.
//   node tests/remain-ideas/sheets-144.mjs
// Output: docs/plans/pictures/remain-ideas/6-a-app/
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const T = 'test-results';
const at = (tree, file, x, y, r = 8) => ({ tree, file, box: [x - r, y - r, x + r, y + r] });
const places = [
  ['dot', at('big-fixture-20261124/app', 'bath-white-90-424242.png', 775, 496)],
  [
    'tank-edge',
    { tree: 'big-fixture-20261124/app', file: 'bath-white-90-424242.png', box: [735, 470, 772, 520] },
  ],
  [
    'tile-line',
    { tree: 'big-fixture-20261124/app', file: 'bath-white-90-424242.png', box: [780, 460, 840, 490] },
  ],
  [
    'wall-far',
    { tree: 'big-fixture-20261124/app', file: 'bath-white-90-424242.png', box: [800, 270, 830, 305] },
  ],
  ['hose-1', at('photo-colour-20261126/cur', 'shower-beige-0-424242.png', 397, 369, 14)],
  ['hose-2', at('photo-colour-20261126/cur', 'shower-beige-0-777001.png', 401, 365, 14)],
  ['hose-3', at('photo-colour-20261126/w1', 'shower-beige-0-777001.png', 427, 345, 18)],
  ['mixer-dot', at('photo-colour-20261126/cur', 'shower-white-0-424242.png', 401, 331, 10)],
  ['toilet-edge-grout', at('side-tile-ai-20261121/after', 'olive-0-777001.png', 580, 560, 12)],
  ['basin-edge-grout', at('basin-photo/app', 'z-olive-0-777001.png', 606, 545, 12)],
  ['bath-edge', at('big-fixture-20261124/cf/app', 'bath-white-0-424242.png', 686, 515, 12)],
];
const cfg = {
  seed: 1441,
  places: places.map(([id, p]) => {
    const off = `${T}/${p.tree}/refined-s144off/${p.file}`;
    const on = `${T}/${p.tree}/refined-s144on/${p.file}`;
    return {
      id,
      design: `${T}/${p.tree}/scenes/${p.file.replace(/-\d+\.png$/, '')}/input.png`,
      designLabel: '3D 입력',
      answers: { off, on },
      box: p.box,
    };
  }),
};
mkdirSync(`${T}/remain-ideas/sheets`, { recursive: true });
writeFileSync(`${T}/remain-ideas/sheets/6-a-app.json`, JSON.stringify(cfg, null, 1));
execFileSync(
  'node',
  [
    'tests/limits-ideas/sheet.mjs',
    `${T}/remain-ideas/sheets/6-a-app.json`,
    'docs/plans/pictures/remain-ideas/6-a-app',
  ],
  { stdio: 'inherit' },
);
