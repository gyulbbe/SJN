/**
 * Step 90's comparison sheets (docs/basin-side-20261204.md 6절): per place, the app's guide, the
 * registered product photo (its background taken off) and two answers A and B in a random order —
 * the app's N1 through the request path (app-n1-cf.test.ts, Cloudflare seed 1001) and the held-out
 * stage's G2 of the same place and seed (reused, no new call). The order is only in <out>/key.json.
 * A place with no app answer gets no sheet (said in the key).
 *
 *   node tests/run-browser-test.mjs tests/basin-side/app-ab-sheet.ts <out dir>
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomInt } from 'node:crypto';
import path from 'node:path';
import sharp from 'sharp';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';
import { OUT, RUNS } from './paths.mjs';

const outDir = process.argv[3];
if (!outDir) throw new Error('usage: app-ab-sheet.ts <out dir>');
const manifest = JSON.parse(readFileSync(path.join(PREP, 'manifest.json'), 'utf8')) as Manifest;
const PLACES = [
  { place: '01', id: 'B1', view: 'left' },
  { place: '15', id: 'B19', view: 'back' },
] as const;
const VIEW = { left: '왼쪽', back: '뒤' } as const;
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

mkdirSync(outDir, { recursive: true });
const sheets: Record<string, unknown>[] = [];
const missing: string[] = [];
for (const p of PLACES) {
  const product = manifest[p.id].other!;
  const answers = {
    'N1-app': path.join(RUNS, 'cf-app', p.id, 'other', 'N1', `${p.view}-1001.png`),
    G2: path.join(RUNS, 'cf', p.id, 'other', 'G2', `${p.view}-1001.png`),
  };
  if (!existsSync(answers['N1-app'])) {
    missing.push(p.place);
    continue;
  }
  const guide = path.join(OUT, 'app-n1', p.place, 'guide.png');
  const order = randomInt(2) ? (['N1-app', 'G2'] as const) : (['G2', 'N1-app'] as const);
  const files = [guide, product.ref, answers[order[0]], answers[order[1]]];
  for (const f of files) if (!existsSync(f)) throw new Error(`missing ${f}`);
  const names = ['가이드', '사진', 'A', 'B'];
  const width = files.length * CELL + (files.length + 1) * GAP;
  const name = `place-${p.place}.png`;
  await sharp({ create: { width, height: 2 * HEAD + CELL + GAP, channels: 3, background: '#e4e4e4' } })
    .composite([
      {
        input: label(
          `${p.place} · ${p.id} ${product.cd} ${VIEW[p.view]} · 답마다 방향 맞음 · 세면대 종류 같음 · 그대로 등록 가능`,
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
  sheets.push({
    sheet: name,
    class: p.id,
    product: product.cd,
    view: p.view,
    seed: 1001,
    answers: { A: order[0], B: order[1] },
  });
}
writeFileSync(
  path.join(outDir, 'key.json'),
  JSON.stringify(
    {
      question: '답마다 방향 맞음 · 세면대 종류 같음 · 그대로 등록 가능(이 제품의 옆모습·뒷모습으로)',
      layout: '가이드(앱) | 사진(등록 사진, 배경 지움) | A | B',
      methods: {
        'N1-app': '앱 요청 경로의 N1(가이드만, 색 문장), 지시 90 Cloudflare',
        G2: '3단계 G2 답 재사용(가이드 + 사진), 지시 86 Cloudflare',
      },
      sheets,
      ...(missing.length && { noSheet: missing }),
    },
    null,
    1,
  ),
);
console.log(
  `${sheets.length} sheet(s) → ${outDir}${missing.length ? `; no app answer: ${missing.join(', ')}` : ''}`,
);
