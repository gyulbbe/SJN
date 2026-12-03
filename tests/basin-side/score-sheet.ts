/**
 * The Cloudflare stage's scoring sheets (docs/basin-side-20261204.md 5절, step 84): one PNG per DEV
 * place with the class guide, the product photo and four answers numbered 1–4 in a fixed shuffled
 * order (C0G2, G2 and N1 from Cloudflare at seed 1001, N3 the glazed render), with key.json beside them.
 *
 *   node tests/run-browser-test.mjs tests/basin-side/score-sheet.ts <out dir>
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';
import { RUNS } from './paths.mjs';
import { DEV } from './sets';

const outDir = process.argv[3];
if (!outDir) throw new Error('usage: score-sheet.ts <out dir>');
const manifest = JSON.parse(readFileSync(path.join(PREP, 'manifest.json'), 'utf8')) as Manifest;
const SEED = 1001;
const METHODS = ['C0G2', 'G2', 'N1', 'N3'] as const;
const answer = (id: string, view: string, method: string) =>
  method === 'N3'
    ? path.join(RUNS, 'n3', id, 'rep', 'N3', `${view}.png`)
    : path.join(RUNS, 'cf', id, 'rep', method, `${view}-${SEED}.png`);

/** mulberry32: the same order every time. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = random(84);
const CELL = 300,
  HEAD = 34,
  GAP = 8;
const VIEW = { left: '왼쪽', right: '오른쪽', back: '뒤', front: '정면' } as const;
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

mkdirSync(outDir, { recursive: true });
const key: Record<string, unknown>[] = [];
for (const [i, p] of DEV.entries()) {
  const product = manifest[p.id].rep!;
  const order = [...METHODS];
  for (let k = order.length - 1; k > 0; k--) {
    const j = Math.floor(rand() * (k + 1));
    [order[k], order[j]] = [order[j], order[k]];
  }
  const files = [product.guides.G![p.view], product.ref, ...order.map((m) => answer(p.id, p.view, m))];
  for (const f of files) if (!existsSync(f)) throw new Error(`missing ${f}`);
  const names = ['가이드', '사진', '1', '2', '3', '4'];
  const width = 6 * CELL + 7 * GAP;
  const name = `place-${String(i + 1).padStart(2, '0')}.png`;
  await sharp({ create: { width, height: 2 * HEAD + CELL + GAP, channels: 3, background: '#e4e4e4' } })
    .composite([
      {
        input: label(
          `${name.slice(0, -4)} · ${p.id} ${product.cd} ${VIEW[p.view]} · 답마다 방향 맞음 · 종류 같음 · 그대로 등록 가능`,
          width,
        ),
        left: 0,
        top: 0,
      },
      ...(
        await Promise.all(
          files.map(async (f, k) => [
            { input: label(names[k], CELL), left: GAP + k * (CELL + GAP), top: HEAD },
            { input: await cell(f), left: GAP + k * (CELL + GAP), top: 2 * HEAD },
          ]),
        )
      ).flat(),
    ])
    .png()
    .toFile(path.join(outDir, name));
  key.push({
    sheet: name,
    class: p.id,
    product: product.cd,
    view: p.view,
    seed: SEED,
    answers: Object.fromEntries(order.map((m, k) => [String(k + 1), m])),
  });
}
writeFileSync(
  path.join(outDir, 'key.json'),
  JSON.stringify(
    {
      question: '답마다 방향 맞음 · 종류 같음 · 그대로 등록 가능(이 제품의 옆모습·뒷모습으로)',
      rule: '5절: 후보가 14곳 중 10곳 이상 "방향·종류 모두 맞음 + 그대로 등록 가능"이고, 더 나은 기준선보다 3곳 이상 많으면 통과',
      layout: '가이드 | 사진(등록 사진, 배경 지움) | 1 | 2 | 3 | 4',
      sheets: key,
    },
    null,
    1,
  ),
);
console.log(`${key.length} sheets → ${outDir}`);
