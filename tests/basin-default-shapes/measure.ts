/**
 * Step 97 (docs/basin-default-shapes-20261205.md 7절): how often M2 (rule.ts autoBasinShape, the
 * registered values only) and M3 (m3BasinShape, those values and the registered photo's cut-out
 * outline) pick a basin's own shape among the app's 23, over every basin product of the 11번
 * catalogue with a size. The truth is the product's class shape (tests/sanitary-guides/classes.ts).
 * Dev (the 11번 dev set's ten representatives) and the rest are counted apart: exact / same family
 * (installation) / wrong. No pick (undefined) is the standard form for the installation.
 *
 * Writes <OUT>/measure.json and, for each rule, one picture of its wrong picks (product photo · its
 * class's front guide · the picked front guide, the app's renderDirectionGuides at the product's
 * size) to docs/plans/pictures/11-2/step-97/. No AI calls, no network.
 *
 *   node tests/run-browser-test.mjs tests/basin-default-shapes/measure.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import sharp, { type OverlayOptions } from 'sharp';
import {
  basinRequestForm,
  defaultBasinShape,
  isBasinGuideShape,
  type BasinGuideShape,
} from '../../src/lib/direction-photo/basin-shape-names';
import { appSize, readCatalog } from '../sanitary-guides/catalog';
import { CLASSES } from '../sanitary-guides/classes';
import { PHOTOS } from '../sanitary-guides/paths.mjs';
import { readOutline } from './outline';
import { CUTOUTS, OUT } from './paths.mjs';
import { autoBasinShape, grade, m3BasinShape, type Grade, type Installation, type Picked } from './rule';

export const DEV_PRODUCTS = [83901, 71818, 85231, 88101, 88091, 80744, 62121, 39984, 67936, 74252];
const PICTURES = path.resolve('docs/plans/pictures/11-2/step-97');

const catalog = readCatalog(PHOTOS);
type Row = {
  cd: number;
  cls: string;
  set: 'dev' | 'rest';
  installation: Installation;
  sizeMm: [number, number, number];
  truth: BasinGuideShape;
  m2: Picked;
  m3: Picked;
  m2Grade: Grade;
  m3Grade: Grade;
};
const rows: Row[] = [];
const skipped: { cd: number; cls: string; why: string }[] = [];
for (const c of CLASSES.filter((k) => k.category === 'basin')) {
  const truth = (c.model as { shape: BasinGuideShape }).shape;
  const installation = c.installation as Installation;
  for (const cd of c.members) {
    const sizeMm = appSize(c.kind, catalog.rows.get(cd)?.['규격'] ?? '');
    if (!sizeMm) {
      skipped.push({ cd, cls: c.id, why: '규격 없음' });
      continue;
    }
    const outline = await readOutline(path.join(CUTOUTS, `${cd}.png`));
    const standard = defaultBasinShape(installation);
    const m2 = autoBasinShape(installation, sizeMm) ?? standard;
    const m3 = m3BasinShape(installation, sizeMm, outline) ?? standard;
    rows.push({
      cd,
      cls: c.id,
      set: DEV_PRODUCTS.includes(cd) ? 'dev' : 'rest',
      installation,
      sizeMm,
      truth,
      m2,
      m3,
      m2Grade: grade(truth, m2),
      m3Grade: grade(truth, m3),
    });
  }
}
const count = (set: Row['set'], key: 'm2Grade' | 'm3Grade') => {
  const of = rows.filter((r) => r.set === set);
  const n = (g: Grade) => of.filter((r) => r[key] === g).length;
  return { total: of.length, exact: n('exact'), family: n('family'), wrong: n('wrong') };
};
const summary = {
  dev: { m2: count('dev', 'm2Grade'), m3: count('dev', 'm3Grade') },
  rest: { m2: count('rest', 'm2Grade'), m3: count('rest', 'm3Grade') },
};
mkdirSync(OUT, { recursive: true });
writeFileSync(path.join(OUT, 'measure.json'), JSON.stringify({ summary, skipped, rows }, null, 1));
console.log(JSON.stringify(summary));
console.log('skipped', skipped.map((s) => `${s.cls}:${s.cd}`).join(' '));

// Pictures of the wrong picks: front guides drawn by the app in a browser.
const bundle = await build({
  entryPoints: ['tests/basin-side/app-guides-page.ts'],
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
const CELL = 200,
  HEAD = 34,
  GAP = 12,
  PER_ROW = 3;
const esc = (t: string) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (t: string, width: number, height = HEAD, size = 16) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#fff"/><text x="6" y="${height - 10}" font-family="Malgun Gothic" font-size="${size}">${esc(t)}</text></svg>`,
  );
const fit = (input: Buffer | string) =>
  sharp(input)
    .flatten({ background: '#ffffff' })
    .resize(CELL, CELL, { fit: 'contain', background: '#ffffff' })
    .png()
    .toBuffer();
try {
  const page = await browser.newPage();
  await page.goto(`${origin}/`);
  const guide = async (r: Row, s: Picked) => {
    const base = { category: 'basin', sizeMm: r.sizeMm, installation: r.installation };
    const input = isBasinGuideShape(s)
      ? { ...base, form: basinRequestForm(s), shape: s }
      : { ...base, form: s };
    const [g] = await page.evaluate(
      async ({ input }) => {
        const url = '/app.js';
        type App = { drawApp: (i: unknown, d: unknown) => Promise<{ png: string }[]> };
        return ((await import(url)) as App).drawApp(input, ['정면']);
      },
      { input },
    );
    return Buffer.from(g.png, 'base64');
  };
  mkdirSync(PICTURES, { recursive: true });
  for (const key of ['m2', 'm3'] as const) {
    const wrong = rows.filter((r) => r[`${key}Grade`] === 'wrong');
    const blockW = CELL * 3 + GAP * 2,
      blockH = HEAD + CELL + 22;
    const width = PER_ROW * blockW + (PER_ROW + 1) * GAP * 2;
    const lines = Math.max(1, Math.ceil(wrong.length / PER_ROW));
    const height = HEAD + 22 + lines * (blockH + GAP * 2);
    const layers: OverlayOptions[] = [
      {
        input: text(
          `${key.toUpperCase()} 틀린 것 ${wrong.length}개 (제품 사진 · 실제 종류 가이드 · 고른 가이드, 정면)`,
          width,
          HEAD,
          20,
        ),
        top: 0,
        left: 0,
      },
    ];
    for (const [i, r] of wrong.entries()) {
      const left = GAP * 2 + (i % PER_ROW) * (blockW + GAP * 2);
      const top = HEAD + 22 + Math.floor(i / PER_ROW) * (blockH + GAP * 2);
      layers.push({
        input: text(
          `${r.cls} ${r.cd} · ${r.set === 'dev' ? '개발' : '나머지'} · ${r.sizeMm.join('×')}`,
          blockW,
        ),
        top,
        left,
      });
      const photo = catalog.photos.get(r.cd)![0];
      const cells = [await fit(photo), await fit(await guide(r, r.truth)), await fit(await guide(r, r[key]))];
      cells.forEach((input, k) => layers.push({ input, top: top + HEAD, left: left + k * (CELL + GAP) }));
      layers.push({
        input: text(`사진 | 실제 ${r.truth} | 고른 ${r[key]}`, blockW, 22, 13),
        top: top + HEAD + CELL,
        left,
      });
    }
    await sharp({ create: { width, height, channels: 3, background: '#ffffff' } })
      .composite(layers)
      .png()
      .toFile(path.join(PICTURES, `${key}-wrong.png`));
    console.log(`${key}: ${wrong.length} wrong → ${key}-wrong.png`);
  }
} finally {
  await browser.close();
  server.close();
}
