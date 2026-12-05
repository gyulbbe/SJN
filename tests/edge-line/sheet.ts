/**
 * Open issue 9-b, step 128 (docs/edge-line-20261206.md 6절): blind sheets for the supervisor. Per place: the
 * design and the answers (today and the candidates) in an order shuffled per place — whole at half size,
 * then the fixture's top edge at the original size and at four times. A second sheet has the answers in
 * reverse order (the swapped view). Which letter is which method: key.json only.
 *
 *   npx tsx tests/edge-line/sheet.ts <out dir> <name>=<suffix> ... -- <tree>:<answer>:<fixture> ...
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp, { type OverlayOptions, type Region } from 'sharp';
import { projectCapture } from '../../src/lib/ai-export/color';
import type { FluxInputLayout } from '../../src/lib/ai-export/contract';
import { outlineCrops } from '../../src/lib/ai-export/fixture-outline';
import type { FluxScene } from '../../src/lib/ai-export/scene-contract';
import { ROOT } from '../side-tile-ai/paths.mjs';

const argv = process.argv.slice(2);
const split = argv.indexOf('--');
const [outDir, ...pairs] = argv.slice(0, split);
const places = argv.slice(split + 1);
if (!outDir || pairs.length < 2 || split < 0 || !places.length)
  throw new Error('usage: sheet.ts <out dir> name=suffix ... -- tree:answer:fixture ...');
const methods = pairs.map((p) => p.split('=') as [string, string]);
mkdirSync(outDir, { recursive: true });
const HEAD = 28,
  GAP = 8,
  ZOOM = 4;
const label = (text: string, width: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEAD}"><text x="4" y="20" font-family="Malgun Gothic" font-size="16">${text}</text></svg>`,
  );
let seed = 128;
const random = () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};
const LETTERS = 'ABCDEFG';
const key: Record<string, Record<string, string>> = {};

async function sheet(
  file: string,
  title: string,
  columns: [string, Buffer][],
  crop: Region,
  size: { width: number; height: number },
) {
  const half = { width: Math.round(size.width / 2), height: Math.round(size.height / 2) };
  const cell = Math.max(half.width, crop.width * ZOOM);
  const W = columns.length * (cell + GAP) + GAP;
  const rowOne = HEAD + HEAD + half.height + GAP,
    rowFour = rowOne + HEAD + crop.height + GAP;
  const H = rowFour + HEAD + crop.height * ZOOM + GAP;
  const over: OverlayOptions[] = [{ input: label(title, W), left: 0, top: 0 }];
  for (const [c, [name, png]] of columns.entries()) {
    const left = GAP + c * (cell + GAP);
    const one = await sharp(png).extract(crop).png().toBuffer();
    over.push(
      { input: label(`${name} (전체 ½)`, cell), left, top: HEAD },
      { input: await sharp(png).resize(half.width, half.height).png().toBuffer(), left, top: 2 * HEAD },
      { input: label(`${name} 윗면 원래 크기`, cell), left, top: rowOne },
      { input: one, left, top: rowOne + HEAD },
      { input: label(`${name} 윗면 ${ZOOM}배`, cell), left, top: rowFour },
      {
        input: await sharp(one)
          .resize(crop.width * ZOOM, crop.height * ZOOM, { kernel: 'nearest' })
          .png()
          .toBuffer(),
        left,
        top: rowFour + HEAD,
      },
    );
  }
  await sharp({ create: { width: W, height: H, channels: 3, background: '#e4e4e4' } })
    .composite(over)
    .png()
    .toFile(join(outDir, file));
}

for (const [p, place] of places.entries()) {
  const [tree, id, fixtureText] = place.split(':');
  const fixture = Number(fixtureText);
  const root = join(ROOT as string, 'test-results', tree);
  const sceneDir = join(root, 'scenes', id.replace(/-\d+$/, ''));
  const { scene } = JSON.parse(readFileSync(join(sceneDir, 'grounding.json'), 'utf8')) as {
    scene: FluxScene;
  };
  const { layout } = JSON.parse(readFileSync(join(sceneDir, 'layout.json'), 'utf8')) as {
    layout: FluxInputLayout;
  };
  const first = await sharp(join(root, `refined-${methods[0][1]}`, `${id}.png`)).metadata();
  const size = { width: first.width!, height: first.height! };
  const crop = outlineCrops(scene.fixtures ?? [], size).find((c) => c.fixture === fixture)!;
  // Round the cut-out's top edge (as stages.ts): 8 rows above its first well-held row to 24 below.
  const cut = await sharp(join(root, 'cuts', `${id}-${fixture}.png`))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const widths = Array.from({ length: crop.height }, (_, y) => {
    let w = 0;
    const sy = Math.min(cut.info.height - 1, Math.floor(((y + 0.5) * cut.info.height) / crop.height));
    for (let x = 0; x < crop.width; x++) {
      const sx = Math.min(cut.info.width - 1, Math.floor(((x + 0.5) * cut.info.width) / crop.width));
      w += cut.data[(sy * cut.info.width + sx) * 4 + 3] >= 128 ? 1 : 0;
    }
    return w;
  });
  const widest = Math.max(...widths);
  const top = Math.max(0, widths.findIndex((w) => w >= widest / 5) - 8);
  const region = {
    left: crop.left,
    top: crop.top + top,
    width: crop.width,
    height: Math.min(32, crop.height - top),
  };
  const raw = await sharp(join(sceneDir, 'capture.png'))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const design = projectCapture(
    { width: raw.info.width, height: raw.info.height, data: new Uint8ClampedArray(raw.data) },
    layout,
    size,
  );
  const designPng = await sharp(Buffer.from(design.data), { raw: { ...size, channels: 4 } })
    .png()
    .toBuffer();
  const order = methods
    .map((m) => ({ m, r: random() }))
    .sort((a, b) => a.r - b.r)
    .map(({ m }) => m);
  const name = `p${String(p + 1).padStart(2, '0')}`;
  key[name] = { answer: `${tree}/${id}#${fixture}` };
  const answers: [string, Buffer][] = [];
  for (const [i, [method, suffix]] of order.entries()) {
    key[name][LETTERS[i]] = method;
    answers.push([LETTERS[i], readFileSync(join(root, `refined-${suffix}`, `${id}.png`))]);
  }
  const title = `${name} — 설계와 ${answers.map(([l]) => l).join('·')} (제품 윗면 가장자리의 어두운 선·밝은 테두리를 보세요)`;
  await sheet(`${name}.png`, title, [['설계', designPng], ...answers], region, size);
  await sheet(
    `${name}-swap.png`,
    `${title}, 순서 뒤집음`,
    [['설계', designPng], ...answers.reverse()],
    region,
    size,
  );
}
writeFileSync(join(outDir, 'key.json'), JSON.stringify(key, null, 1));
console.log('sheets →', outDir);
