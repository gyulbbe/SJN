// Step 136 (docs/limits-ideas-20261206.md 12절, 7-a), no AI call: the app's fillHolesPng
// (src/lib/direction-photo/client.ts) in real Chrome on the 92 saved N1-family answers, against the
// replay (hole-fill-136.ts, decoded by sharp): an answer without a hole comes back as the same Blob;
// a filled one has the replay's pixels. Run after hole-fill-136.ts.
//   npx tsx tests/limits-ideas/hole-fill-browser-136.ts
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const RUNS = 'test-results/basin-side-20261204/runs/cf';
const OUT = 'test-results/limits-ideas/hole-fill-136';
const rows: { answer: string; side: boolean; holes: number }[] = JSON.parse(
  readFileSync('test-results/limits-ideas/hole-fill-136.json', 'utf8'),
).rows;
const bundle = await build({
  stdin: {
    contents: `export { fillHolesPng } from './src/lib/direction-photo/client';`,
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'iife',
  globalName: 'Fill',
});
const browser = await chromium.launch({ channel: 'chrome', headless: true });
let same = 0,
  filledSame = 0;
const bad: string[] = [];
try {
  const page = await browser.newPage();
  await page.route('http://127.0.0.1:43219/**', (route) =>
    route.fulfill({ contentType: 'text/html', body: '<html><body></body></html>' }),
  );
  await page.goto('http://127.0.0.1:43219/');
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  for (const row of rows) {
    if (!row.side) continue;
    const input = readFileSync(join(RUNS, `${row.answer}.png`));
    const result = await page.evaluate(async (b64) => {
      const bytes = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
      const blob = new Blob([bytes], { type: 'image/png' });
      const lib = (window as unknown as { Fill: { fillHolesPng: (b: Blob) => Promise<Blob> } }).Fill;
      const out = await lib.fillHolesPng(blob);
      if (out === blob) return { kept: true as const };
      const buf = new Uint8Array(await out.arrayBuffer());
      let s = '';
      for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return { kept: false as const, png: btoa(s) };
    }, input.toString('base64'));
    if (!row.holes) {
      if (result.kept) same++;
      else bad.push(`${row.answer}: changed without a hole`);
      continue;
    }
    if (result.kept) {
      bad.push(`${row.answer}: not filled`);
      continue;
    }
    const a = await sharp(Buffer.from(result.png, 'base64')).ensureAlpha().raw().toBuffer();
    const b = await sharp(join(OUT, `${row.answer}.png`))
      .ensureAlpha()
      .raw()
      .toBuffer();
    if (a.equals(b)) filledSame++;
    else {
      let n = 0;
      for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) n++;
      bad.push(`${row.answer}: ${n} bytes differ from the replay`);
    }
  }
} finally {
  await browser.close();
}
const filled = rows.filter((r) => r.side && r.holes).length;
console.log(`kept as the same Blob: ${same}/${rows.filter((r) => r.side && !r.holes).length}`);
console.log(`filled = replay pixels: ${filledSame}/${filled}`);
if (bad.length) {
  console.log(bad.join('\n'));
  process.exitCode = 1;
}
