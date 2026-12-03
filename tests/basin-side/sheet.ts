/**
 * The free stage's blind pairs (docs/basin-side-20261204.md 4절): for each BLIND place and candidate,
 * the class guide, the product photo, and the candidate's and G2's answers (seed 1001) as A and B in a
 * fixed shuffled order, one PNG a pair, with key.json beside them.
 *
 *   node tests/run-browser-test.mjs tests/basin-side/sheet.ts <out dir>
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';
import { RUNS } from './paths.mjs';
import { BLIND, BLIND_SEED, CANDIDATES } from './sets';

const outDir = process.argv[3];
if (!outDir) throw new Error('usage: sheet.ts <out dir>');
const manifest = JSON.parse(readFileSync(path.join(PREP, 'manifest.json'), 'utf8')) as Manifest;
const QUESTION = '이 제품의 옆모습(뒤는 뒷모습)으로 그대로 등록할 수 있는 쪽';

/** mulberry32: the same order every time. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const rand = random(83);
const answer = (id: string, view: string, method: string) =>
  method === 'N3'
    ? path.join(RUNS, 'n3', id, 'rep', 'N3', `${view}.png`)
    : path.join(RUNS, 'local', id, 'rep', method, `${view}-${BLIND_SEED}.png`);

const pairs = BLIND.flatMap((p) => CANDIDATES.map((candidate) => ({ ...p, candidate })));
for (let i = pairs.length - 1; i > 0; i--) {
  const j = Math.floor(rand() * (i + 1));
  [pairs[i], pairs[j]] = [pairs[j], pairs[i]];
}
const CELL = 380,
  HEAD = 34;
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
for (const [i, p] of pairs.entries()) {
  const product = manifest[p.id].rep!;
  const candidateFirst = rand() < 0.5;
  const [A, B] = candidateFirst ? [p.candidate, 'G2'] : ['G2', p.candidate];
  const files = [product.guides.G![p.view], product.ref, answer(p.id, p.view, A), answer(p.id, p.view, B)];
  for (const f of files) if (!existsSync(f)) throw new Error(`missing ${f}`);
  const names = ['가이드', '사진', 'A', 'B'];
  const width = 4 * CELL + 5 * 8;
  const name = `pair-${String(i + 1).padStart(2, '0')}.png`;
  await sharp({
    create: { width, height: 2 * HEAD + CELL + 8, channels: 3, background: '#e4e4e4' },
  })
    .composite([
      {
        input: label(`${name.slice(0, -4)} · ${p.id} ${product.cd} ${VIEW[p.view]} · ${QUESTION}`, width),
        left: 0,
        top: 0,
      },
      ...(
        await Promise.all(
          files.map(async (f, k) => [
            { input: label(names[k], CELL), left: 8 + k * (CELL + 8), top: HEAD },
            { input: await cell(f), left: 8 + k * (CELL + 8), top: 2 * HEAD },
          ]),
        )
      ).flat(),
    ])
    .png()
    .toFile(path.join(outDir, name));
  key.push({
    pair: name,
    class: p.id,
    product: product.cd,
    view: p.view,
    seed: BLIND_SEED,
    candidate: p.candidate,
    A,
    B,
  });
}
writeFileSync(
  path.join(outDir, 'key.json'),
  JSON.stringify(
    {
      question: QUESTION,
      answers: 'A / B / 둘 다 / 둘 다 아님, 그리고 쪽마다 방향 맞음·종류 같음·그대로 등록 가능',
      layout: '가이드 | 사진(등록 사진, 배경 지움) | A | B',
      pairs: key,
    },
    null,
    1,
  ),
);
console.log(`${pairs.length} pairs → ${outDir}`);
