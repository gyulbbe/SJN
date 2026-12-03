// Backlog item 7, step 67: the blind pairs the supervisor judges (pictures/7/blind-step-67/). Each
// pair-NN.png: top row the design, A and B (whole pictures); bottom row the same three zoomed on the
// basin. A and B are today's app and one candidate, in random order; which is which is only in
// key.json. Question: "세면대 모양이 설계와 더 맞고 금속 자국·번짐이 덜한 쪽".
//   C2 (shape back to the render below 0.85): the 8 answers it changed;
//   C1 (the prompt): its own answers, the 2 basins it changed most by eye;
//   C3 (basin rim cleared, ring 40): 2 thin side views (case 3).
// No AI call.
//   node tests/basin-photo/blind.mjs [--seed 20261203]
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { boxOf, crop } from './sheet.mjs';

const at = process.argv.indexOf('--seed');
let state = at > 0 ? Number(process.argv[at + 1]) : 20261203;
const random = () => (state = (state * 1664525 + 1013904223) >>> 0) / 4294967296;
const APP = join(ROOT, 'test-results', 'basin-photo', 'app');
const C1 = join(ROOT, 'test-results', 'basin-photo-c1', 'app');
const DIR = join(ROOT, 'docs', 'plans', 'pictures', '7', 'blind-step-67');
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });

const now = (scene, seed) => join(APP, 'refined', `${scene}-${seed}.png`);
const PAIRS = [
  ...[
    ['z-white-0', 424242],
    ['z-white-0', 777001],
    ['z-olive-0', 424242],
    ['z-white-90', 424242],
    ['z-white-90', 777001],
    ['z-olive-90', 777001],
    ['l-white-90', 424242],
    ['l-beige-90', 424242],
  ].map(([scene, seed]) => ({
    scene,
    seed,
    candidate: 'c2',
    file: join(APP, 'refined-c2', `${scene}-${seed}.png`),
  })),
  ...[
    ['z-white-0', 424242],
    ['z-olive-90', 424242],
  ].map(([scene, seed]) => ({
    scene,
    seed,
    candidate: 'c1',
    file: join(C1, 'refined', `${scene}-${seed}.png`),
  })),
  ...[
    ['l-beige-0', 424242],
    ['l-white-0', 424242],
  ].map(([scene, seed]) => ({
    scene,
    seed,
    candidate: 'c3w',
    file: join(APP, 'refined-c3w', `${scene}-${seed}.png`),
  })),
];
// Shuffled order, so a candidate's pairs do not come together.
const order = PAIRS.map((p) => ({ p, r: random() }))
  .sort((a, b) => a.r - b.r)
  .map(({ p }) => p);

const FULL = 420,
  FULL_H = Math.round((FULL * 672) / 992),
  ZOOM = 420,
  GAP = 12;
const key = [];
for (const [index, pair] of order.entries()) {
  const design = join(APP, 'scenes', pair.scene, 'input.png');
  const candidateLeft = random() < 0.5;
  const [a, b] = candidateLeft
    ? [pair.file, now(pair.scene, pair.seed)]
    : [now(pair.scene, pair.seed), pair.file];
  const box = boxOf(pair.scene);
  const zoomH = Math.round((ZOOM * box.height) / box.width);
  const tiles = [];
  for (const [col, file] of [design, a, b].entries()) {
    tiles.push({
      input: await sharp(file).resize(FULL, FULL_H, { fit: 'fill' }).png().toBuffer(),
      left: col * (FULL + GAP),
      top: 0,
    });
    tiles.push({ input: await crop(file, box, ZOOM), left: col * (FULL + GAP), top: FULL_H + GAP });
  }
  const name = `pair-${String(index + 1).padStart(2, '0')}.png`;
  await sharp({
    create: { width: 3 * FULL + 2 * GAP, height: FULL_H + GAP + zoomH, channels: 3, background: '#ffffff' },
  })
    .composite(tiles)
    .png()
    .toFile(join(DIR, name));
  key.push({
    pair: name,
    scene: pair.scene,
    seed: pair.seed,
    candidate: pair.candidate,
    A: candidateLeft ? pair.candidate : 'now',
    B: candidateLeft ? 'now' : pair.candidate,
  });
}
writeFileSync(
  join(DIR, 'key.json'),
  JSON.stringify(
    {
      question: '세면대 모양이 설계와 더 맞고 금속 자국·번짐이 덜한 쪽',
      layout: '위: 설계 | A | B (전체), 아래: 같은 셋의 세면대 확대',
      pairs: key,
    },
    null,
    1,
  ),
);
console.log(`${key.length} pairs in ${DIR}`);
