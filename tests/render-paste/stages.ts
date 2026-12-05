/**
 * Open issue 2-d, step 124 (docs/render-paste-20261205.md 2절), no AI call: stage pictures of the C2 render
 * paste round each basin cause.ts measures — design (the capture, shifted as refine shifts) | AI original
 * | after the joints step | after the colour step | final | final with the render outline (red) — at
 * twice their size, the basin and its foot.
 * The joints and colour stages are those of the second pass (current-refine.ts `again`, without the
 * put-back basin's cut-out): the final equals that pass outside the outline.
 *
 *   npx tsx tests/render-paste/stages.ts <suffix> <out dir>   (suffix: a REFINE_STAGES=1 run, e.g. d124)
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import type { Pixels } from '../../src/lib/ai-export/color';
import { CERAMIC_KINDS, fixtureMask } from '../../src/lib/ai-export/fixture-light';
import { DARK_WALL, RESHAPED, sceneOf } from './cause';

const [suffix, outDir] = process.argv.slice(2);
if (!suffix || !outDir) throw new Error('usage: stages.ts <suffix> <out dir>');
mkdirSync(outDir, { recursive: true });
const HEAD = 28,
  GAP = 6,
  ZOOM = 2,
  MARGIN = 14;
const label = (text: string, width: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEAD}"><text x="4" y="20" font-family="Malgun Gothic" font-size="15">${text}</text></svg>`,
  );
const raw = async (file: string) => {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) } as Pixels;
};
const toPng = (p: Pixels) =>
  sharp(Buffer.from(p.data.buffer, p.data.byteOffset, p.data.length), {
    raw: { width: p.width, height: p.height, channels: 4 },
  });

for (const [tree, id, fixture] of [...RESHAPED, ...DARK_WALL]) {
  const s = await sceneOf(tree, id, suffix);
  const { width, height } = s.size;
  const own = fixtureMask(s.render, s.fixtures).mask.data;
  const chosen = s.fixtures
    .map((x, index) => ({ x, index }))
    .filter(({ x }) => x.box && CERAMIC_KINDS.includes(x.kind));
  const k = chosen.findIndex((c) => c.index === fixture) + 1;
  let x0 = width,
    y0 = height,
    x1 = -1,
    y1 = -1;
  for (let i = 0; i < own.length; i++)
    if (own[i] === k) {
      const x = i % width,
        y = Math.floor(i / width);
      x0 = Math.min(x0, x);
      x1 = Math.max(x1, x);
      y0 = Math.min(y0, y);
      y1 = Math.max(y1, y);
    }
  const crop = {
    left: Math.max(0, x0 - MARGIN),
    top: Math.max(0, y0 - MARGIN),
    width: Math.min(width, x1 + MARGIN + 1) - Math.max(0, x0 - MARGIN),
    height: Math.min(height, y1 + MARGIN + 1) - Math.max(0, y0 - MARGIN),
  };
  // The design on the answer's grid: capture pixel from(i), as refine compares them.
  const design: Pixels = { width, height, data: new Uint8ClampedArray(width * height * 4) };
  for (let i = 0; i < width * height; i++) {
    const x = (i % width) - s.dx,
      y = Math.floor(i / width) - s.dy;
    if (x < 0 || y < 0 || x >= width || y >= height) continue;
    const j = y * width + x;
    for (let c = 0; c < 4; c++) design.data[i * 4 + c] = s.capture.data[j * 4 + c];
  }
  const lined: Pixels = { ...s.final, data: new Uint8ClampedArray(s.final.data) };
  for (let i = 0; i < own.length; i++) {
    if (own[i] !== k) continue;
    for (const j of [i - 1, i + 1, i - width, i + width])
      if (j >= 0 && j < own.length && own[j] !== k) lined.data.set([255, 0, 0, 255], j * 4);
  }
  const file = `${id}.png`;
  const columns: [string, Pixels][] = [
    ['설계', design],
    ['AI 원본', await raw(join(s.root, 'raw', file))],
    ['줄눈 단계', await raw(join(s.root, `refined-${suffix}-joints`, file))],
    ['색 단계', await raw(join(s.root, `refined-${suffix}-colour`, file))],
    ['최종', s.final],
    ['최종+렌더 선', lined],
  ];
  const w = crop.width * ZOOM,
    h = crop.height * ZOOM;
  const over: OverlayOptions[] = [
    {
      input: label(
        `${tree} ${id} (x ${crop.left}–${crop.left + crop.width}, y ${crop.top}–${crop.top + crop.height}, ${ZOOM}배)`,
        columns.length * (w + GAP),
      ),
      left: 0,
      top: 0,
    },
  ];
  for (const [c, [name, pic]] of columns.entries()) {
    const zoom = await toPng(pic).extract(crop).resize(w, h, { kernel: 'nearest' }).png().toBuffer();
    over.push({ input: label(name, w), left: GAP + c * (w + GAP), top: HEAD });
    over.push({ input: zoom, left: GAP + c * (w + GAP), top: 2 * HEAD });
  }
  await sharp({
    create: {
      width: GAP + columns.length * (w + GAP),
      height: 2 * HEAD + h + GAP,
      channels: 3,
      background: '#e4e4e4',
    },
  })
    .composite(over)
    .png()
    .toFile(join(outDir, `${tree.split('/')[0].replace(/-\d+$/, '')}-${id}.png`));
}
console.log('stages →', outDir);
