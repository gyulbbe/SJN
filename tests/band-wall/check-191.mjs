// Step 191 C (backlog 59), no AI call: the finishing with its four speed-ups against the released code (a220a32) on the
// same saved answers, both bundled into one node program.
//   git worktree add --detach tmp/main-190 a220a32   (removed afterwards)
//   node tests/band-wall/check-191.mjs <list.json> <out.json> [--shard k/n]     bytes, metal, reshaped, review
//   node --expose-gc tests/band-wall/check-191.mjs <list.json> <out.json> --time   three times each, in turn, with the
//     released code a second time as a control (nothing else running)
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdir, unlink } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';

const refine = (root) => JSON.stringify(resolve(root, 'src/lib/ai-export/current-refine.ts'));
await mkdir('test-results/runners', { recursive: true });
const outfile = resolve('test-results/runners', `check-191-${process.pid}.mjs`);
await build({
  stdin: {
    contents: `
export { refineCurrentResult as oldRefine } from ${refine('tmp/main-190')};
export { refineCurrentResult as newRefine } from ${refine('.')};
export { savedInput } from ${JSON.stringify(resolve('tests/band-wall/input.ts'))};`,
    resolveDir: resolve('.'),
    loader: 'ts',
  },
  bundle: true,
  platform: 'node',
  format: 'esm',
  packages: 'external',
  outfile,
  logLevel: 'warning',
});
const lib = await import(pathToFileURL(outfile).href);
await unlink(outfile).catch(() => {});

const args = process.argv.slice(2);
const [listFile, out] = args;
const at = args.indexOf('--shard');
const [k, n] = (at >= 0 ? args[at + 1] : '0/1').split('/').map(Number);
const list = JSON.parse(readFileSync(listFile, 'utf8')).filter((_, i) => i % n === k);
const buffer = (d) => Buffer.from(d.buffer, d.byteOffset, d.byteLength);
const same = (a, b) => (a && b ? buffer(a.data).equals(buffer(b.data)) : a === b);
/** A new copy of the pictures: the memo of projectCapture is by picture, and an export starts without it. */
const fresh = (input) => ({ ...input, capture: { ...input.capture } });
const rows = [];
for (const [root, id] of list) {
  const { input } = await lib.savedInput(root, id);
  if (args.includes('--time')) {
    const ms = { old: [], control: [], now: [] };
    const turns = [
      ['old', 'control', 'now'],
      ['now', 'old', 'control'],
      ['control', 'now', 'old'],
    ];
    let twice;
    for (let i = 0; i < 3; i++)
      for (const side of turns[(i + rows.length) % 3]) {
        const given = fresh(input);
        globalThis.gc?.();
        const started = performance.now();
        const refined = (side === 'now' ? lib.newRefine : lib.oldRefine)(given);
        ms[side].push(performance.now() - started);
        twice = !!refined.metal?.length;
      }
    const middle = (v) => [...v].sort((a, b) => a - b)[1];
    rows.push({ root, id, twice, old: middle(ms.old), control: middle(ms.control), now: middle(ms.now), ms });
    writeFileSync(out, JSON.stringify(rows));
    continue;
  }
  const before = lib.oldRefine(input),
    capture = buffer(input.capture.data).toString('latin1'),
    after = lib.newRefine(fresh(input));
  const { corrected: ca, ...ra } = before.review,
    { corrected: cb, ...rb } = after.review;
  const row = {
    root,
    id,
    shown: same(before.shown, after.shown),
    metal: isDeepStrictEqual(before.metal ?? [], after.metal ?? []),
    metalSet: isDeepStrictEqual(new Set(before.metal ?? []), new Set(after.metal ?? [])),
    reshaped: isDeepStrictEqual(before.reshaped ?? [], after.reshaped ?? []),
    review: isDeepStrictEqual(ra, rb) && same(ca, cb),
    untouched: buffer(input.capture.data).toString('latin1') === capture,
    back: before.metal ?? [],
  };
  rows.push(row);
  if (!(row.shown && row.metal && row.reshaped && row.review && row.untouched))
    console.log('DIFFERS', JSON.stringify(row));
}
writeFileSync(out, JSON.stringify(rows));
console.log(rows.length, 'done');
