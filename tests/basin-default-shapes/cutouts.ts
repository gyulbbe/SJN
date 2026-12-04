/**
 * Step 97 (docs/basin-default-shapes-20261205.md 7절): every basin product of the 11번 catalogue cut
 * out of its first photo by the app's background removal (the local model, as tests/sanitary-guides/
 * prepare.ts does for its representatives), for the M3 rule's outline. Written to
 * <OUT>/cutouts/<product>.png; one already there is not made again. No AI calls, no network.
 *
 *   node tests/run-browser-test.mjs tests/basin-default-shapes/cutouts.ts
 */
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { build } from 'esbuild';
import { chromium } from 'playwright';
import { BACKGROUND_MODEL } from '../direction-photo-methods/paths.mjs';
import { readCatalog } from '../sanitary-guides/catalog';
import { CLASSES } from '../sanitary-guides/classes';
import { PHOTOS } from '../sanitary-guides/paths.mjs';
import { CUTOUTS } from './paths.mjs';

const catalog = readCatalog(PHOTOS);
const products = CLASSES.filter((c) => c.category === 'basin').flatMap((c) => c.members);

const server = createServer();
await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
const rewrite = (file: string, from: string, to: string) => {
  const source = readFileSync(file, 'utf8');
  if (!source.includes(from)) throw new Error(`${file}: ${from} 없음`);
  return source.replace(from, to);
};
// The app's background removal served from this machine (prepare.ts's plugin).
const local = {
  name: 'local-background-removal',
  setup(plugin: {
    onLoad: (
      options: { filter: RegExp },
      load: (args: { path: string }) => { contents: string; loader: 'ts' },
    ) => void;
  }) {
    plugin.onLoad({ filter: /background-removal[\\/]client\.ts$/ }, ({ path: file }) => ({
      contents: rewrite(
        file,
        "new URL('./worker.ts', import.meta.url)",
        "new URL('./worker.js', import.meta.url)",
      ),
      loader: 'ts',
    }));
    plugin.onLoad({ filter: /background-removal[\\/]model\.ts$/ }, ({ path: file }) => {
      const runtime = rewrite(
        file,
        "'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.29.0/dist/'",
        `'${origin}/'`,
      );
      const modelUrl =
        '`https://huggingface.co/${BACKGROUND_MODEL_ID}/resolve/${BACKGROUND_MODEL_REVISION}/onnx/';
      if (!runtime.includes(modelUrl)) throw new Error(`${file}: 모델 주소 없음`);
      return { contents: runtime.replace(modelUrl, '`' + origin + '/'), loader: 'ts' };
    });
  },
};
const bundles = new Map<string, string>();
for (const [route, entry] of [
  ['/bg/app.js', 'tests/sanitary-guides/browser.ts'],
  ['/bg/worker.js', 'src/lib/background-removal/worker.ts'],
] as const) {
  const result = await build({
    entryPoints: [entry],
    bundle: true,
    write: false,
    platform: 'browser',
    format: 'esm',
    logLevel: 'warning',
    plugins: [local],
  });
  bundles.set(route, result.outputFiles[0].text);
}
const runtime = path.resolve('node_modules/onnxruntime-web/dist');
server.on('request', (req, res) => {
  const route = new URL(req.url ?? '/', 'http://localhost').pathname;
  if (bundles.has(route)) {
    res.writeHead(200, { 'Content-Type': 'text/javascript' });
    res.end(bundles.get(route));
    return;
  }
  if (route === '/') {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end('<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>');
    return;
  }
  const name = path.basename(route);
  const file = path.join(name.endsWith('.onnx') ? BACKGROUND_MODEL : runtime, name);
  if (!existsSync(file)) {
    res.writeHead(404);
    res.end();
    return;
  }
  res.writeHead(200, {
    'Content-Type': file.endsWith('.wasm')
      ? 'application/wasm'
      : /\.m?js$/.test(file)
        ? 'text/javascript'
        : 'application/octet-stream',
    'Content-Length': statSync(file).size,
    'Access-Control-Allow-Origin': '*',
  });
  createReadStream(file).pipe(res);
});

mkdirSync(CUTOUTS, { recursive: true });
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: [
    '--enable-webgl',
    '--ignore-gpu-blocklist',
    '--use-angle=d3d11',
    '--enable-gpu',
    '--enable-unsafe-webgpu',
  ],
});
let made = 0;
try {
  const page = await browser.newPage();
  page.on('pageerror', (e) => console.log('[pageerror]', e.message));
  await page.goto(`${origin}/`);
  for (const cd of products) {
    const out = path.join(CUTOUTS, `${cd}.png`);
    const photo = catalog.photos.get(cd)?.[0];
    if (existsSync(out) || !photo) continue;
    const png = await page.evaluate(async (photo) => {
      type App = {
        encode: (b: Blob) => Promise<string>;
        BackgroundRemovalClient: new () => {
          run: (blob: Blob, onProgress: () => void) => Promise<{ blob: Blob }>;
          dispose: () => void;
        };
      };
      const url = '/bg/app.js';
      const app = (await import(url)) as App;
      const client = new app.BackgroundRemovalClient();
      try {
        const blob = new Blob([Uint8Array.from(atob(photo), (ch) => ch.charCodeAt(0))]);
        return app.encode((await client.run(blob, () => {})).blob);
      } finally {
        client.dispose();
      }
    }, readFileSync(photo).toString('base64'));
    writeFileSync(out, Buffer.from(png, 'base64'));
    made++;
    process.stdout.write('.');
  }
} finally {
  await browser.close();
  server.close();
}
console.log(`\n${made} cut out, ${products.length} basin products`);
