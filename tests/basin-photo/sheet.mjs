// Backlog item 7, step 67: zoomed crops of each basin scene answer — design, today's app, and the
// candidates C1 (the prompt, its own answers in test-results/basin-photo-c1), C2 (shape back to the
// render below 0.85, refined-c2) and C3 (basin rim cleared, refined-c3). No AI call.
//   node tests/basin-photo/sheet.mjs
// Output: test-results/basin-photo/view/cand-<scene>.jpg (rows: seeds; columns as above)
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';

const BASE = join(ROOT, 'test-results', 'basin-photo', 'app');
const C1 = join(ROOT, 'test-results', 'basin-photo-c1', 'app');
const OUT = join(ROOT, 'test-results', 'basin-photo', 'view');
mkdirSync(OUT, { recursive: true });
/** Boxes (992 × 672 answer) around each basin: Z01L / LL-802 at 0° and 90°. */
export const BOXES = {
  'z-0': { left: 200, top: 380, width: 240, height: 270 },
  'z-90': { left: 380, top: 300, width: 260, height: 330 },
  'l-0': { left: 140, top: 270, width: 280, height: 300 },
  'l-90': { left: 320, top: 200, width: 300, height: 260 },
};
export const boxOf = (scene) => BOXES[`${scene[0]}-${scene.split('-').pop()}`];
const SCENES = [
  'z-white-0',
  'z-olive-0',
  'z-white-90',
  'z-olive-90',
  'l-white-0',
  'l-beige-0',
  'l-white-90',
  'l-beige-90',
];
const SEEDS = [424242, 777001];

export async function crop(file, box, width = 240) {
  const meta = await sharp(file).metadata();
  const base = meta.width === 992 ? sharp(file) : sharp(file).resize(992, 672, { fit: 'fill' });
  return sharp(await base.png().toBuffer())
    .extract(box)
    .resize(width, Math.round((width * box.height) / box.width))
    .png()
    .toBuffer();
}

if (process.argv[1] && import.meta.url.endsWith(process.argv[1].split(/[\\/]/).pop())) {
  for (const scene of SCENES) {
    const box = boxOf(scene);
    const h = Math.round((240 * box.height) / box.width);
    const tiles = [];
    for (const [row, seed] of SEEDS.entries()) {
      const file = `${scene}-${seed}.png`;
      const cols = [
        join(BASE, 'scenes', scene, 'input.png'),
        join(BASE, 'refined', file),
        join(C1, 'refined', file),
        join(BASE, 'refined-c2', file),
        join(BASE, 'refined-c3', file),
      ];
      for (const [col, f] of cols.entries())
        if (existsSync(f)) tiles.push({ input: await crop(f, box), left: col * 248, top: row * (h + 8) });
    }
    await sharp({ create: { width: 248 * 5, height: (h + 8) * 2, channels: 3, background: '#ffffff' } })
      .composite(tiles)
      .jpeg({ quality: 88 })
      .toFile(join(OUT, `cand-${scene}.jpg`));
  }
  console.log('sheets in', OUT);
}
