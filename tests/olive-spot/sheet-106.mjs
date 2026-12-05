// Item 4-b step 106's blind sheets (docs/olive-spot-20261205.md 8절): per place (scene × new seed),
// the design (the render with its products, full.png) and the empty-room composite of L0 (before,
// jointGrid 'result') and R1 (the app now, the capture's grid), shuffled and numbered; one side wall at
// its original size (1:1, no zoom) in a separate picture place-NN-side.png in the same order. Which is
// which goes to key.json only. No AI call. Pictures from composite-stages.ts --out stages-106.
//
//   node tests/olive-spot/sheet-106.mjs <out dir>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SCENES = join(process.cwd(), 'test-results', 'olive-spot', 's106', 'app', 'composite');
const OUT = join(process.cwd(), 'test-results', 'olive-spot', 'stages-106');
const dest = process.argv[2];
if (!dest) throw new Error('out dir needed');
mkdirSync(dest, { recursive: true });
// The side wall at its original size: its whole height, inside the face.
const SIDE = {
  'white-0': { left: 186, top: 20, width: 80, height: 640 },
  'olive-0': { left: 190, top: 20, width: 78, height: 630 },
  'olive-90': { left: 756, top: 20, width: 76, height: 630 },
};
const PLACES = ['white-0', 'olive-0', 'olive-90'].flatMap((scene) =>
  ['515151', '909090'].map((seed) => [scene, seed]),
);
const METHODS = { L0: 'h-final-L0.png', R1: 'i-final-R1-capture.png' };
let state = 20261205106;
const random = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const W = 1024,
  H = 683,
  HEAD = 40,
  GAP = 16;
const label = (text, width = W) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEAD}"><rect width="100%" height="100%" fill="#fff"/><text x="8" y="29" font-family="Malgun Gothic" font-size="24">${text}</text></svg>`,
  );
const key = {};
for (const [i, [scene, seed]] of PLACES.entries()) {
  const place = `place-${String(i + 1).padStart(2, '0')}`;
  const id = `${scene}-${seed}`;
  const order = Object.keys(METHODS)
    .map((m) => [m, random()])
    .sort((a, b) => a[1] - b[1])
    .map(([m]) => m);
  const tiles = [['설계', join(SCENES, scene, 'full.png')]];
  order.forEach((m, k) => tiles.push([`${k + 1}번`, join(OUT, id, METHODS[m])]));
  const layers = [];
  for (const [k, [text, file]] of tiles.entries()) {
    const left = (k % 2) * (W + GAP),
      top = Math.floor(k / 2) * (H + HEAD + GAP);
    layers.push({ input: label(text), left, top });
    layers.push({ input: await sharp(file).resize(W, H).png().toBuffer(), left, top: top + HEAD });
  }
  await sharp({
    create: { width: 2 * W + GAP, height: 2 * (H + HEAD) + GAP, channels: 3, background: '#fff' },
  })
    .composite(layers)
    .png()
    .toFile(join(dest, `${place}.png`));
  // The side wall, 1:1, in the same order.
  const box = SIDE[scene];
  const sw = Math.max(box.width, 120);
  const side = [];
  for (const [k, [text, file]] of tiles.entries()) {
    const left = k * (sw + GAP);
    side.push({ input: label(text, sw), left, top: 0 });
    side.push({ input: await sharp(file).extract(box).png().toBuffer(), left, top: HEAD });
  }
  await sharp({
    create: { width: tiles.length * (sw + GAP), height: HEAD + box.height, channels: 3, background: '#fff' },
  })
    .composite(side)
    .png()
    .toFile(join(dest, `${place}-side.png`));
  key[place] = {
    source: 'local FLUX answer to the empty-room input (the app capture of 2026-12-05)',
    scene,
    seed: Number(seed),
    side: box,
    numbers: Object.fromEntries(
      order.map((m, k) => [`${k + 1}`, { method: m, file: join(OUT, id, METHODS[m]) }]),
    ),
  };
}
writeFileSync(join(dest, 'key.json'), JSON.stringify(key, null, 1));
console.log(Object.keys(key).length, 'places →', dest);
