/**
 * Item 11-2's inputs for the dev set (docs/basin-default-shapes-20261205.md 3절), no AI: per place the
 * app's guide of the standard form a basin with no shape draws (C0G2 and M1), the app's guide of the
 * shape the rule picks (M2), the colour the material form reads from the registered photo's cut-out
 * and the three texts. Written to <OUT>/prep/<class>-<view>/ with input.json.
 *
 * Checks before anything is sent: where the standard form is the 11번 trial's C0 the app's guide is
 * that C0 pixel for pixel; where the rule picks the class's own shape the M2 guide is the trial's G
 * and its text the trial's N1.
 *
 *   node tests/run-browser-test.mjs tests/basin-default-shapes/prep.ts [dev|holdout]
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import sharp from 'sharp';
import { basinRequestForm, defaultBasinShape } from '../../src/lib/direction-photo/basin-shape-names';
import type { BasinColour } from '../../src/lib/direction-photo/categories/basin';
import { basinPrompt } from '../basin-side/methods';
import { DEV, holdout, type Place } from '../basin-side/sets';
import { CLASSES } from '../sanitary-guides/classes';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';
import { APP_FORM, KOREAN_VIEW, PHOTO_FROM } from '../sanitary-guides/prompts';
import { PREP_OUT } from './paths.mjs';
import { c0g2Prompt, m1Prompt, m2Prompt, type Basin } from './prompts';
import { autoBasinShape, type Installation } from './rule';

const setName = process.argv[3] ?? 'dev';
if (setName !== 'dev' && setName !== 'holdout') throw new Error('set: dev or holdout');
const manifest = JSON.parse(readFileSync(path.join(PREP, 'manifest.json'), 'utf8')) as Manifest;
const who = setName === 'dev' ? 'rep' : 'other';
const places: Place[] = setName === 'dev' ? DEV : holdout(manifest);

export const prepDir = (p: Place) => path.join(PREP_OUT, `${p.id}-${p.view}`);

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
const pixels = (png: Buffer | string) => sharp(png).flatten({ background: '#ffffff' }).raw().toBuffer();
try {
  const page = await browser.newPage();
  await page.goto(`${origin}/`);
  type App = {
    drawApp: (i: unknown, d: unknown) => Promise<{ direction: string; png: string }[]>;
    colourOf: (png: string) => Promise<string | undefined>;
  };
  const draw = (input: unknown, view: string) =>
    page
      .evaluate(
        async ({ input, direction }) => {
          const url = '/app.js';
          return ((await import(url)) as App).drawApp(input, [direction]);
        },
        { input, direction: KOREAN_VIEW[view as keyof typeof KOREAN_VIEW] },
      )
      .then(([g]) => Buffer.from(g.png, 'base64'));
  const checks: string[] = [];
  for (const p of places) {
    if (p.view === 'front') continue;
    const c = CLASSES.find((k) => k.id === p.id)!;
    const product = manifest[p.id][who]!;
    const installation = c.installation as Installation;
    const form = defaultBasinShape(installation);
    const basin: Basin = { view: p.view, installation, sizeMm: product.sizeMm, form };
    const colour = (await page.evaluate(async (png) => {
      const url = '/app.js';
      return ((await import(url)) as App).colourOf(png);
    }, readFileSync(product.cutout).toString('base64'))) as BasinColour;
    if (!colour) throw new Error(`${p.id}: no colour`);
    const shape = autoBasinShape(installation, product.sizeMm);
    const base = { category: 'basin', sizeMm: product.sizeMm, installation };
    const standardGuide = await draw({ ...base, form }, p.view);
    const shapeGuide = shape
      ? await draw({ ...base, form: basinRequestForm(shape), shape }, p.view)
      : undefined;
    // The trial's guides where they should be the same.
    const c0 = product.guides.C0?.[p.view];
    if (APP_FORM[p.id] === form && c0) {
      if (!(await pixels(standardGuide)).equals(await pixels(c0)))
        throw new Error(`${p.id} ${p.view}: standard guide is not the trial's C0`);
      checks.push(`${p.id} ${p.view} standard = C0`);
    }
    const classShape = (c.model as { shape?: string }).shape;
    if (shape && shape === classShape) {
      if (!(await pixels(shapeGuide!)).equals(await pixels(product.guides.G![p.view])))
        throw new Error(`${p.id} ${p.view}: M2 guide is not the trial's G`);
      if (m2Prompt(basin, shape, colour) !== basinPrompt(c, p.view, 'N1', product.sizeMm, colour))
        throw new Error(`${p.id} ${p.view}: M2 text is not the trial's N1`);
      checks.push(`${p.id} ${p.view} M2 = G, N1 text`);
    }
    const dir = prepDir(p);
    mkdirSync(dir, { recursive: true });
    writeFileSync(path.join(dir, 'standard.png'), standardGuide);
    if (shapeGuide) writeFileSync(path.join(dir, 'm2.png'), shapeGuide);
    const input = {
      id: p.id,
      view: p.view,
      who,
      product: product.cd,
      installation,
      sizeMm: product.sizeMm,
      form,
      shape: shape ?? null,
      colour,
      photoFrom: PHOTO_FROM[p.id],
      ref: product.ref,
      classGuide: product.guides.G![p.view],
      prompts: {
        C0G2: c0g2Prompt(basin, PHOTO_FROM[p.id]),
        M1: m1Prompt(basin, colour),
        ...(shape && { M2: m2Prompt(basin, shape, colour) }),
      },
    };
    writeFileSync(path.join(dir, 'input.json'), JSON.stringify(input, null, 1));
    console.log(`${p.id} ${p.view}: ${form}, M2 ${shape ?? '(= M1)'}, ${colour}`);
  }
  console.log(checks.join('\n'));
  if (!existsSync(PREP_OUT)) throw new Error('nothing written');
} finally {
  await browser.close();
  server.close();
}
