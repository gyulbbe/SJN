// Item 6-a: per answer, the fixtures' area at the result's own size (the render's fixture region grown
// by 40 px): design · answer · final, to see small things attached to a product. No AI call.
//
// Usage: node tests/attached-object/zoom.mjs [suffix=m116] [out=test-results/attached-object/zoom] [root]
import { existsSync, mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const suffix = process.argv[2] ?? 'm116';
const out = process.argv[3] ?? 'test-results/attached-object/zoom';
const ROOT = process.argv[4] ?? 'test-results/attached-object';
mkdirSync(out, { recursive: true });
const GROW = 40;
for (const tree of ['side', 'big', 'held']) {
  const app = join(ROOT, tree, 'app');
  const dir = join(app, `refined-${suffix}`);
  if (!existsSync(dir)) continue;
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.png'))) {
    const scene = file.replace(/-\d+\.png$/, '');
    const final = await sharp(join(dir, file)).metadata();
    const W = final.width,
      H = final.height;
    const mask = await sharp(join(app, 'scenes', scene, 'mask.png'))
      .resize(W, H, { fit: 'fill', kernel: 'nearest' })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const ch = mask.info.channels;
    let x0 = W,
      y0 = H,
      x1 = -1,
      y1 = -1;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (mask.data[(y * W + x) * ch] === 255) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
    if (x1 < 0) continue;
    const box = {
      left: Math.max(0, x0 - GROW),
      top: Math.max(0, y0 - GROW),
    };
    box.width = Math.min(W, x1 + GROW + 1) - box.left;
    box.height = Math.min(H, y1 + GROW + 1) - box.top;
    const pics = [join(app, 'scenes', scene, 'capture.png'), join(app, 'original', file), join(dir, file)];
    const tiles = [];
    for (const p of pics) {
      const full = await sharp(p).resize(W, H, { fit: 'fill' }).png().toBuffer();
      tiles.push(await sharp(full).extract(box).png().toBuffer());
    }
    await sharp({
      create: { width: 3 * box.width + 20, height: box.height, channels: 3, background: 'white' },
    })
      .composite(tiles.map((input, i) => ({ input, left: i * (box.width + 10), top: 0 })))
      .jpeg({ quality: 90 })
      .toFile(join(out, `${tree}-${file.replace('.png', '.jpg')}`));
  }
}
console.log('done', out);
