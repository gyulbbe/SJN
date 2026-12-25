// Step 190, no AI call: the app's finishing steps in Chromium give the picture node gives, on saved answers.
//   node tests/band-wall/browser-190.mjs <list.json>
import { build } from 'esbuild';
import { mkdir, unlink } from 'node:fs/promises';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { chromium } from '@playwright/test';

const refine = `export { refineCurrentResult } from './src/lib/ai-export/current-refine.ts';`;
await mkdir('test-results/runners', { recursive: true });
const outfile = resolve('test-results/runners', `browser-190-${process.pid}.mjs`);
const options = { bundle: true, format: 'esm', logLevel: 'warning' };
await build({
  ...options,
  stdin: {
    contents: `${refine} export { savedInput } from './tests/band-wall/input.ts';`,
    resolveDir: resolve('.'),
    loader: 'ts',
  },
  platform: 'node',
  packages: 'external',
  outfile,
});
const lib = await import(pathToFileURL(outfile).href);
await unlink(outfile).catch(() => {});
const page = await build({
  ...options,
  stdin: { contents: refine, resolveDir: resolve('.'), loader: 'ts' },
  platform: 'browser',
  write: false,
});

const browser = await chromium.launch();
try {
  const tab = await browser.newPage();
  let parts = [];
  await tab.route('http://check.test/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html>' });
    if (path === '/refine.js')
      return route.fulfill({ contentType: 'text/javascript', body: page.outputFiles[0].text });
    return route.fulfill({ contentType: 'application/octet-stream', body: parts[Number(path.slice(1))] });
  });
  await tab.goto('http://check.test/');
  let same = 0,
    moved = 0;
  const list = JSON.parse(readFileSync(process.argv[2], 'utf8'));
  for (const [root, id] of list) {
    const { input } = await lib.savedInput(root, id);
    parts = [];
    const facts = JSON.stringify(input, (_, value) => {
      if (!ArrayBuffer.isView(value)) return value;
      parts.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
      return { part: parts.length - 1, type: value.constructor.name };
    });
    const node = lib.refineCurrentResult(input);
    const shown = node.shown ?? input.raw;
    const hash = createHash('sha256').update(shown.data).digest('hex');
    const seen = await tab.evaluate(async (text) => {
      const { refineCurrentResult } = await import('/refine.js');
      const revive = async (value) => {
        if (!value || typeof value !== 'object') return value;
        if (value.type && typeof value.part === 'number')
          return new globalThis[value.type](await (await fetch(`/${value.part}`)).arrayBuffer());
        for (const key of Object.keys(value)) value[key] = await revive(value[key]);
        return value;
      };
      const given = await revive(JSON.parse(text));
      const refined = refineCurrentResult(given);
      return {
        moved: refined.moved?.length ?? 0,
        data: Array.from(new Uint32Array((refined.shown ?? given.raw).data.buffer)),
      };
    }, facts);
    const ok =
      createHash('sha256')
        .update(Buffer.from(Uint32Array.from(seen.data).buffer))
        .digest('hex') === hash;
    if (ok) same++;
    if (seen.moved) moved++;
    console.log(ok ? 'same' : 'DIFFERS', id, 'moved', seen.moved, node.moved?.length ?? 0);
  }
  console.log(`${same}/${list.length} same, ${moved} with a moved fixture`);
} finally {
  await browser.close();
}
