/**
 * N3 of the basin side-photo trial (docs/basin-side-20261204.md), no AI: each place's class guide
 * drawn glazed (guide-variants.ts look) in the product's median photo colour, at FLUX's answer size,
 * to <OUT>/runs/n3/<class>/<who>/N3/<view>.png.
 *
 *   node tests/run-browser-test.mjs tests/basin-side/ceramic.ts <dev|holdout>
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { CLASSES } from '../sanitary-guides/classes';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';
import { KOREAN_VIEW } from '../sanitary-guides/prompts';
import { RUNS } from './paths.mjs';
import { DEV, holdout } from './sets';
import { medianColour } from './swatch';

const setName = process.argv[3];
if (setName !== 'dev' && setName !== 'holdout') throw new Error('usage: ceramic.ts <dev|holdout>');
const manifest = JSON.parse(readFileSync(path.join(PREP, 'manifest.json'), 'utf8')) as Manifest;
const who = setName === 'dev' ? 'rep' : 'other';
const places = setName === 'dev' ? DEV : holdout(manifest);
const linear = (v: number) => {
  const s = v / 255;
  return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
};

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
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(`${origin}/`);
  for (const id of [...new Set(places.map((p) => p.id))]) {
    const c = CLASSES.find((k) => k.id === id)!;
    const product = manifest[id]?.[who];
    if (!product) throw new Error(`${id} ${who}: not prepared`);
    const views = places.filter((p) => p.id === id).map((p) => p.view);
    const srgb = await medianColour(product.cutout);
    const drawn = await page.evaluate(
      async ({ cls, options }) => {
        const url = '/app.js';
        const app = (await import(url)) as {
          drawClass: (c: unknown, o: unknown) => Promise<{ direction: string; png: string }[]>;
        };
        return app.drawClass(cls, options);
      },
      {
        cls: c,
        options: {
          sizeMm: product.sizeMm,
          directions: views.map((v) => KOREAN_VIEW[v]),
          ceramic: srgb.map(linear),
          scale: 2,
        },
      },
    );
    for (const view of views) {
      const g = drawn.find((d) => d.direction === KOREAN_VIEW[view]);
      if (!g) throw new Error(`${id}: no ${view}`);
      const out = path.join(RUNS, 'n3', id, who, 'N3', `${view}.png`);
      mkdirSync(path.dirname(out), { recursive: true });
      writeFileSync(out, Buffer.from(g.png, 'base64'));
    }
    console.log(id, who, srgb.join(','), views.join(','));
  }
} finally {
  await browser.close();
  server.close();
}
