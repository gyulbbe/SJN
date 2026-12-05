// Item 6-a (docs/attached-object-20261205.md 2절): per answer, design · the model's answer · today's
// final side by side, to count the objects attached to products that stay in the final. No AI call.
//
// Usage: node tests/attached-object/look.mjs [suffix=m116] [out=test-results/attached-object/look]
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const suffix = process.argv[2] ?? 'm116';
const out = process.argv[3] ?? 'test-results/attached-object/look';
const ROOT = 'test-results/attached-object';
mkdirSync(out, { recursive: true });
const W = 496,
  H = 336;
const label = (t) =>
  Buffer.from(
    `<svg width="${3 * W}" height="24"><rect width="100%" height="100%" fill="white"/><text x="6" y="18" font-family="Arial" font-size="16">${t}</text></svg>`,
  );
for (const tree of ['side', 'big', 'held']) {
  const app = join(ROOT, tree, 'app');
  const dir = join(app, `refined-${suffix}`);
  if (!existsSync(dir)) continue;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.png'))) {
    const scene = file.replace(/-\d+\.png$/, '');
    const pics = [join(app, 'scenes', scene, 'capture.png'), join(app, 'original', file), join(dir, file)];
    const tiles = await Promise.all(pics.map((p) => sharp(p).resize(W, H, { fit: 'fill' }).png().toBuffer()));
    await sharp({ create: { width: 3 * W, height: H + 24, channels: 3, background: 'white' } })
      .composite([
        { input: label(`${tree}/${file}  design | answer | final(${suffix})`), left: 0, top: 0 },
        ...tiles.map((input, i) => ({ input, left: i * W, top: 24 })),
      ])
      .jpeg({ quality: 88 })
      .toFile(join(out, `${tree}-${file.replace('.png', '.jpg')}`));
  }
}
console.log('done', out);
