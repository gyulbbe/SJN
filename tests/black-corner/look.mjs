// Item 4-c (step 112): a picture sheet per scene: the design (capture) and the finished picture side by
// side, then each wall–wall corner of both at 1:1 (docs/black-corner-20261205.md 5절). No AI call.
//
// Usage: node tests/black-corner/look.mjs <out-dir> <tree>:<scene>-<seed>:<folder>[ …]
//   e.g. test-results/olive-spot/s105/app:black-0-777001:refined-m112
import { mkdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';

const [outDir, ...items] = process.argv.slice(2);
mkdirSync(resolve(outDir), { recursive: true });
const CROP = { w: 180, h: 240 };
const GAP = 12;
const label = (text, width) =>
  Buffer.from(
    `<svg width="${width}" height="28"><rect width="100%" height="100%" fill="white"/><text x="6" y="20" font-family="Arial" font-size="18">${text}</text></svg>`,
  );

for (const [n, item] of items.entries()) {
  const [tree, id, folder] = item.split(':');
  const scene = id.replace(/-\d+$/, '');
  const dir = join(tree, 'scenes', scene);
  const mask = await sharp(join(dir, 'mask.png'))
    .extractChannel(0)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { width: cw, height: ch } = mask.info;
  const regions = JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8')).regions;
  const isWall = (v) => v > 0 && v < 255 && regions[v - 1]?.kind === 'wall';
  // Each wall–wall corner line: the boundary x per row, kept at the rows' middle.
  const lines = {};
  for (let y = 0; y < ch; y++)
    for (let x = 1; x < cw; x++) {
      const a = mask.data[y * cw + x - 1],
        b = mask.data[y * cw + x];
      if (a !== b && isWall(a) && isWall(b))
        (lines[`${Math.min(a, b)}-${Math.max(a, b)}`] ??= []).push([x, y]);
    }
  const corners = Object.values(lines).map((pts) => pts[Math.floor(pts.length / 2)]);
  const saved = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8'));
  const layout = saved.layout ?? saved;
  const result = join(tree, folder, `${id}.png`);
  const meta = await sharp(result).metadata();
  const toResult = ([x, y]) => [
    ((x * layout.contentWidth) / cw + layout.x) * (meta.width / layout.width),
    ((y * layout.contentHeight) / ch + layout.y) * (meta.height / layout.height),
  ];
  const crop = async (file, [x, y]) => {
    const m = await sharp(file).metadata();
    const left = Math.max(0, Math.min(m.width - CROP.w, Math.round(x - CROP.w / 2))),
      top = Math.max(0, Math.min(m.height - CROP.h, Math.round(y - CROP.h / 2)));
    return sharp(file).removeAlpha().extract({ left, top, width: CROP.w, height: CROP.h }).png().toBuffer();
  };
  const W = 640;
  const design = await sharp(join(dir, 'capture.png')).removeAlpha().resize({ width: W }).png().toBuffer();
  const finished = await sharp(result).removeAlpha().resize({ width: W }).png().toBuffer();
  const dh = (await sharp(design).metadata()).height,
    fh = (await sharp(finished).metadata()).height;
  const top = 28 + Math.max(dh, fh) + GAP;
  const layers = [
    { input: label(`${n + 1}. ${id} — 설계 | 오늘 최종`, 2 * W + GAP), left: 0, top: 0 },
    { input: design, left: 0, top: 28 },
    { input: finished, left: W + GAP, top: 28 },
  ];
  let x = 0;
  for (const c of corners) {
    layers.push({ input: await crop(join(dir, 'capture.png'), c), left: x, top: top + 28 });
    layers.push({ input: await crop(result, toResult(c)), left: x + CROP.w + 4, top: top + 28 });
    x += 2 * CROP.w + 4 + GAP * 2;
  }
  layers.push({ input: label('모서리 원래 크기: 설계 | 오늘 최종', 2 * W + GAP), left: 0, top });
  await sharp({
    create: { width: 2 * W + GAP, height: top + 28 + CROP.h, channels: 3, background: 'white' },
  })
    .composite(layers)
    .jpeg({ quality: 92 })
    .toFile(join(resolve(outDir), `place-${String(n + 1).padStart(2, '0')}.jpg`));
  console.log(`place-${n + 1}`, id, corners.length, 'corners');
}
