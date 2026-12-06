// Step 133: writes the sheet configs of docs/limits-ideas-20261206.md 4절 and runs sheet.mjs for each
// item. No AI call. Output: docs/plans/pictures/limits/blind-step-133/<item>/
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const R = 'C:/dev/SJN-dev/test-results';
const OUT = 'C:/dev/SJN-dev/docs/plans/pictures/limits/blind-step-133';
const t = (tree, rev) => `${R}/${tree}/${rev}`;
const place = (id, tree, rev, file, methods, extra = {}) => ({
  id,
  design: `${t(tree, rev)}/scenes/${file.replace(/-\d+\.png$/, '')}/capture.png`,
  answers: Object.fromEntries(Object.entries(methods).map(([m, d]) => [m, `${t(tree, rev)}/${d}/${file}`])),
  ...extra,
});
const items = {
  // 9-b: the two black-wall basins (+ two olive tank toilets the fixes changed most), ×12 row as the verdict saw it
  '9-b': [
    place(
      'p01',
      'charcoal-20261205',
      'app',
      'charcoal-0-424242.png',
      { now: 'refined-k1128', hard10: 'refined-k1128-rim10', soft: 'refined-k1128-rimsoft' },
      { zoom12: true },
    ),
    place(
      'p02',
      'charcoal-20261205',
      'app',
      'charcoal-0-777001.png',
      { now: 'refined-k1128', hard10: 'refined-k1128-rim10', soft: 'refined-k1128-rimsoft' },
      { zoom12: true },
    ),
    place('p03', 'olive-name-20261124', 'n2', 'bath-olive-0-424242.png', {
      now: 'refined-k1128',
      hard10: 'refined-k1128-rim10',
      soft: 'refined-k1128-rimsoft',
    }),
    place('p04', 'olive-dark-cf-20261125', 'a1', 'bath-olive-0-424242.png', {
      now: 'refined-k1128',
      hard10: 'refined-k1128-rim10',
      soft: 'refined-k1128-rimsoft',
    }),
  ],
  // 6-a: the valve scene and the two answers with the most island pixels (side effects)
  '6-a': [
    place(
      'p01',
      'big-fixture-20261124',
      'app',
      'bath-white-90-424242.png',
      { now: 'refined-k1128', island: 'refined-k1128-isl' },
      { box: [765, 486, 785, 506] },
    ),
    place('p02', 'photo-colour-20261126', 'w1', 'shower-white-0-424242.png', {
      now: 'refined-k1128',
      island: 'refined-k1128-isl',
    }),
    place('p03', 'basin-shape-20261124', 'app', 'basin-ped-beige-90-777001.png', {
      now: 'refined-k1128',
      island: 'refined-k1128-isl',
    }),
    place('p04', 'basin-photo', 'app', 'z-olive-0-424242.png', {
      now: 'refined-k1128',
      island: 'refined-k1128-isl',
    }),
  ],
  // 9-a: all nine answers F9 changes (three render-outline thin basins, six photo basins)
  '9-a': [
    ['basin-shape-20261124', 'app', 'basin-thin-white-0-424242.png'],
    ['basin-shape-20261124', 'app', 'basin-thin-white-0-777001.png'],
    ['olive-name-20261124', 'n2', 'basin-thin-olive-0-424242.png'],
    ['basin-photo', 'app', 'l-white-0-424242.png'],
    ['basin-photo', 'app', 'l-white-0-777001.png'],
    ['basin-photo', 'app', 'l-beige-0-424242.png'],
    ['basin-photo', 'app', 'l-beige-0-777001.png'],
    ['basin-photo', 'app', 'z-olive-0-777001.png'],
    ['basin-photo', 'app', 'z-olive-90-424242.png'],
  ].map(([tree, rev, file], i) =>
    place(`p${String(i + 1).padStart(2, '0')}`, tree, rev, file, {
      now: 'refined-k1128',
      f9: 'refined-f133',
    }),
  ),
  // 2-d: p11 and the two answers the fix changed most
  '2-d': [
    place('p01', 'cutout-held-20261126', 'app', 'thin-white-0-424242.png', {
      now: 'refined-k1128',
      pst: 'refined-k1128-pst',
    }),
    place('p02', 'basin-shape-20261124', 'app', 'basin-thin-olive-0-424242.png', {
      now: 'refined-k1128',
      pst: 'refined-k1128-pst',
    }),
    place('p03', 'basin-photo', 'app', 'z-white-90-424242.png', {
      now: 'refined-k1128',
      pst: 'refined-k1128-pst',
    }),
  ],
  // 4-a: the AI original (local FLUX raw), seed 424242, four scenes; design = the app picture
  '4-a': ['olive-0', 'olive-90', 'bath-olive-0', 'bath-olive-90'].map((scene, i) => ({
    id: `p${String(i + 1).padStart(2, '0')}`,
    design: `${R}/limits-ideas/olive/cur/scenes/${scene}/capture.png`,
    answers: Object.fromEntries(
      ['cur', 'g1', 'g2'].map((m) => [m, `${R}/limits-ideas/olive/${m}/raw/${scene}-424242.png`]),
    ),
    box: [0, 0, 10000, 10000],
  })),
};
for (const [item, places] of Object.entries(items)) {
  const dir = join(OUT, item);
  mkdirSync(dir, { recursive: true });
  const cfg = join(R, 'limits-ideas', `sheet-${item}.json`);
  writeFileSync(cfg, JSON.stringify({ seed: 133 + item.charCodeAt(0), places }, null, 1));
  console.log(
    execFileSync(process.execPath, ['tests/limits-ideas/sheet.mjs', cfg, dir], { encoding: 'utf8' })
      .trim()
      .split('\n').length,
    item,
  );
}
