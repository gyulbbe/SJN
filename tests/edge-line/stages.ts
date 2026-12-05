/**
 * Open issue 9-b, step 128 (docs/edge-line-20261206.md 3절), no AI call: the top of a fixture through the
 * fixture steps — colour stage | after the ceramics' lightness | after the edge step | final | the
 * cut-out's alpha (white = held) — at four times its size, from a REFINE_STAGES=1 run.
 *
 *   npx tsx tests/edge-line/stages.ts <suffix> <out dir> <tree>:<answer>:<fixture> ...
 */
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { outlineCrops } from '../../src/lib/ai-export/fixture-outline';
import type { FluxScene } from '../../src/lib/ai-export/scene-contract';
import { ROOT } from '../side-tile-ai/paths.mjs';

const [suffix, outDir, ...places] = process.argv.slice(2);
if (!suffix || !outDir || !places.length)
  throw new Error('usage: stages.ts <suffix> <out dir> tree:answer:fixture ...');
mkdirSync(outDir, { recursive: true });
const HEAD = 28,
  GAP = 6,
  ZOOM = 4;
const label = (text: string, width: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEAD}"><text x="4" y="20" font-family="Malgun Gothic" font-size="15">${text}</text></svg>`,
  );
for (const place of places) {
  const [tree, id, fixtureText] = place.split(':');
  const fixture = Number(fixtureText);
  const root = join(ROOT as string, 'test-results', tree);
  const file = `${id}.png`;
  const { scene } = JSON.parse(
    readFileSync(join(root, 'scenes', id.replace(/-\d+$/, ''), 'grounding.json'), 'utf8'),
  ) as { scene: FluxScene };
  const size = await sharp(join(root, 'original', file)).metadata();
  const crop = outlineCrops(scene.fixtures ?? [], { width: size.width!, height: size.height! }).find(
    (c) => c.fixture === fixture,
  )!;
  // The cut-out's alpha on the answer's grid, as refine.ts reads it.
  const cut = await sharp(join(root, 'cuts', `${id}-${fixture}.png`))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const alpha = Buffer.alloc(crop.width * crop.height);
  for (let y = 0; y < crop.height; y++)
    for (let x = 0; x < crop.width; x++) {
      const sx = Math.min(cut.info.width - 1, Math.floor(((x + 0.5) * cut.info.width) / crop.width)),
        sy = Math.min(cut.info.height - 1, Math.floor(((y + 0.5) * cut.info.height) / crop.height));
      alpha[y * crop.width + x] = cut.data[(sy * cut.info.width + sx) * 4 + 3];
    }
  // Round the cut-out's top edge: from 8 rows above its first well-held row (alpha ≥ 128, ignoring a
  // thin tap: the first row at least a fifth of the cut-out's widest row) to 24 rows below.
  const widths = Array.from({ length: crop.height }, (_, y) => {
    let w = 0;
    for (let x = 0; x < crop.width; x++) w += alpha[y * crop.width + x] >= 128 ? 1 : 0;
    return w;
  });
  const widest = Math.max(...widths);
  const first = Math.max(
    0,
    widths.findIndex((w) => w >= widest / 5),
  );
  const top = Math.max(0, first - 8);
  const region = {
    left: crop.left,
    top: crop.top + top,
    width: crop.width,
    height: Math.min(32, crop.height - top),
  };
  const columns: [string, Buffer][] = [];
  for (const [name, dir] of [
    ['색 단계', `refined-${suffix}-colour`],
    ['밝기 뒤', `refined-${suffix}-light`],
    ['가장자리 뒤', `refined-${suffix}-edges`],
    ['최종', `refined-${suffix}`],
  ])
    columns.push([
      name,
      // The lightness step writes no picture when it changed nothing: then the colour stage's.
      await sharp(
        existsSync(join(root, dir, file))
          ? join(root, dir, file)
          : join(root, `refined-${suffix}-colour`, file),
      )
        .extract(region)
        .png()
        .toBuffer(),
    ]);
  columns.push([
    '조각 알파',
    await sharp(alpha, { raw: { width: crop.width, height: crop.height, channels: 1 } })
      .extract({ left: 0, top, width: region.width, height: region.height })
      .png()
      .toBuffer(),
  ]);
  const w = region.width * ZOOM,
    h = region.height * ZOOM;
  const over: OverlayOptions[] = [
    {
      input: label(
        `${tree} ${id} #${fixture} 윗부분 (x ${region.left}–${region.left + region.width}, y ${region.top}–${region.top + region.height}, ${ZOOM}배)`,
        columns.length * (w + GAP),
      ),
      left: 0,
      top: 0,
    },
  ];
  for (const [c, [name, png]] of columns.entries()) {
    over.push({ input: label(name, w), left: GAP + c * (w + GAP), top: HEAD });
    over.push({
      input: await sharp(png).resize(w, h, { kernel: 'nearest' }).png().toBuffer(),
      left: GAP + c * (w + GAP),
      top: 2 * HEAD,
    });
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
    .toFile(join(outDir, `${tree.split('/')[0].replace(/-\d+$/, '')}-${id}-${fixture}.png`));
}
console.log('stages →', outDir);
