/**
 * Step 189, no AI call: fixtures the model drew beside their place (moved-product.ts) on saved answers.
 *
 * Usage: node tests/run-browser-test.mjs tests/band-wall/moved.ts <list.json> <out> [--overlap 0.75] [--shard k/n]
 *          [--modes now,M1,M1s,M2]
 *   list: [[tree, id], …]. Every answer whose switch changes nothing is only counted, and compared to the byte
 *   with today's when --same is given.
 * Output: <out>/<tree, / as ~>/<id>/{raw,now,M1,…}.png and outline-*.png (the product's final outline),
 *   <out>/rows-<k>.json
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { FIXTURE_REGION, framing, projectCapture } from '../../src/lib/ai-export/color';
import { refineCurrentResult, type RefineTuning } from '../../src/lib/ai-export/current-refine';
import { placeMoved, type MovedMode } from '../../src/lib/ai-export/moved-product';
import { savedInput, savePng } from './input';

const [listFile, out] = process.argv.slice(3);
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const [k, n] = (arg('shard') ?? '0/1').split('/').map(Number);
const overlap = arg('overlap') ? Number(arg('overlap')) : undefined;
const modes = (arg('modes') ?? 'now,M1,M1s,M2').split(',') as ('now' | MovedMode)[];
const same = process.argv.includes('--same');
const list = (JSON.parse(readFileSync(listFile, 'utf8')) as [string, string][]).filter((_, i) => i % n === k);
const rows: unknown[] = [];
mkdirSync(out, { recursive: true });
for (const [root, id] of list) {
  const { input, frame, keys } = await savedInput(root, id);
  const row: Record<string, unknown> = { root, id, frame };
  rows.push(row);
  const started = performance.now();
  // What the switch costs a picture: the framing it needs is not found again by the steps.
  const again = framing(projectCapture(input.capture, input.layout, input.raw), input.raw);
  const looked = performance.now();
  const { groups } = placeMoved(input, again, { mode: 'M1', overlap });
  row.framingMs = looked - started;
  row.findMs = performance.now() - looked;
  row.groups = groups;
  const farFaces = { mode: 'R2' as const, keys };
  const run = (mode: 'now' | MovedMode, far = true) => {
    const tuning: RefineTuning = {
      ...(far ? { farFaces } : {}),
      ...(mode === 'now' ? {} : { movedProducts: { mode, overlap } }),
    };
    const at = performance.now();
    const refined = refineCurrentResult({ ...input, tuning });
    return { refined, shown: refined.shown ?? input.raw, ms: performance.now() - at };
  };
  if (!groups.length) {
    if (same) {
      const now = run('now', false),
        next = run('M1', false);
      row.same = Buffer.compare(Buffer.from(now.shown.data), Buffer.from(next.shown.data)) === 0;
      row.ms = { now: now.ms, M1: next.ms };
    }
    continue;
  }
  const dir = join(out, root.replace('test-results/', '').replaceAll('/', '~'), id);
  mkdirSync(dir, { recursive: true });
  await savePng(input.raw, join(dir, 'raw.png'));
  const ms: Record<string, number> = {};
  for (const mode of modes) {
    const { refined, shown, ms: took } = run(mode);
    ms[mode] = took;
    await savePng(shown, join(dir, `${mode}.png`));
    const { width, height } = shown;
    const mask = refined.outline?.mask.data;
    if (mask)
      await sharp(Buffer.from(mask.map((v) => (v === FIXTURE_REGION ? 255 : 0))), {
        raw: { width, height, channels: 1 },
      })
        .png()
        .toFile(join(dir, `outline-${mode}.png`));
    // The model's own fixtures as this mode uses them: not a piece of its wall.
    const { width: w, height: h } = input.raw;
    const drawn = new Uint8Array(w * h);
    const placed = mode === 'now' ? input : placeMoved(input, again, { mode, overlap }).input;
    for (const cut of placed.cuts)
      for (let y = 0; y < cut.height; y++)
        for (let x = 0; x < cut.width; x++)
          if (cut.alpha[y * cut.width + x]) drawn[(cut.top + y) * w + cut.left + x] = 255;
    await sharp(Buffer.from(drawn), { raw: { width: w, height: h, channels: 1 } })
      .png()
      .toFile(join(dir, `drawn-${mode}.png`));
    row[mode] = {
      groups: refined.moved,
      pasted: refined.metal ?? [],
      verdicts: refined.outline?.verdicts,
    };
  }
  row.ms = ms;
  console.log(
    id,
    JSON.stringify(groups.map((g) => [g.fixtures, g.dx, g.dy, +g.before.toFixed(2), +g.after.toFixed(2)])),
  );
}
writeFileSync(join(out, `rows-${k}.json`), JSON.stringify(rows));
console.log('done', rows.length);
