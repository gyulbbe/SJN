// Item 4-b's blind sheets (docs/olive-spot-20261205.md 6절): per place, the design (capture) and the
// finished pictures of L0 (today's main) and the candidates, shuffled and numbered; which is which goes
// to key.json only. No AI call.
//
//   node tests/olive-spot/sheet.mjs <out dir>
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const OUT = join(process.cwd(), 'test-results', 'olive-spot');
const dest = process.argv[2];
if (!dest) throw new Error('out dir needed');
mkdirSync(dest, { recursive: true });
const PLACES = [
  ['cf', 'olive-90-424242'],
  ['cf', 'olive-0-424242'],
  ['cf', 'white-0-424242'],
  ['local', 'olive-0-424242'],
  ['local', 'olive-0-777001'],
];
const METHODS = { L0: 'refined', K1: 'refined-k1', K2: 'refined-k2' };
// A fixed shuffle (mulberry32) so the sheet can be made again the same.
let state = 20261205;
const random = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const W = 992,
  H = 672,
  HEAD = 40,
  GAP = 16;
const label = (text) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${HEAD}"><rect width="100%" height="100%" fill="#fff"/><text x="8" y="29" font-family="Malgun Gothic" font-size="24">${text}</text></svg>`,
  );
const key = {};
for (const [i, [rev, id]] of PLACES.entries()) {
  const place = `place-${String(i + 1).padStart(2, '0')}`;
  const order = Object.keys(METHODS)
    .map((m) => [m, random()])
    .sort((a, b) => a[1] - b[1])
    .map(([m]) => m);
  const tiles = [['설계', join(OUT, rev, 'scenes', id.replace(/-\d+$/, ''), 'capture.png')]];
  order.forEach((m, k) => tiles.push([`${k + 1}번`, join(OUT, rev, METHODS[m], `${id}.png`)]));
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
  key[place] = {
    source: rev === 'cf' ? 'Cloudflare 11-21 answer' : 'local FLUX answer (11-21)',
    scene: id,
    numbers: Object.fromEntries(
      order.map((m, k) => [`${k + 1}`, { method: m, file: join(OUT, rev, METHODS[m], `${id}.png`) }]),
    ),
  };
}
writeFileSync(join(dest, 'key.json'), JSON.stringify(key, null, 1));
console.log(Object.keys(key).length, 'places →', dest);
