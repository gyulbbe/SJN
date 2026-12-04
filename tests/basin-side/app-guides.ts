/**
 * Step 89 check (docs/basin-side-20261204.md 6절): the app's basin guide (renderDirectionGuides) against
 * the guides the trial sent, pixel for pixel, for every prepared basin class and product (the sanitary-
 * ware trial's prep, tests/sanitary-guides/prepare.ts):
 *   - G: the app with the class's shape (`shape`) and the nearest standard form, at the product's size;
 *   - C0: the app with only its standard form (no `shape`, as every material saved before), the
 *     representative's prepared C0 guide — the four old forms draw as before.
 * The two unprepared shapes (B9/B10 counter shelves) are drawn too and must not be empty. No AI.
 *
 *   node tests/run-browser-test.mjs tests/basin-side/app-guides.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import sharp from 'sharp';
import {
  BASIN_GUIDE_SHAPES,
  basinRequestForm,
  type BasinGuideShape,
} from '../../src/lib/direction-photo/basin-shape-names';
import { CLASSES, directionsOf } from '../sanitary-guides/classes';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';
import { APP_FORM, KOREAN_VIEW } from '../sanitary-guides/prompts';
import { OUT } from './paths.mjs';

const manifest = JSON.parse(readFileSync(path.join(PREP, 'manifest.json'), 'utf8')) as Manifest;
const VIEW_OF = Object.fromEntries(Object.entries(KOREAN_VIEW).map(([v, k]) => [k, v])) as Record<
  string,
  string
>;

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

/** Pixels that differ (any channel) and the largest channel difference, on white. */
async function compare(a: Buffer, b: string) {
  const [x, y] = await Promise.all(
    [a, readFileSync(b)].map((input) =>
      sharp(input).flatten({ background: '#ffffff' }).raw().toBuffer({ resolveWithObject: true }),
    ),
  );
  if (x.info.width !== y.info.width || x.info.height !== y.info.height)
    return { size: false, pixels: Infinity, max: 255 };
  let pixels = 0,
    max = 0;
  for (let i = 0; i < x.data.length; i += x.info.channels) {
    let d = 0;
    for (let c = 0; c < 3; c++) d = Math.max(d, Math.abs(x.data[i + c] - y.data[i + c]));
    if (d) pixels++;
    max = Math.max(max, d);
  }
  return { size: true, pixels, max };
}

type Line = { id: string; who: string; kind: 'G' | 'C0' | 'drawn'; shape: string; view: string } & Partial<
  Awaited<ReturnType<typeof compare>>
>;
const lines: Line[] = [];
const shapesSeen = new Set<string>();
try {
  const page = await browser.newPage();
  await page.goto(`${origin}/`);
  const draw = (input: unknown, directions: string[]) =>
    page.evaluate(
      async ({ input, directions }) => {
        const url = '/app.js';
        const app = (await import(url)) as {
          drawApp: (i: unknown, d: unknown) => Promise<{ direction: string; png: string }[]>;
        };
        return app.drawApp(input, directions);
      },
      { input, directions },
    );
  for (const c of CLASSES) {
    if (c.category !== 'basin') continue;
    const shape = (c.model as { shape: BasinGuideShape }).shape;
    const prepared = manifest[c.id];
    const directions = [...directionsOf(c)];
    if (!prepared) {
      // Not prepared (B9/B10): the app draws it, at the class's size, in every view.
      const drawn = await draw(
        {
          category: 'basin',
          form: basinRequestForm(shape),
          shape,
          sizeMm: c.sizeMm,
          installation: c.installation,
        },
        directions,
      );
      for (const g of drawn) {
        const { data, info } = await sharp(Buffer.from(g.png, 'base64'))
          .flatten({ background: '#ffffff' })
          .raw()
          .toBuffer({ resolveWithObject: true });
        let ink = 0;
        for (let i = 0; i < data.length; i += info.channels) if (data[i] < 240) ink++;
        lines.push({
          id: c.id,
          who: 'class',
          kind: 'drawn',
          shape,
          view: VIEW_OF[g.direction],
          size: true,
          pixels: ink,
          max: 0,
        });
      }
      if (drawn.length === directions.length && lines.slice(-drawn.length).every((l) => l.pixels! > 1000))
        shapesSeen.add(shape);
      continue;
    }
    for (const who of ['rep', 'other'] as const) {
      const product = prepared[who];
      if (!product) continue;
      const views = Object.keys(product.guides.G ?? {});
      const drawn = await draw(
        {
          category: 'basin',
          form: basinRequestForm(shape),
          shape,
          sizeMm: product.sizeMm,
          installation: c.installation,
        },
        views.map((v) => KOREAN_VIEW[v as keyof typeof KOREAN_VIEW]),
      );
      for (const g of drawn) {
        const view = VIEW_OF[g.direction];
        lines.push({
          id: c.id,
          who,
          kind: 'G',
          shape,
          view,
          ...(await compare(Buffer.from(g.png, 'base64'), product.guides.G![view])),
        });
      }
      const c0 = product.guides.C0;
      if (c0) {
        const form = APP_FORM[c.id];
        const old = await draw(
          { category: 'basin', form, sizeMm: product.sizeMm, installation: c.installation },
          Object.keys(c0).map((v) => KOREAN_VIEW[v as keyof typeof KOREAN_VIEW]),
        );
        for (const g of old) {
          const view = VIEW_OF[g.direction];
          lines.push({
            id: c.id,
            who,
            kind: 'C0',
            shape: form,
            view,
            ...(await compare(Buffer.from(g.png, 'base64'), c0[view])),
          });
        }
      }
    }
  }
} finally {
  await browser.close();
  server.close();
}

const equal = (l: Line) => l.size && l.pixels === 0;
const g = lines.filter((l) => l.kind === 'G'),
  c0 = lines.filter((l) => l.kind === 'C0');
for (const l of g) if (equal(l)) shapesSeen.add(l.shape);
for (const l of g) if (!equal(l)) shapesSeen.delete(l.shape);
const forms = new Set(c0.filter(equal).map((l) => l.shape));
for (const l of c0) if (!equal(l)) forms.delete(l.shape);
const summary = {
  G: `${g.filter(equal).length}/${g.length} guides equal`,
  C0: `${c0.filter(equal).length}/${c0.length} guides equal (forms ${[...forms].sort().join(', ')})`,
  drawn: lines.filter((l) => l.kind === 'drawn').map((l) => `${l.id} ${l.view} ${l.pixels}px`),
  shapes: `${shapesSeen.size}/${BASIN_GUIDE_SHAPES.length}`,
  different: lines.filter((l) => l.kind !== 'drawn' && !equal(l)),
};
writeFileSync(path.join(OUT, 'app-guides-step-89.json'), JSON.stringify({ summary, lines }, null, 2));
console.log(JSON.stringify(summary, null, 2));
if (summary.different.length || shapesSeen.size !== BASIN_GUIDE_SHAPES.length) process.exit(1);
