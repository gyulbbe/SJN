/**
 * Open issue 2-d, step 124 (docs/render-paste-20261205.md 5절): blind sheets for the supervisor. Per answer
 * C2 puts back: the design and the answers (today · E1 · E2) in an order shuffled per place, whole (half
 * size), then the basin with its foot at the original size and at twice. A second sheet per place has the
 * answers in reverse order (the swapped view). Which letter is which method: key.json only.
 *
 *   npx tsx tests/render-paste/sheet.ts <out dir> <faces suffix> <name>=<suffix> ...
 *   e.g. sheet.ts docs/plans/pictures/2-d/blind-step-124 d124 now=r122 E1=pe1 E2=pe2
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp, { type OverlayOptions, type Region } from 'sharp';
import { CERAMIC_KINDS, fixtureMask } from '../../src/lib/ai-export/fixture-light';
import { RESHAPED, sceneOf } from './cause';

const [outDir, faces, ...pairs] = process.argv.slice(2);
if (!outDir || !faces || pairs.length < 2)
  throw new Error('usage: sheet.ts <out dir> <faces> name=suffix ...');
const methods = pairs.map((p) => p.split('=') as [string, string]);
mkdirSync(outDir, { recursive: true });
const HEAD = 28,
  GAP = 8,
  MARGIN = 20;
const label = (text: string, width: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEAD}"><text x="4" y="20" font-family="Malgun Gothic" font-size="16">${text}</text></svg>`,
  );
// A fixed shuffle (mulberry32), so the sheets can be made again the same.
let seed = 124;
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
  const W = Math.max(columns.length * (half.width + GAP), columns.length * (crop.width * 2 + GAP)) + GAP;
  const rowFull = HEAD,
    rowOne = rowFull + HEAD + half.height + GAP,
    rowTwo = rowOne + HEAD + crop.height + GAP;
  const H = rowTwo + HEAD + crop.height * 2 + GAP;
  const over: OverlayOptions[] = [{ input: label(title, W), left: 0, top: 0 }];
  for (const [c, [name, png]] of columns.entries()) {
    const full = await sharp(png).resize(half.width, half.height).png().toBuffer();
    const one = await sharp(png).extract(crop).png().toBuffer();
    const two = await sharp(one)
      .resize(crop.width * 2, crop.height * 2, { kernel: 'nearest' })
      .png()
      .toBuffer();
    over.push(
      { input: label(`${name} (전체 ½)`, half.width), left: GAP + c * (half.width + GAP), top: rowFull },
      { input: full, left: GAP + c * (half.width + GAP), top: rowFull + HEAD },
      {
        input: label(`${name} 원래 크기`, crop.width * 2),
        left: GAP + c * (crop.width * 2 + GAP),
        top: rowOne,
      },
      { input: one, left: GAP + c * (crop.width * 2 + GAP), top: rowOne + HEAD },
      { input: label(`${name} 2배`, crop.width * 2), left: GAP + c * (crop.width * 2 + GAP), top: rowTwo },
      { input: two, left: GAP + c * (crop.width * 2 + GAP), top: rowTwo + HEAD },
    );
  }
  await sharp({ create: { width: W, height: H, channels: 3, background: '#e4e4e4' } })
    .composite(over)
    .png()
    .toFile(join(outDir, file));
}

for (const [p, [tree, id, fixture]] of RESHAPED.entries()) {
  const s = await sceneOf(tree, id, methods[0][1], faces);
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
      [x0, x1, y0, y1] = [Math.min(x0, x), Math.max(x1, x), Math.min(y0, y), Math.max(y1, y)];
    }
  const left = Math.max(0, x0 - MARGIN),
    top = Math.max(0, y0 - MARGIN);
  const crop = {
    left,
    top,
    width: Math.min(width, x1 + MARGIN + 1) - left,
    height: Math.min(height, y1 + MARGIN + 1) - top,
  };
  // The design on the answer's grid (as refine projects it).
  const design = await sharp(
    Buffer.from(s.capture.data.buffer, s.capture.data.byteOffset, s.capture.data.length),
    {
      raw: { width, height, channels: 4 },
    },
  )
    .png()
    .toBuffer();
  const order = methods
    .map((m) => ({ m, r: random() }))
    .sort((a, b) => a.r - b.r)
    .map(({ m }) => m);
  const place = `p${String(p + 1).padStart(2, '0')}`;
  key[place] = { answer: `${tree}/${id}` };
  const answers: [string, Buffer][] = [];
  for (const [i, [name, suffix]] of order.entries()) {
    key[place][LETTERS[i]] = name;
    answers.push([
      LETTERS[i],
      await sharp(join(s.root, `refined-${suffix}`, `${id}.png`))
        .png()
        .toBuffer(),
    ]);
  }
  const title = `${place} — 설계와 ${answers.map(([l]) => l).join('·')} (세면대 아래 발끝·둘레·색을 보세요)`;
  await sheet(`${place}.png`, title, [['설계', design], ...answers], crop, s.size);
  await sheet(
    `${place}-swap.png`,
    `${title}, 순서 뒤집음`,
    [['설계', design], ...answers.reverse()],
    crop,
    s.size,
  );
}
writeFileSync(join(outDir, 'key.json'), JSON.stringify(key, null, 1));
console.log('sheets →', outDir);
