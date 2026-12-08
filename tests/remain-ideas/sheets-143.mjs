// Step 143 blind A/B sheets (6-a D1n, docs/plans/progress.md 143 plan), no AI call: today's final
// (refined-d134) against D1n (tests/remain-ideas/island.ts --narrow) at the valve dot, at side-effect
// places in the same picture (tank edge, wall tile line), and at the places the old D1 changed last
// time (the three shower hoses, the white shower's dot by the mixer, toilet / basin / bath edges, grout).
// D1n leaves those pictures as they are, so there both letters show the same bytes. 3D input | A · B,
// ½ · 1:1 · ×4 (tests/limits-ideas/sheet.mjs), with -swap; answers only in key.json.
//   node tests/remain-ideas/sheets-143.mjs
// Output: docs/plans/pictures/remain-ideas/6-a-narrow/
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';

const T = 'test-results';
const N = `${T}/remain-ideas/island-narrow`;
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
  ['hose-1', at('photo-colour-20261126/cur', 'shower-beige-0-424242.png', 397, 369, 14)],
  ['hose-2', at('photo-colour-20261126/cur', 'shower-beige-0-777001.png', 401, 365, 14)],
  ['hose-3', at('photo-colour-20261126/w1', 'shower-beige-0-777001.png', 427, 345, 18)],
  ['mixer-dot', at('photo-colour-20261126/cur', 'shower-white-0-424242.png', 401, 331, 10)],
  ['toilet-edge-grout', at('side-tile-ai-20261121/after', 'olive-0-777001.png', 580, 560, 12)],
  ['basin-edge-grout', at('basin-photo/app', 'z-olive-0-777001.png', 606, 545, 12)],
  ['bath-edge', at('big-fixture-20261124/cf/app', 'bath-white-0-424242.png', 686, 515, 12)],
];
const cfg = {
  seed: 1431,
  places: places.map(([id, p]) => {
    const now = `${T}/${p.tree}/refined-d134/${p.file}`;
    const n = `${N}/${p.tree.replace(/\//g, '_')}_${p.file}`;
    return {
      id,
      design: `${T}/${p.tree}/scenes/${p.file.replace(/-\d+\.png$/, '')}/input.png`,
      designLabel: '3D 입력',
      answers: { now, D1n: existsSync(n) ? n : now },
      box: p.box,
    };
  }),
};
mkdirSync(`${T}/remain-ideas/sheets`, { recursive: true });
writeFileSync(`${T}/remain-ideas/sheets/6-a-narrow.json`, JSON.stringify(cfg, null, 1));
execFileSync(
  'node',
  [
    'tests/limits-ideas/sheet.mjs',
    `${T}/remain-ideas/sheets/6-a-narrow.json`,
    'docs/plans/pictures/remain-ideas/6-a-narrow',
  ],
  { stdio: 'inherit' },
);
