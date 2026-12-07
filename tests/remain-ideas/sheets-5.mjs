// Step 141 5절 blind sheets (docs/remain-ideas-20261207.md 3-5), no AI call: 4-a (4a-B1) and 4-d (4d-A1)
// against today's app on the same 4 scenes × 2 seeds, each final as the app finishes it (refine.ts).
// Design = the 3D input sent to the AI (input.png of today's tree, the answers' framing). Per answer one
// place (crop where the two differ most), plus side-effect places with a fixed box: wall joints in the
// middle of the back wall, the toilet edge, the bath edge. Sheets by tests/limits-ideas/sheet.mjs.
//   node tests/remain-ideas/sheets-5.mjs
// Output: docs/plans/pictures/remain-ideas/{4-a,4-d}/ (with -swap and key.json)
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';

const R = 'test-results/remain-ideas';
const scenes = ['olive-0', 'olive-90', 'bath-olive-90', 'bath-beige-0'];
const seeds = [424242, 777001];
const extra = [
  ['joint-olive-0-424242', 'olive-0', 424242, [440, 250, 560, 330]],
  ['joint-bath-beige-0-777001', 'bath-beige-0', 777001, [400, 200, 520, 280]],
  ['edge-olive-90-777001', 'olive-90', 777001, [560, 470, 680, 550]],
  ['edge-bath-beige-0-424242', 'bath-beige-0', 424242, [430, 440, 550, 520]],
];
for (const [item, tree, seed0] of [
  ['4-a', 'cf-b1', 1411],
  ['4-d', 'cf-a1', 1412],
]) {
  const place = (id, s, d, box) => ({
    id,
    design: `${R}/cf/app/scenes/${s}/input.png`,
    designLabel: '3D 입력',
    answers: { now: `${R}/cf/app/refined/${s}-${d}.png`, idea: `${R}/${tree}/app/refined/${s}-${d}.png` },
    ...(box ? { box } : {}),
  });
  const places = [
    ...scenes.flatMap((s) => seeds.map((d) => place(`${s}-${d}`, s, d))),
    ...extra.map(([id, s, d, box]) => place(id, s, d, box)),
  ];
  mkdirSync(`${R}/sheets`, { recursive: true });
  const cfg = `${R}/sheets/${item}.json`;
  writeFileSync(cfg, JSON.stringify({ seed: seed0, places }, null, 1));
  execFileSync('node', ['tests/limits-ideas/sheet.mjs', cfg, `docs/plans/pictures/remain-ideas/${item}`], {
    stdio: 'inherit',
  });
}

// 7-a④ (7d-F1+D1): the back answers the table lets the fill touch — product photo | received · filled.
import { readFileSync as read } from 'node:fs';
import { join as pjoin } from 'node:path';
import { PREP } from '../sanitary-guides/paths.mjs';
const manifest = JSON.parse(read(pjoin(PREP, 'manifest.json'), 'utf8'));
const backs = JSON.parse(read(`${R}/back-fill.json`, 'utf8')).filter((r) => r.filled);
const backPlaces = backs.map((r, i) => ({
  id: `back-${i + 1}`,
  design: manifest[r.shape][r.name.split('/')[1]].photo,
  designLabel: '제품 사진',
  answers: {
    now: `test-results/basin-side-20261204/runs/cf/${r.name}.png`,
    idea: `${R}/back-fill/${r.name.replace(/\//g, '_')}.png`,
  },
}));
writeFileSync(`${R}/sheets/7-a4.json`, JSON.stringify({ seed: 1413, places: backPlaces }, null, 1));
execFileSync(
  'node',
  ['tests/limits-ideas/sheet.mjs', `${R}/sheets/7-a4.json`, 'docs/plans/pictures/remain-ideas/7-a4'],
  {
    stdio: 'inherit',
  },
);

// 6-a (6a-D1): every final the small-island rule changes — 3D input | final now · with the rule, box on
// the first piece.
const isl = JSON.parse(read(`${R}/island.json`, 'utf8')).rows;
const islPlaces = isl.map((r, i) => {
  const parts = r.name.replace(/^\//, '').split('/');
  const file = parts.pop();
  const root = `test-results/${parts.join('/')}`;
  const scene = file.replace(/-\d+\.png$/, '');
  const dir = root.endsWith('remain-ideas/cf/app') ? 'refined-d141' : 'refined-d134';
  const [x, y] = r.pieces[0].at;
  return {
    id: `island-${i + 1}`,
    design: `${root}/scenes/${scene}/input.png`,
    designLabel: '3D 입력',
    answers: {
      now: `${root}/${dir}/${file}`,
      idea: `${R}/island/${r.name.replace(/^\//, '').replace(/\//g, '_')}`,
    },
    box: [x - 8, y - 8, x + 8, y + 8],
  };
});
writeFileSync(`${R}/sheets/6-a.json`, JSON.stringify({ seed: 1414, places: islPlaces }, null, 1));
execFileSync(
  'node',
  ['tests/limits-ideas/sheet.mjs', `${R}/sheets/6-a.json`, 'docs/plans/pictures/remain-ideas/6-a'],
  {
    stdio: 'inherit',
  },
);
