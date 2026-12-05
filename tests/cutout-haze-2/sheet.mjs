// Item 9-a (step 109) blind sheets (docs/cutout-haze-2-20261205.md 5절): per place, the design (the
// render with its products) and the refined answers of the given suffixes, shuffled and numbered, each
// as the ceramic's surroundings at 2×; `place-NN-1to1.png` the same crops at their own size; and
// `place-NN-swap.png` the same answers in the opposite order (the judge's side bias). Which number
// is which suffix goes to key.json only. No AI call.
//   node tests/cutout-haze-2/sheet.mjs <out dir> <places.json> <suffix,suffix,...>
// places.json: [{ "tree": "...", "rev": "...", "id": "...", "fixture": 0 }, ...]
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';

const [dest, placesFile, list] = process.argv.slice(2);
if (!dest || !placesFile || !list) throw new Error('usage: sheet.mjs <out> <places.json> <suffixes>');
const suffixes = list.split(',');
const places = JSON.parse(readFileSync(placesFile, 'utf8'));
mkdirSync(dest, { recursive: true });
let state = 20261205109;
const random = () => {
  state = (state + 0x6d2b79f5) | 0;
  let t = Math.imul(state ^ (state >>> 15), 1 | state);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const HEAD = 36,
  GAP = 12;
const label = (text, width) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEAD}"><rect width="100%" height="100%" fill="#fff"/><text x="6" y="26" font-family="Malgun Gothic" font-size="22">${text}</text></svg>`,
  );
const row = async (tiles, zoom, file) => {
  const w = tiles[0].width * zoom,
    h = tiles[0].height * zoom;
  const layers = [];
  for (const [k, t] of tiles.entries()) {
    const left = k * (w + GAP);
    layers.push({ input: label(t.text, w), left, top: 0 });
    layers.push({
      input: await sharp(t.buffer, { raw: t.raw })
        .resize(w, h, { kernel: zoom === 1 ? 'nearest' : 'lanczos3' })
        .png()
        .toBuffer(),
      left,
      top: HEAD,
    });
  }
  await sharp({
    create: { width: tiles.length * (w + GAP) - GAP, height: HEAD + h, channels: 3, background: '#fff' },
  })
    .composite(layers)
    .png()
    .toFile(file);
};
const key = {};
let first;
for (const [n, place] of places.entries()) {
  const name = `place-${String(n + 1).padStart(2, '0')}`;
  const root = join(ROOT, 'test-results', ...place.tree.split('/'), place.rev);
  const scene = place.id.replace(/-\d+$/, '');
  const { scene: facts } = JSON.parse(readFileSync(join(root, 'scenes', scene, 'grounding.json'), 'utf8'));
  const [l, t, r, b] = facts.fixtures[place.fixture].box;
  // Fisher–Yates, a few draws skipped per place (consecutive first draws of this generator are close).
  for (let k = 0; k < 7 + n; k++) random();
  const order = suffixes.slice();
  for (let k = order.length - 1; k > 0; k--) {
    const j = Math.floor(random() * (k + 1));
    [order[k], order[j]] = [order[j], order[k]];
  }
  // Two answers: the first place's order drawn, then alternating, so neither stays on one side.
  if (suffixes.length === 2) {
    first ??= order.slice();
    Object.assign(order, n % 2 ? first.slice().reverse() : first);
  }
  // The ceramic and as much again around it (fractions of the picture).
  const bw = r - l,
    bh = b - t;
  const box = [l - bw * 0.6, t - bh * 0.6, r + bw * 0.6, b + bh * 0.6];
  const crop = async (file) => {
    const meta = await sharp(file).metadata();
    const left = Math.max(0, Math.round(box[0] * meta.width)),
      top = Math.max(0, Math.round(box[1] * meta.height)),
      right = Math.min(meta.width, Math.round(box[2] * meta.width)),
      bottom = Math.min(meta.height, Math.round(box[3] * meta.height));
    const { data, info } = await sharp(file)
      .extract({ left, top, width: right - left, height: bottom - top })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    return {
      buffer: data,
      raw: { width: info.width, height: info.height, channels: 3 },
      width: info.width,
      height: info.height,
    };
  };
  const design = await crop(join(root, 'scenes', scene, 'full.png')).catch(() =>
    crop(join(root, 'scenes', scene, 'capture.png')),
  );
  const answers = [];
  for (const [k, s] of order.entries())
    answers.push({ text: `${k + 1}번`, ...(await crop(join(root, `refined-${s}`, `${place.id}.png`))) });
  // The design at the answers' size (its capture is a little larger than the model's picture).
  const sized = {
    text: '설계',
    ...design,
    buffer: await sharp(design.buffer, { raw: design.raw })
      .resize(answers[0].width, answers[0].height)
      .raw()
      .toBuffer(),
    raw: { ...design.raw, width: answers[0].width, height: answers[0].height },
    width: answers[0].width,
    height: answers[0].height,
  };
  await row([sized, ...answers], 2, join(dest, `${name}.png`));
  await row([sized, ...answers], 1, join(dest, `${name}-1to1.png`));
  await row([sized, ...answers.slice().reverse()], 2, join(dest, `${name}-swap.png`));
  key[name] = {
    ...place,
    numbers: Object.fromEntries(order.map((s, k) => [`${k + 1}`, s])),
    swap: 'place-NN-swap.png shows the same numbers in the opposite order',
  };
}
writeFileSync(join(dest, 'key.json'), JSON.stringify(key, null, 1));
console.log(places.length, 'places →', dest);
