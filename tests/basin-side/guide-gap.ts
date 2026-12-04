/**
 * Step 88 막힘 picture (docs/basin-side-20261204.md 6절): N1 was checked with the trial's class guide
 * (tests/sanitary-guides, 23 basin shapes, never part of the app), while the app draws one of its four
 * basin forms. Per held-out place: the product photo · the app's guide (C0, its closest form) · N1's
 * guide (G) · N1's answer, at the same size. Existing pictures; the app's guide is drawn as prepare.ts
 * draws C0, for the held-out product's own size. No AI.
 *
 *   node tests/run-browser-test.mjs tests/basin-side/guide-gap.ts <out png>
 */
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import sharp, { type OverlayOptions } from 'sharp';
import { CLASSES } from '../sanitary-guides/classes';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';
import { APP_FORM, KOREAN_VIEW } from '../sanitary-guides/prompts';
import { RUNS } from './paths.mjs';

const outFile = process.argv[3];
if (!outFile) throw new Error('usage: guide-gap.ts <out png>');
const manifest = JSON.parse(readFileSync(path.join(PREP, 'manifest.json'), 'utf8')) as Manifest;
const FORM_KO: Record<string, string> = {
  'wall-round': '벽걸이 둥근 볼',
  'wall-rectangular': '벽걸이 사각 볼',
  'pedestal-round': '받침 둥근 볼',
  'pedestal-rectangular': '받침 사각 볼',
};
const ROWS = [
  { place: '01', id: 'B1', view: 'left', title: '01 · 검정 탑볼 사각(B1 84449), 왼쪽 옆모습', n1: 'O' },
  { place: '07', id: 'B7', view: 'left', title: '07 · 아래 수건 봉 벽걸이(B7 91731), 왼쪽 옆모습', n1: '△' },
  { place: '15', id: 'B19', view: 'back', title: '15 · 긴 받침 세면대(B19 42071), 뒷모습', n1: 'O' },
] as const;

/** The app's guide for the held-out product (prep drew C0 for the representative only), as prepare.ts draws it. */
async function appGuides(): Promise<Map<string, Buffer>> {
  const bundle = await build({
    entryPoints: ['tests/sanitary-guides/browser.ts'],
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'esm',
    logLevel: 'warning',
  });
  const server = createServer((req, res) => {
    if (req.url === '/app.js') {
      res.writeHead(200, { 'Content-Type': 'text/javascript' });
      res.end(bundle.outputFiles[0].text);
    } else {
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>');
    }
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
  const browser = await chromium.launch({
    channel: 'chrome',
    headless: true,
    args: ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu'],
  });
  const out = new Map<string, Buffer>();
  try {
    const page = await browser.newPage();
    await page.goto(`${origin}/`);
    for (const row of ROWS) {
      const drawn = await page.evaluate(
        async ({ cls, options }) => {
          const url = '/app.js';
          const app = (await import(url)) as {
            drawClass: (c: unknown, o: unknown) => Promise<{ direction: string; png: string }[]>;
          };
          return app.drawClass(cls, options);
        },
        {
          cls: CLASSES.find((c) => c.id === row.id)!,
          options: {
            sizeMm: manifest[row.id].other!.sizeMm,
            directions: [KOREAN_VIEW[row.view]],
            appForm: APP_FORM[row.id],
          },
        },
      );
      out.set(row.place, Buffer.from(drawn[0].png, 'base64'));
    }
  } finally {
    await browser.close();
    server.close();
  }
  return out;
}
const c0 = await appGuides();

const CELL = 300,
  GAP = 10,
  TITLE = 38,
  HEADER = 64;
const width = 4 * CELL + 5 * GAP;
const svg = (w: number, h: number, body: string) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${body}</svg>`);
const line = (text: string, y: number, size: number, bold = false) =>
  `<text x="4" y="${y}" font-family="Malgun Gothic" font-size="${size}"${bold ? ' font-weight="bold"' : ''}>${text}</text>`;
const cell = (file: string | Buffer) =>
  sharp(file)
    .flatten({ background: '#ffffff' })
    .resize(CELL, CELL, { fit: 'contain', background: '#ffffff' })
    .png()
    .toBuffer();

const heads = [
  ['제품 사진', '(N1에는 보내지 않음)'],
  ['지금 앱의 가이드', '(세면대 모양 4가지 중 하나)'],
  ['N1을 시험한 가이드', '(시험 도구의 세면대 모양 23가지)'],
  ['N1 답', '(Cloudflare, seed 1001)'],
];
const layers: OverlayOptions[] = heads.map(([a, b], k) => ({
  input: svg(CELL, HEADER, line(a, 24, 20, true) + line(b, 52, 16)),
  left: GAP + k * (CELL + GAP),
  top: 4,
}));
let top = HEADER + GAP;
for (const row of ROWS) {
  const product = manifest[row.id].other!;
  const files = [
    product.ref,
    product.guides.G![row.view],
    path.join(RUNS, 'cf', row.id, 'other', 'N1', `${row.view}-1001.png`),
  ];
  for (const f of files) if (!existsSync(f)) throw new Error(`missing ${f}`);
  const inputs = [files[0], c0.get(row.place)!, files[1], files[2]];
  const form = FORM_KO[APP_FORM[row.id]];
  layers.push({
    input: svg(
      width,
      TITLE,
      line(`${row.title} — 지금 앱이라면 "${form}" · N1 판정 ${row.n1}`, 26, 20, true),
    ),
    left: GAP,
    top,
  });
  top += TITLE;
  const cells = await Promise.all(inputs.map(cell));
  cells.forEach((input, k) => layers.push({ input, left: GAP + k * (CELL + GAP), top }));
  top += CELL + 2 * GAP;
}
await sharp({ create: { width, height: top, channels: 3, background: '#eeeeee' } })
  .composite(layers)
  .png()
  .toFile(outFile);
console.log(`${ROWS.length} rows → ${outFile}`);
