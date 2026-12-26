// Step 191 C, no AI call: the time of the finishing in Chromium, the released code (tmp/main-190, see check-191.mjs) and
// this one in turn, three times each, on saved answers; and that both give node's picture.
//   node tests/band-wall/browser-191.mjs <list.json> <out.json>
import { build } from 'esbuild';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { mkdir, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { chromium } from '@playwright/test';

const refine = (root, as) =>
  `export { refineCurrentResult as ${as} } from ${JSON.stringify(resolve(root, 'src/lib/ai-export/current-refine.ts'))};`;
const both = refine('tmp/main-190', 'old') + refine('.', 'now');
await mkdir('test-results/runners', { recursive: true });
const outfile = resolve('test-results/runners', `browser-191-${process.pid}.mjs`);
const options = { bundle: true, format: 'esm', logLevel: 'warning' };
await build({
  ...options,
  stdin: {
    contents: `${both} export { savedInput } from './tests/band-wall/input.ts';`,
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
  stdin: { contents: both, resolveDir: resolve('.'), loader: 'ts' },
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
  const rows = [];
  for (const [root, id] of JSON.parse(readFileSync(process.argv[2], 'utf8'))) {
    const { input } = await lib.savedInput(root, id);
    parts = [];
    const facts = JSON.stringify(input, (_, value) => {
      if (!ArrayBuffer.isView(value)) return value;
      parts.push(Buffer.from(value.buffer, value.byteOffset, value.byteLength));
      return { part: parts.length - 1, type: value.constructor.name };
    });
    const node = lib.now(input);
    const hash = createHash('sha256')
      .update((node.shown ?? input.raw).data)
      .digest('hex');
    const seen = await tab.evaluate(
      async ([text, first]) => {
        const lib = await import('/refine.js');
        const buffers = {};
        const revive = async (value) => {
          if (!value || typeof value !== 'object') return value;
          if (value.type && typeof value.part === 'number') {
            buffers[value.part] ??= await (await fetch(`/${value.part}`)).arrayBuffer();
            return new globalThis[value.type](buffers[value.part].slice(0));
          }
          for (const key of Object.keys(value)) value[key] = await revive(value[key]);
          return value;
        };
        const ms = { old: [], now: [] },
          data = {};
        for (let i = 0; i < 6; i++) {
          const side = (i + first) % 2 ? 'now' : 'old';
          const given = await revive(JSON.parse(text));
          const started = performance.now();
          const refined = lib[side](given);
          ms[side].push(performance.now() - started);
          data[side] = Array.from(new Uint32Array((refined.shown ?? given.raw).data.buffer));
        }
        return { ms, data };
      },
      [facts, rows.length % 2],
    );
    const same = ['old', 'now'].every(
      (side) =>
        createHash('sha256')
          .update(Buffer.from(Uint32Array.from(seen.data[side]).buffer))
          .digest('hex') === hash,
    );
    const middle = (v) => [...v].sort((a, b) => a - b)[1];
    rows.push({
      root,
      id,
      twice: !!node.metal?.length,
      same,
      old: middle(seen.ms.old),
      now: middle(seen.ms.now),
      ms: seen.ms,
    });
    writeFileSync(process.argv[3], JSON.stringify(rows));
  }
  console.log(rows.length, 'done,', rows.filter((r) => r.same).length, 'same');
} finally {
  await browser.close();
}
