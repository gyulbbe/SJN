/**
 * Step 90 (and 91: 07's "고칠 점", the earlier answer at the guide's size as previous.png), before the Cloudflare calls (docs/basin-side-20261204.md 6절): what the material form
 * would send for the two held-out places 01 (B1 84449, black vessel, 왼쪽) and 15 (B19 42071, long
 * pedestal, 뒤) with the class's guide shape picked: the app's guide (renderDirectionGuides with the
 * shape, at the product's size) and the colour the form reads from the registered photo's cut-out
 * (cutoutColour), and the spec the generator builds. Written to <OUT>/app-n1/<place>/{guide.png,
 * input.json}; the guide must be the trial's G pixel for pixel. No AI.
 *
 *   node tests/run-browser-test.mjs tests/basin-side/app-n1-prep.ts
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { basinRequestForm, type BasinGuideShape } from '../../src/lib/direction-photo/basin-shape-names';
import {
  directionPhotoFeedbackSchema,
  directionPhotoSpecSchema,
  tidyFeedbackText,
  type DirectionPhotoFeedback,
} from '../../src/lib/direction-photo/contract';
import { CLASSES } from '../sanitary-guides/classes';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';
import { KOREAN_VIEW } from '../sanitary-guides/prompts';
import { OUT, RUNS } from './paths.mjs';

export const APP_N1 = path.join(OUT, 'app-n1');
export const PLACES: {
  place: string;
  id: string;
  view: 'left' | 'back';
  /** Step 91: a real "고칠 점" of the held-out stage's N1 answer (seed 1001), the person's words only. */
  fix?: string;
}[] = [
  { place: '01', id: 'B1', view: 'left' },
  { place: '15', id: 'B19', view: 'back' },
  { place: '07', id: 'B7', view: 'left', fix: '볼 안쪽의 둥근 구멍은 빼고 아래 금속 봉은 그대로' },
];

const manifest = JSON.parse(readFileSync(path.join(PREP, 'manifest.json'), 'utf8')) as Manifest;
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
try {
  const page = await browser.newPage();
  await page.goto(`${origin}/`);
  type App = {
    drawApp: (i: unknown, d: unknown) => Promise<{ direction: string; png: string }[]>;
    colourOf: (png: string) => Promise<string | undefined>;
    previousOf: (png: string, width: number, height: number) => Promise<string>;
  };
  for (const p of PLACES) {
    const c = CLASSES.find((k) => k.id === p.id)!;
    const product = manifest[p.id].other!;
    const shape = (c.model as { shape: BasinGuideShape }).shape;
    const input = {
      category: 'basin',
      form: basinRequestForm(shape),
      shape,
      sizeMm: product.sizeMm,
      installation: c.installation,
    };
    const [guide] = await page.evaluate(
      async ({ input, direction }) => {
        const url = '/app.js';
        return ((await import(url)) as App).drawApp(input, [direction]);
      },
      { input, direction: KOREAN_VIEW[p.view] },
    );
    const colour = await page.evaluate(async (png) => {
      const url = '/app.js';
      return ((await import(url)) as App).colourOf(png);
    }, readFileSync(product.cutout).toString('base64'));
    const guidePng = Buffer.from(guide.png, 'base64');
    const [a, b] = await Promise.all(
      [guidePng, readFileSync(product.guides.G![p.view])].map((x) =>
        sharp(x).flatten({ background: '#ffffff' }).raw().toBuffer(),
      ),
    );
    if (!a.equals(b)) throw new Error(`${p.place}: the app's guide is not the trial's`);
    // The generator's spec for a side or back from a guide shape (direction-photo-generator.tsx).
    const spec = directionPhotoSpecSchema.parse({
      category: 'basin',
      form: basinRequestForm(shape),
      direction: p.view,
      installation: c.installation,
      sizeMm: product.sizeMm.map(Math.round),
      shape,
      colour,
    });
    const dir = path.join(APP_N1, p.place);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'guide.png'), guidePng);
    let feedback: DirectionPhotoFeedback | undefined;
    if (p.fix) {
      // The candidate to change: the held-out stage's N1 answer, at the guide's size as the form sends it.
      const earlier = path.join(RUNS, 'cf', p.id, 'other', 'N1', `${p.view}-1001.png`);
      const meta = await sharp(guidePng).metadata();
      const previous = await page.evaluate(
        async ({ png, width, height }) => {
          const url = '/app.js';
          return ((await import(url)) as App).previousOf(png, width, height);
        },
        { png: readFileSync(earlier).toString('base64'), width: meta.width!, height: meta.height! },
      );
      writeFileSync(path.join(dir, 'previous.png'), Buffer.from(previous, 'base64'));
      feedback = directionPhotoFeedbackSchema.parse({ fixes: [], text: tidyFeedbackText(p.fix) });
    }
    writeFileSync(
      path.join(dir, 'input.json'),
      JSON.stringify({ ...p, product: product.cd, seed: 1001, spec, ...(feedback && { feedback }) }, null, 1),
    );
    console.log(`${p.place} ${p.id} ${p.view}: guide = trial G, colour ${colour}`);
  }
} finally {
  await browser.close();
  server.close();
}
