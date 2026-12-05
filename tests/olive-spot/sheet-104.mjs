// Item 4-b step 104's blind sheets (docs/olive-spot-20261205.md 6절): per place, the design (the render
// with its products, full.png) and the empty-room composite of L0 (today) and the candidates R1/R2
// (composite.ts jointGrid 'capture'/'repaint'), shuffled and numbered, with a 3× zoom of one side wall
// under them; which is which goes to key.json only. No AI call. Pictures from composite-replay.ts in
// test-results/olive-spot/s104/<scene>-{L0,capture,repaint}.
//
//   node tests/olive-spot/sheet-104.mjs <out dir>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const SCENES = join(process.cwd(), 'test-results', 'side-tile-ai-20261121', 'after', 'composite');
const OUT = join(process.cwd(), 'test-results', 'olive-spot', 's104');
const dest = process.argv[2];
if (!dest) throw new Error('out dir needed');
mkdirSync(dest, { recursive: true });
// The side wall zoomed: its middle, inside the face on every picture.
const PLACES = [
  ['white-0', { left: 186, top: 180, width: 80, height: 200 }],
  ['olive-0', { left: 190, top: 180, width: 78, height: 200 }],
  ['olive-90', { left: 756, top: 180, width: 76, height: 200 }],
];
const METHODS = { L0: 'L0', R1: 'capture', R2: 'repaint' };
let state = 20261205104;
const random = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const W = 1024,
  H = 683,
  HEAD = 40,
  GAP = 16,
  ZOOM = 3;
const label = (text, width = W) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEAD}"><rect width="100%" height="100%" fill="#fff"/><text x="8" y="29" font-family="Malgun Gothic" font-size="24">${text}</text></svg>`,
  );
const key = {};
for (const [i, [id, box]] of PLACES.entries()) {
  const place = `place-${String(i + 1).padStart(2, '0')}`;
  const order = Object.keys(METHODS)
    .map((m) => [m, random()])
    .sort((a, b) => a[1] - b[1])
    .map(([m]) => m);
  const tiles = [['설계', join(SCENES, id, 'full.png')]];
  order.forEach((m, k) => tiles.push([`${k + 1}번`, join(OUT, `${id}-${METHODS[m]}`, 'final.png')]));
  const layers = [];
  for (const [k, [text, file]] of tiles.entries()) {
    const left = (k % 2) * (W + GAP),
      top = Math.floor(k / 2) * (H + HEAD + GAP);
    layers.push({ input: label(text), left, top });
    layers.push({ input: await sharp(file).resize(W, H).png().toBuffer(), left, top: top + HEAD });
  }
  // The zooms: one row under the four pictures.
  const zw = box.width * ZOOM,
    zh = box.height * ZOOM,
    zTop = 2 * (H + HEAD + GAP);
  for (const [k, [text, file]] of tiles.entries()) {
    const left = k * (zw + GAP);
    layers.push({ input: label(`${text} 옆벽`, zw), left, top: zTop });
    layers.push({
      input: await sharp(file).extract(box).resize(zw, zh, { kernel: 'nearest' }).png().toBuffer(),
      left,
      top: zTop + HEAD,
    });
  }
  await sharp({
    create: { width: 2 * W + GAP, height: zTop + HEAD + zh, channels: 3, background: '#fff' },
  })
    .composite(layers)
    .png()
    .toFile(join(dest, `${place}.png`));
  key[place] = {
    source: 'local FLUX answer to the empty-room input (11-21), seed 424242',
    scene: id,
    zoom: box,
    numbers: Object.fromEntries(
      order.map((m, k) => [`${k + 1}`, { method: m, file: join(OUT, `${id}-${METHODS[m]}`, 'final.png') }]),
    ),
  };
}
writeFileSync(join(dest, 'key.json'), JSON.stringify(key, null, 1));
console.log(Object.keys(key).length, 'places →', dest);
