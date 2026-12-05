/**
 * Item 7-a's blind sheets (step 120, docs/basin-hole-20261205.md 4절): per place the class guide, the
 * product photo and the three Cloudflare answers N1R / N1C1 / N1C2 numbered 1–3 in a shuffled order
 * (every method in every position equally often, basin-side sets.ts balancedOrders), and below them the
 * top of each answer (the inside of the bowl) at its own size. `place-NN-swap.png` shows the same
 * numbers in the opposite order. Seed 1001's nine places and seed 1002's three go to their own sheets;
 * the only key is <out>/key.json. No AI call.
 *
 *   node tests/run-browser-test.mjs tests/basin-hole/sheet.ts <out dir>
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';
import { RUNS } from '../basin-side/paths.mjs';
import { balancedOrders, holdout } from '../basin-side/sets';

const outDir = process.argv[3];
if (!outDir) throw new Error('usage: sheet.ts <out dir>');
mkdirSync(outDir, { recursive: true });
const manifest = JSON.parse(readFileSync(path.join(PREP, 'manifest.json'), 'utf8')) as Manifest;
const held = holdout(manifest);
const METHODS = ['N1R', 'N1C1', 'N1C2'] as const;
/** step-120's places by their held-out number (docs/basin-hole-20261205.md 5절). */
const SETS = [
  { seed: 1001, places: ['06', '07', '09', '01', '03', '08', '11', '12', '16'], prefix: 'place' },
  { seed: 1002, places: ['06', '07', '09'], prefix: 'seed1002-place' },
];

/** mulberry32: the same order every time. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const CELL = 300,
  HEAD = 34,
  GAP = 8;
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
/** The top of an answer, where the inside of the bowl is, at its own size. */
async function inside(file: string) {
  const { width, height } = await sharp(file).metadata();
  const h = Math.round(height! * (width! >= height! ? 0.5 : 0.32));
  const buf = await sharp(file)
    .flatten({ background: '#ffffff' })
    .extract({ left: 0, top: 0, width: width!, height: h })
    .png()
    .toBuffer();
  return { buf, width: width!, height: h };
}

const rand = random(120);
const key: Record<string, unknown>[] = [];
for (const set of SETS) {
  const orders = balancedOrders(set.places.length, METHODS, rand);
  for (const [i, nn] of set.places.entries()) {
    const p = held[Number(nn) - 1];
    if (p.view !== 'left') throw new Error(`${nn}: ${p.id} ${p.view}, expected a left side`);
    const product = manifest[p.id].other!;
    const order = orders[i];
    const answer = (m: string) => path.join(RUNS, 'cf', p.id, 'other', m, `${p.view}-${set.seed}.png`);
    for (const f of [product.guides.G!.left, product.photo, ...order.map(answer)])
      if (!existsSync(f)) throw new Error(`missing ${f}`);
    const tops = await Promise.all(order.map((m) => inside(answer(m))));
    const name = `${set.prefix}-${nn}`;
    for (const swap of [false, true]) {
      const shown = swap ? [2, 1, 0] : [0, 1, 2];
      const topRow = [product.guides.G!.left, product.photo, ...shown.map((k) => answer(order[k]))];
      const names = ['가이드', '사진', ...shown.map((k) => String(k + 1))];
      const topWidth = topRow.length * CELL + (topRow.length + 1) * GAP;
      const zoomWidth = shown.reduce((s, k) => s + tops[k].width + GAP, GAP);
      const zoomHeight = Math.max(...tops.map((t) => t.height));
      const width = Math.max(topWidth, zoomWidth);
      const height = 2 * HEAD + CELL + GAP + HEAD + zoomHeight + GAP;
      const over: OverlayOptions[] = [
        {
          input: label(
            `${name} · ${p.id} ${product.cd} 왼쪽 · seed ${set.seed}${swap ? ' · 순서 바꿈' : ''} · 사진에 없는 구멍 / 안쪽이 이상함 / 방향·종류 틀림`,
            width,
          ),
          left: 0,
          top: 0,
        },
      ];
      for (const [k, f] of topRow.entries()) {
        over.push({ input: label(names[k], CELL), left: GAP + k * (CELL + GAP), top: HEAD });
        over.push({ input: await cell(f), left: GAP + k * (CELL + GAP), top: 2 * HEAD });
      }
      const zoomTop = 2 * HEAD + CELL + GAP;
      let left = GAP;
      for (const k of shown) {
        over.push({ input: label(`${k + 1} 볼 안쪽(원래 크기)`, tops[k].width), left, top: zoomTop });
        over.push({ input: tops[k].buf, left, top: zoomTop + HEAD });
        left += tops[k].width + GAP;
      }
      await sharp({ create: { width, height, channels: 3, background: '#e4e4e4' } })
        .composite(over)
        .png()
        .toFile(path.join(outDir, `${name}${swap ? '-swap' : ''}.png`));
    }
    key.push({
      sheet: `${name}.png`,
      swap: `${name}-swap.png (같은 번호, 거꾸로 놓음)`,
      place: nn,
      class: p.id,
      product: product.cd,
      view: p.view,
      seed: set.seed,
      answers: Object.fromEntries(order.map((m, k) => [String(k + 1), m])),
    });
  }
}
writeFileSync(
  path.join(outDir, 'key.json'),
  JSON.stringify(
    {
      question:
        '곳마다 사진에 없는 구멍이 있는 답, 안쪽이 이상한 답(평평한 판, 입구 없음 등), 방향·종류가 틀린 답을 적어라.',
      rule: 'docs/basin-hole-20261205.md 4절: 구멍 3곳(06·07·09, seed 1001·1002)에서 후보가 구멍 없는 답을 N1R보다 많이 내고, 정상 6곳에서 O가 N1R보다 적지 않으면 통과',
      methods: {
        N1R: '지금 앱 N1을 다시 보냄',
        N1C1: 'C1 구멍 말 빼기',
        N1C2: 'C2 안쪽은 매끈',
      },
      layout: '가이드 | 사진 | 1 | 2 | 3, 아래에 답마다 볼 안쪽(원래 크기)',
      sheets: key,
    },
    null,
    1,
  ),
);
console.log(`${key.length} places → ${outDir}`);
