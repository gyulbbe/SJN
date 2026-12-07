/**
 * Step 140 picture check, no AI call: docs/plans/pictures/hole-trace/step-140/check.png. Rows: B6 N1R
 * left-1003, the new answer B6 left n3, B12 rep N1 left-1001 (the rim below its left hole), the places of
 * q-trace-139-2. Columns: main 2938ddb (copy at test-results/hole-trace/basin-hole-2938ddb.ts) at the
 * original size and ×4, then today's app function (X + G2) the same.
 *   npx tsx tests/hole-trace/check-140.ts
 */
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { fillBasinHoles, findBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { RUNS } from './answers';

const OLD = '../../test-results/hole-trace/basin-hole-2938ddb';
const old = (await import(OLD)) as typeof import('../../src/lib/direction-photo/basin-hole');
const OUT = 'docs/plans/pictures/hole-trace/step-140';
mkdirSync(OUT, { recursive: true });
const APP = 'test-results/hole-trace/app';
const raw: Record<string, string> = {};
for (const p of readdirSync(APP).filter((p) => existsSync(join(APP, p, 'done.json'))))
  for (const r of JSON.parse(readFileSync(join(APP, p, 'done.json'), 'utf8')).requests as {
    n: number;
    raw?: string;
  }[])
    if (r.raw) raw[`${p}/n${r.n}`] = r.raw;
const text = (t: string, w: number, size = 20) =>
  Buffer.from(
    `<svg width="${w}" height="${size + 14}"><rect width="100%" height="100%" fill="white"/><text x="6" y="${size + 4}" font-family="Malgun Gothic, Arial" font-size="${size}">${t}</text></svg>`,
  );
const rows: [string, string][] = [
  ['세면대 ㄱ B6 N1R 1003: 메운 자리', join(RUNS, 'B6/other/N1R/left-1003.png')],
  ['세면대 ㄴ 새 답 B6 왼쪽 n3: 메운 자리', raw['B6-left/n3']],
  ['세면대 ㄷ B12 rep N1 1001: 볼 아래 테두리(왼쪽 구멍)', join(RUNS, 'B12/rep/N1/left-1001.png')],
];
const pad = 30,
  Z = 4,
  gap = 12;
const parts: OverlayOptions[] = [];
let top = 0,
  width = 0;
const tiles: { buf: Buffer; w: number; h: number }[][] = [];
for (const [, file] of rows) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width,
    h = info.height;
  const holes = findBasinHoles(data, w, h);
  const box = (holes.find((b) => b.box[0] < w / 2) ?? holes[0]).box;
  const x0 = Math.max(0, box[0] - pad),
    y0 = Math.max(0, box[1] - pad),
    cw = Math.min(w, box[2] + pad + 1) - x0,
    ch = Math.min(h, box[3] + pad + 1) - y0;
  const row: { buf: Buffer; w: number; h: number }[] = [];
  for (const px of [old.fillBasinHoles(data, w, h)!, fillBasinHoles(data, w, h)!]) {
    const crop = sharp(Buffer.from(px), { raw: { width: w, height: h, channels: 4 } })
      .removeAlpha()
      .extract({ left: x0, top: y0, width: cw, height: ch });
    row.push({ buf: await crop.clone().png().toBuffer(), w: cw, h: ch });
    row.push({
      buf: await crop
        .clone()
        .resize(cw * Z, ch * Z, { kernel: 'nearest' })
        .png()
        .toBuffer(),
      w: cw * Z,
      h: ch * Z,
    });
  }
  tiles.push(row);
}
const colW = [0, 1, 2, 3].map((c) => Math.max(...tiles.map((r) => r[c].w)));
width = colW.reduce((a, b) => a + b + gap, 0);
const heads = ['지금 main 2938ddb: 원래 크기 · ×4', '사용자 결정 2) X+G2, 앱 함수: 원래 크기 · ×4'];
parts.push({ input: text(heads[0], colW[0] + colW[1] + gap, 18), left: 0, top: 0 });
parts.push({ input: text(heads[1], colW[2] + colW[3] + gap, 18), left: colW[0] + colW[1] + 2 * gap, top: 0 });
top = 40;
for (let r = 0; r < rows.length; r++) {
  parts.push({ input: text(rows[r][0], width), left: 0, top });
  top += 40;
  let x = 0;
  for (let c = 0; c < 4; c++) {
    parts.push({ input: tiles[r][c].buf, left: x, top });
    x += colW[c] + gap;
  }
  top += Math.max(...tiles[r].map((t) => t.h)) + gap;
}
await sharp({ create: { width, height: top, channels: 3, background: '#ffffff' } })
  .composite(parts)
  .png()
  .toFile(join(OUT, 'check.png'));
console.log('check.png', width, top);
