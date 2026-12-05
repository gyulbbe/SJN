// Step 123 (docs/recheck-20261205.md 6절), no AI call: 9-b (the dark-wall basin and tap, local FLUX) and
// 2-a (the thin side-wall basin on Cloudflare): per answer the whole picture — design | AI original |
// today's final (`refined-r123/`) — and below a crop round the basin at twice its size.
//   node tests/recheck/sheet-123.mjs <out dir>
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';

const outDir = process.argv[2];
if (!outDir) throw new Error('usage: sheet-123.mjs <out dir>');
mkdirSync(outDir, { recursive: true });
const TR = join(ROOT, 'test-results');
const HEAD = 30,
  GAP = 8,
  ZOOM = 2;
const label = (text, width) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEAD}"><text x="6" y="21" font-family="Malgun Gothic" font-size="17">${text}</text></svg>`,
  );
const COLUMNS = [
  ['설계', null],
  ['AI 원본', 'original'],
  ['지금 최종', 'refined-r123'],
];

async function place(item, tree, scene, seed, crop) {
  const root = join(TR, tree, 'app');
  const file = `${scene}-${seed}.png`;
  const { width, height } = await sharp(join(root, 'raw', file)).metadata();
  const fixtures = JSON.parse(readFileSync(join(root, 'scenes', scene, 'grounding.json'), 'utf8')).scene
    .fixtures;
  const c = crop({ width, height }, fixtures);
  const pics = [];
  for (const [name, dir] of COLUMNS) {
    const path = dir ? join(root, dir, file) : join(root, 'scenes', scene, 'capture.png');
    const full = await sharp(path)
      .flatten({ background: '#ffffff' })
      .resize(width, height, { fit: 'fill' })
      .png()
      .toBuffer();
    const zoom = await sharp(full)
      .extract(c)
      .resize(c.width * ZOOM, c.height * ZOOM, { kernel: 'nearest' })
      .png()
      .toBuffer();
    pics.push({ name, full, zoom });
  }
  const W = Math.max(3 * (width + GAP) + GAP, 3 * (c.width * ZOOM + GAP) + GAP);
  const H = HEAD + HEAD + height + GAP + HEAD + c.height * ZOOM + GAP;
  const over = [{ input: label(`${item} ${tree} ${file}`, W), left: 0, top: 0 }];
  pics.forEach((p, k) => {
    over.push({ input: label(p.name, width), left: GAP + k * (width + GAP), top: HEAD });
    over.push({ input: p.full, left: GAP + k * (width + GAP), top: 2 * HEAD });
    const zt = 2 * HEAD + height + GAP;
    over.push({
      input: label(
        `${p.name} ${ZOOM}배(x ${c.left}–${c.left + c.width}, y ${c.top}–${c.top + c.height})`,
        c.width * ZOOM,
      ),
      left: GAP + k * (c.width * ZOOM + GAP),
      top: zt,
    });
    over.push({ input: p.zoom, left: GAP + k * (c.width * ZOOM + GAP), top: zt + HEAD });
  });
  await sharp({ create: { width: W, height: H, channels: 3, background: '#e4e4e4' } })
    .composite(over)
    .png()
    .toFile(join(outDir, `${item}-${scene}-${seed}.png`));
}
const around = (kind, margin) => (size, fixtures) => {
  const [x0, y0, x1, y1] = fixtures.find((f) => f.kind === kind).box;
  const w = (x1 - x0) * size.width,
    h = (y1 - y0) * size.height;
  const left = Math.max(0, Math.round(x0 * size.width - margin * w));
  const top = Math.max(0, Math.round(y0 * size.height - margin * h));
  return {
    left,
    top,
    width: Math.min(size.width - left, Math.round(w * (1 + 2 * margin))),
    height: Math.min(size.height - top, Math.round(h * (1 + 2 * margin))),
  };
};
for (const seed of [424242, 777001]) {
  // 9-b: the basin with its tap; the box widened up to take in the tap and the wall beside it.
  await place('9-b', 'charcoal-20261205', 'charcoal-0', seed, (size, fixtures) => {
    const b = around('basin', 0.35)(size, fixtures);
    const up = Math.min(b.top, Math.round(b.height * 0.6));
    return { ...b, top: b.top - up, height: b.height + up };
  });
  // 2-a: the thin basin on the left wall (the step-66 box).
  await place('2-a', 'thin-basin', 'l-beige-0', seed, () => ({
    left: 140,
    top: 270,
    width: 280,
    height: 300,
  }));
}
console.log('sheets →', outDir);
