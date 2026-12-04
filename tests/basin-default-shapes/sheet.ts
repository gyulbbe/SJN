/**
 * Item 11-2's scoring sheets (docs/basin-default-shapes-20261205.md 4절): one PNG per dev place with the
 * 11번 class guide (the view to make), the product photo and the answers numbered 1–n in an order fixed
 * by the seed 96 (C0G2, M1 and M2; a place whose rule picked nothing shows M1 once). Which number is
 * which is only in key.json.
 *
 *   node tests/run-browser-test.mjs tests/basin-default-shapes/sheet.ts <out dir> [seed]
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { DEV } from '../basin-side/sets';
import { PREP_OUT } from './paths.mjs';
import { answerFile, type Input, type Method } from './files';

const outDir = process.argv[3];
if (!outDir) throw new Error('usage: sheet.ts <out dir> [seed]');
const SEED = Number(process.argv[4] ?? 1001);

/** mulberry32: the same order every time. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = random(96);
const CELL = 300,
  HEAD = 34,
  GAP = 8;
const VIEW = { left: '왼쪽', right: '오른쪽', back: '뒤' } as const;
const label = (text: string, width: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEAD}"><text x="8" y="24" font-family="Malgun Gothic" font-size="20">${text}</text></svg>`,
  );
const cell = async (file: string) =>
  sharp(file)
    .flatten({ background: '#ffffff' })
    .resize(CELL, CELL, { fit: 'contain', background: '#ffffff' })
    .png()
    .toBuffer();

const prepared = new Set(readdirSync(PREP_OUT));
mkdirSync(outDir, { recursive: true });
const key: Record<string, unknown>[] = [];
for (const [i, p] of DEV.entries()) {
  const place = `${p.id}-${p.view}`;
  if (!prepared.has(place)) throw new Error(`${place}: not prepared`);
  const input = JSON.parse(readFileSync(path.join(PREP_OUT, place, 'input.json'), 'utf8')) as Input;
  const order: Method[] = input.shape ? ['C0G2', 'M1', 'M2'] : ['C0G2', 'M1'];
  for (let k = order.length - 1; k > 0; k--) {
    const j = Math.floor(rand() * (k + 1));
    [order[k], order[j]] = [order[j], order[k]];
  }
  const answers = order.map((m) => answerFile(place, m, SEED));
  for (const a of answers) if (!existsSync(a)) throw new Error(`${a}: missing`);
  const files = [input.classGuide, input.ref, ...answers];
  const titles = ['방향 참고(가이드)', '제품 사진', ...order.map((_, k) => `답 ${k + 1}`)];
  const width = files.length * CELL + (files.length + 1) * GAP;
  const n = String(i + 1).padStart(2, '0');
  const top = `${n}. ${p.id} ${VIEW[p.view as keyof typeof VIEW]}`;
  const layers: OverlayOptions[] = [{ input: label(top, width), top: 0, left: 0 }];
  for (const [k, file] of files.entries()) {
    const left = GAP + k * (CELL + GAP);
    layers.push({ input: label(titles[k], CELL + GAP), top: HEAD, left });
    layers.push({ input: await cell(file), top: HEAD * 2, left });
  }
  await sharp({
    create: { width, height: HEAD * 2 + CELL + GAP, channels: 3, background: '#ffffff' },
  })
    .composite(layers)
    .png()
    .toFile(path.join(outDir, `place-${n}.png`));
  key.push({
    sheet: `place-${n}.png`,
    place,
    product: input.product,
    answers: Object.fromEntries(order.map((m, k) => [k + 1, m])),
    ...(input.shape ? { m2Shape: input.shape } : { note: 'M2 = M1 (no shape picked)' }),
  });
}
writeFileSync(
  path.join(outDir, 'key.json'),
  JSON.stringify(
    {
      seed: SEED,
      engine: 'local FLUX klein 4B',
      question:
        '답마다: 방향이 맞는가(왼쪽·오른쪽 옆모습, 뒤는 뒷모습) · 그 제품(사진)으로 보이는가 · 그대로 등록할 수 있는가',
      sheets: key,
    },
    null,
    1,
  ),
);
console.log(`${key.length} sheets in ${outDir}`);
