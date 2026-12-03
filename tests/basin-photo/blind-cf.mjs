// Backlog item 7, step 68: the blind pairs of the Cloudflare check (pictures/7/blind-step-68/). Each
// pair-NN.png: top row the design, A and B (whole pictures); bottom row the same three zoomed on the
// basin. A and B are today (shapeBelow:false) and the app's new default (C2), or today and C1+C2 (the C1
// prompt's own answer with the default), in random order; key.json says which. Plus the control: the
// saved Cloudflare answer of the standard thin wall basin (cutout-held thin-white-0), today and C2.
// Question: "세면대 모양이 설계와 더 맞고 금속 자국·번짐이 덜한 쪽, 그리고 방에 붙여 넣은 듯 떠 보이는지".
// No AI call.  node tests/basin-photo/blind-cf.mjs [--seed 20261206]
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { boxOf, crop } from './sheet.mjs';

const at = process.argv.indexOf('--seed');
let state = at > 0 ? Number(process.argv[at + 1]) : 20261206;
const random = () => (state = (state * 1664525 + 1013904223) >>> 0) / 4294967296;
const R = join(ROOT, 'test-results');
const CF = join(R, 'basin-photo-cf', 'app'),
  CF1 = join(R, 'basin-photo-cf-c1', 'app'),
  HELD = join(R, 'cutout-held-20261126', 'app');
const DIR = join(ROOT, 'docs', 'plans', 'pictures', '7', 'blind-step-68');
rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
const f = (scene) => `${scene}-424242.png`;
const PAIRS = [
  ...['z-white-0', 'z-white-90', 'l-beige-0'].flatMap((scene) => [
    {
      scene,
      candidate: 'c2',
      design: join(CF, 'scenes', scene, 'input.png'),
      today: join(CF, 'refined-today', f(scene)),
      file: join(CF, 'refined', f(scene)),
      box: boxOf(scene),
    },
    {
      scene,
      candidate: 'c1+c2',
      design: join(CF, 'scenes', scene, 'input.png'),
      today: join(CF, 'refined-today', f(scene)),
      file: join(CF1, 'refined', f(scene)),
      box: boxOf(scene),
    },
  ]),
  {
    scene: 'held thin-white-0',
    candidate: 'c2',
    design: join(HELD, 'scenes', 'thin-white-0', 'input.png'),
    today: join(HELD, 'refined-now', f('thin-white-0')),
    file: join(HELD, 'refined-c2', f('thin-white-0')),
    box: { left: 150, top: 330, width: 260, height: 200 },
  },
];
const order = PAIRS.map((p) => ({ p, r: random() }))
  .sort((a, b) => a.r - b.r)
  .map(({ p }) => p);
const FULL = 420,
  FULL_H = Math.round((FULL * 672) / 992),
  ZOOM = 420,
  GAP = 12;
const key = [];
for (const [index, pair] of order.entries()) {
  const left = random() < 0.5;
  const [a, b] = left ? [pair.file, pair.today] : [pair.today, pair.file];
  const zoomH = Math.round((ZOOM * pair.box.height) / pair.box.width);
  const tiles = [];
  for (const [col, file] of [pair.design, a, b].entries()) {
    tiles.push({
      input: await sharp(file).resize(FULL, FULL_H, { fit: 'fill' }).png().toBuffer(),
      left: col * (FULL + GAP),
      top: 0,
    });
    tiles.push({ input: await crop(file, pair.box, ZOOM), left: col * (FULL + GAP), top: FULL_H + GAP });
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
    seed: 424242,
    candidate: pair.candidate,
    A: left ? pair.candidate : 'today',
    B: left ? 'today' : pair.candidate,
  });
}
writeFileSync(
  join(DIR, 'key.json'),
  JSON.stringify(
    {
      question: '세면대 모양이 설계와 더 맞고 금속 자국·번짐이 덜한 쪽. 방에 붙여 넣은 듯 떠 보이는지도 적기',
      layout: '위: 설계 | A | B (전체), 아래: 같은 셋의 세면대 확대',
      answers: 'Cloudflare 2026-12-03 seed 424242 (6회) + 저장 답 cutout-held thin-white-0',
      pairs: key,
    },
    null,
    1,
  ),
);
console.log(`${key.length} pairs in ${DIR}`);
