/**
 * Step 90's and 91's comparison sheets (docs/basin-side-20261204.md 6절): per place, the app's guide, the
 * registered product photo (its background taken off) and two answers A and B in a random order —
 * the app's N1 through the request path (app-n1-cf.test.ts, Cloudflare seed 1001) and the held-out
 * stage's G2 of the same place and seed (reused, no new call). Step 91 (`91` after the out dir): 01
 * again against G2 (its colour and direction), and 07's "고칠 점" answer against the held-out N1 answer
 * it changed (the hole in the bowl, the metal bar below). The order is only in <out>/key.json. A
 * place with no app answer gets no sheet (said in the key).
 *
 *   node tests/run-browser-test.mjs tests/basin-side/app-ab-sheet.ts <out dir> [91]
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
const STEP = process.argv[4] === '91' ? 91 : 90;
type Place = {
  place: string;
  id: string;
  view: 'left' | 'back';
  /** The two answers, the one through the app first: method → file under RUNS. */
  pair: [[string, string], [string, string]];
  question: string;
};
const GENERAL = '답마다 방향 맞음 · 세면대 종류 같음 · 그대로 등록 가능';
const app = (id: string, view: string, dir = 'N1') =>
  path.join('cf-app', id, 'other', dir, `${view}-1001.png`);
const held = (id: string, view: string, method: string) =>
  path.join('cf', id, 'other', method, `${view}-1001.png`);
const PLACES: Place[] =
  STEP === 90
    ? [
        { place: '01', id: 'B1', view: 'left', question: GENERAL },
        { place: '15', id: 'B19', view: 'back', question: GENERAL },
      ].map((p) => ({
        ...(p as Omit<Place, 'pair'>),
        pair: [
          ['N1-app', app(p.id, p.view)],
          ['G2', held(p.id, p.view, 'G2')],
        ],
      }))
    : [
        {
          place: '01',
          id: 'B1',
          view: 'left',
          question: '색(사진의 제품 색) · 방향(왼쪽 옆모습) 맞음 · 그대로 등록 가능',
          pair: [
            ['N1-app', app('B1', 'left')],
            ['G2', held('B1', 'left', 'G2')],
          ],
        },
        {
          place: '07',
          id: 'B7',
          view: 'left',
          question: '볼 안쪽 둥근 구멍 없음 · 아래 금속 봉 그대로 · 그대로 등록 가능',
          pair: [
            ['N1-fix', app('B7', 'left', 'N1-fix')],
            ['N1', held('B7', 'left', 'N1')],
          ],
        },
      ];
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
  const answers = Object.fromEntries(p.pair.map(([m, f]) => [m, path.join(RUNS, f)]));
  const [first, second] = p.pair.map(([m]) => m);
  if (!existsSync(answers[first])) {
    missing.push(p.place);
    continue;
  }
  const guide = path.join(OUT, 'app-n1', p.place, 'guide.png');
  const order = randomInt(2) ? [first, second] : [second, first];
  const files = [guide, product.ref, answers[order[0]], answers[order[1]]];
  for (const f of files) if (!existsSync(f)) throw new Error(`missing ${f}`);
  const names = ['가이드', '사진', 'A', 'B'];
  const width = files.length * CELL + (files.length + 1) * GAP;
  const name = `place-${p.place}.png`;
  await sharp({ create: { width, height: 2 * HEAD + CELL + GAP, channels: 3, background: '#e4e4e4' } })
    .composite([
      {
        input: label(`${p.place} · ${p.id} ${product.cd} ${VIEW[p.view]} · ${p.question}`, width),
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
    question: p.question,
    answers: { A: order[0], B: order[1] },
  });
}
writeFileSync(
  path.join(outDir, 'key.json'),
  JSON.stringify(
    {
      question:
        STEP === 90
          ? `${GENERAL}(이 제품의 옆모습·뒷모습으로)`
          : '장소마다 시트 위 줄의 질문(01: 색·방향, 07: 구멍 없음·봉 그대로)',
      layout: '가이드(앱) | 사진(등록 사진, 배경 지움) | A | B',
      methods: {
        'N1-app': `앱 요청 경로의 N1(가이드만, 색 문장), 지시 ${STEP} Cloudflare`,
        G2: '3단계 G2 답 재사용(가이드 + 사진), 지시 86 Cloudflare',
        ...(STEP === 91 && {
          'N1-fix':
            "앱 요청 경로의 N1 고칠 점(가이드 + 3단계 N1 답을 image 1로, '볼 안쪽의 둥근 구멍은 빼고 아래 금속 봉은 그대로'), 지시 91 Cloudflare",
          N1: '3단계 N1 답(고치기 전, 같은 곳·seed), 지시 86 Cloudflare',
        }),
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
