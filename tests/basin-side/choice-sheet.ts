/**
 * The picture for the user's choice after step 86 (docs/basin-side-20261204.md 6절, step 87): three
 * held-out places, each row the product photo · N1 (AI photo) · N3 (render, no AI call) at the same
 * size, with the difference in plain words. Only existing pictures; before drawing, each place's photo,
 * N1 and N3 are checked to be the very cells of the blind sheet the verdict was given on (key.json).
 *
 *   node tests/run-browser-test.mjs tests/basin-side/choice-sheet.ts <blind-step-86 dir> <out png>
 */
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';
import { RUNS } from './paths.mjs';

const [blindDir, outFile] = process.argv.slice(3);
if (!blindDir || !outFile) throw new Error('usage: choice-sheet.ts <blind-step-86 dir> <out png>');
const manifest = JSON.parse(readFileSync(path.join(PREP, 'manifest.json'), 'utf8')) as Manifest;
type Sheet = { sheet: string; class: string; product: number; view: string; answers: Record<string, string> };
const key = JSON.parse(readFileSync(path.join(blindDir, 'key.json'), 'utf8')) as { sheets: Sheet[] };

const ROWS = [
  {
    sheet: 'a/place-01.png',
    title: '01 · 검정 사각 세면대(B1 84449), 왼쪽 옆모습',
    lines: ['둘 다 맞음. 두 그림 모두 검은색을 지켰고, 왼쪽 옆에서 본 각진 사각 볼 모양이다.'],
  },
  {
    sheet: 'a/place-07.png',
    title: '07 · 아래 수건 봉이 달린 벽걸이 세면대(B7 91731), 왼쪽 옆모습',
    lines: [
      'N3만 맞음. N1은 아래 봉은 맞지만, 볼 안쪽 벽에 사진에 없는 큰 둥근 구멍을 더했다.',
      'N3는 옆 모양과 아래 금속 봉이 그대로 맞는다.',
    ],
  },
  {
    sheet: 'b/place-19.png',
    title: '19 · 바닥에 서는 기둥형 세면대(B22 68115), 뒷모습',
    lines: [
      'N1만 맞음. N1은 넓은 흰 뒷면과 얇은 위쪽 입구가 보인다.',
      'N3는 모양은 맞지만 몸통 전체가 중간 회색이라 흰 도기로 보기 어렵다.',
    ],
  },
];

// The blind sheet's cells (holdout-sheet.ts): CELL 300, HEAD 34, GAP 8; photo in column 1, answers from 2.
const SHEET_CELL = 300,
  SHEET_HEAD = 34,
  SHEET_GAP = 8;
const sheetCell = (file: string) =>
  sharp(file)
    .flatten({ background: '#ffffff' })
    .resize(SHEET_CELL, SHEET_CELL, { fit: 'contain', background: '#ffffff' })
    .raw()
    .toBuffer();
const cropOf = (sheet: string, column: number) =>
  sharp(sheet)
    .extract({
      left: SHEET_GAP + column * (SHEET_CELL + SHEET_GAP),
      top: 2 * SHEET_HEAD,
      width: SHEET_CELL,
      height: SHEET_CELL,
    })
    .removeAlpha()
    .raw()
    .toBuffer();

let linked = 0;
const rows = [];
for (const row of ROWS) {
  const entry = key.sheets.find((s) => s.sheet === row.sheet);
  if (!entry) throw new Error(`${row.sheet}: not in key.json`);
  const product = manifest[entry.class].other!;
  if (product.cd !== entry.product) throw new Error(`${row.sheet}: product ${product.cd} ≠ ${entry.product}`);
  const numberOf = (method: string) =>
    Number(Object.entries(entry.answers).find(([, m]) => m === method)![0]);
  const files = {
    photo: product.ref,
    N1: path.join(RUNS, 'cf', entry.class, 'other', 'N1', `${entry.view}-1001.png`),
    N3: path.join(RUNS, 'n3', entry.class, 'other', 'N3', `${entry.view}.png`),
  };
  const columns = { photo: 1, N1: 1 + numberOf('N1'), N3: 1 + numberOf('N3') };
  for (const what of ['photo', 'N1', 'N3'] as const) {
    if (!existsSync(files[what])) throw new Error(`missing ${files[what]}`);
    const same = (await sheetCell(files[what])).equals(
      await cropOf(path.join(blindDir, row.sheet), columns[what]),
    );
    if (!same) throw new Error(`${row.sheet} ${what}: the sheet's cell is not ${files[what]}`);
    linked++;
  }
  rows.push({ ...row, files });
}

const CELL = 360,
  GAP = 12,
  TITLE = 40,
  LINE = 28,
  HEADER = 44;
const width = 3 * CELL + 4 * GAP;
const text = (lines: { text: string; size: number; bold?: boolean }[], w: number, lineHeight: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${lines.length * lineHeight}">${lines
      .map(
        (l, i) =>
          `<text x="4" y="${i * lineHeight + l.size + 4}" font-family="Malgun Gothic" font-size="${l.size}"${l.bold ? ' font-weight="bold"' : ''}>${l.text}</text>`,
      )
      .join('')}</svg>`,
  );
const cell = (file: string) =>
  sharp(file)
    .flatten({ background: '#ffffff' })
    .resize(CELL, CELL, { fit: 'contain', background: '#ffffff' })
    .png()
    .toBuffer();

const layers: OverlayOptions[] = [];
const heads = ['제품 사진(등록된 사진)', 'N1 · AI 사진', 'N3 · 렌더(AI 호출 없음)'];
heads.forEach((h, k) =>
  layers.push({
    input: text([{ text: h, size: 22, bold: true }], CELL, HEADER),
    left: GAP + k * (CELL + GAP),
    top: 6,
  }),
);
let top = HEADER + GAP;
for (const row of rows) {
  layers.push({
    input: text([{ text: row.title, size: 22, bold: true }], width - 2 * GAP, TITLE),
    left: GAP,
    top,
  });
  top += TITLE;
  const cells = await Promise.all([row.files.photo, row.files.N1, row.files.N3].map(cell));
  cells.forEach((input, k) => layers.push({ input, left: GAP + k * (CELL + GAP), top }));
  top += CELL + 6;
  layers.push({
    input: text(
      row.lines.map((t) => ({ text: t, size: 19 })),
      width - 2 * GAP,
      LINE,
    ),
    left: GAP,
    top,
  });
  top += row.lines.length * LINE + 2 * GAP;
}
await sharp({ create: { width, height: top, channels: 3, background: '#eeeeee' } })
  .composite(layers)
  .png()
  .toFile(outFile);
console.log(`${linked}/9 cells linked (photo, N1, N3 × 3 places) → ${outFile}`);
