/**
 * Step 187 나 (backlog 49, 52, 53; docs/real-scenes-20261223.md 5절), no AI call: each place of
 * current-refine.ts that reads the moved mask with the unmoved fixture boxes (BOX_PLACES) gets the moved
 * boxes, one place at a time and then all, on saved answers of scenes a user can make (answers.json:
 * [[tree, id], …]). The cut-outs saved by side-tile-ai/refine.ts are read back, so no browser is needed.
 * Per picture: changed pixels at 1:1, the ceramics that went back as the render's (metal) and the used
 * cut-outs, against the app's own. Changed pictures go to pictures/<place>/<n>.png beside app/<n>.png.
 *
 * Usage: node tests/run-browser-test.mjs tests/moved-boxes/measure.ts <answers.json> <shard>/<shards> [--check]
 *   --check: also compare the app's own picture with the tree's saved refined-s184default, where there is one.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { restoreBackdrop } from '../../src/lib/ai-export/backdrop';
import { framing, projectCapture, type Pixels, type RegionMask } from '../../src/lib/ai-export/color';
import { BOX_PLACES, refineCurrentResult, type RefineTuning } from '../../src/lib/ai-export/current-refine';
import { outlineCrops, type Cut } from '../../src/lib/ai-export/fixture-outline';

const [list, shard] = process.argv.slice(3);
const [k, n] = shard.split('/').map(Number);
const check = process.argv.includes('--check');
const OUT = 'test-results/moved-boxes';
const rgba = async (file: string): Promise<Pixels> => {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return {
    width: info.width,
    height: info.height,
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
  };
};
const gray = async (file: string) => new Uint8Array(await sharp(file).extractChannel(0).raw().toBuffer());
const save = async (p: Pixels, folder: string, name: string) => {
  mkdirSync(join(OUT, 'pictures', folder), { recursive: true });
  await sharp(Buffer.from(p.data.buffer, p.data.byteOffset, p.data.length), {
    raw: { width: p.width, height: p.height, channels: 4 },
  })
    .png()
    .toFile(join(OUT, 'pictures', folder, name));
};
const differ = (a: Pixels, b: Pixels) => {
  let px = 0,
    seen = 0;
  const box = [a.width, a.height, 0, 0];
  for (let i = 0; i < a.data.length; i += 4) {
    const d = Math.max(
      Math.abs(a.data[i] - b.data[i]),
      Math.abs(a.data[i + 1] - b.data[i + 1]),
      Math.abs(a.data[i + 2] - b.data[i + 2]),
    );
    if (!d) continue;
    px++;
    // 8 levels: about what the eye can tell at 1:1.
    if (d < 8) continue;
    seen++;
    const x = (i / 4) % a.width,
      y = Math.floor(i / 4 / a.width);
    box[0] = Math.min(box[0], x);
    box[1] = Math.min(box[1], y);
    box[2] = Math.max(box[2], x);
    box[3] = Math.max(box[3], y);
  }
  return { px, seen, ...(seen ? { box } : {}) };
};
const answers = JSON.parse(readFileSync(list, 'utf8')) as [string, string][];
const DONE = join(OUT, 'rows-done.json');
const done = new Set(
  existsSync(DONE) ? JSON.parse(readFileSync(DONE, 'utf8')).map((r: { index: number }) => r.index) : [],
);
// Rarely change a picture: measured together first, one by one only where that changes something.
const RARE = BOX_PLACES.filter((p) => p !== 'restoreFixtureLightness' && p !== 'finishFixtureBodies');
const rows: unknown[] = [];
for (let index = k; index < answers.length; index += n) {
  if (done.has(index)) continue;
  const [root, id] = answers[index];
  const dir = join(root, 'scenes', id.replace(/-\d+$/, ''));
  const json = (f: string) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const capture = await rgba(join(dir, 'capture.png'));
  const mask: RegionMask = {
    ...json('regions.json'),
    data: await gray(join(dir, 'mask.png')),
    outside: await gray(join(dir, 'mask-outside.png')),
  };
  const behindMask: RegionMask = {
    ...json('regions-behind.json'),
    data: await gray(join(dir, 'mask-behind.png')),
    outside: await gray(join(dir, 'mask-behind-outside.png')),
  };
  const { layout } = json('layout.json');
  const fixtures = json('grounding.json').scene.fixtures ?? [];
  const answer = await rgba(join(root, 'raw', `${id}.png`));
  const frame = framing(projectCapture(capture, layout, answer), answer);
  const row: Record<string, unknown> = {
    index,
    root,
    id,
    aligned: frame.aligned,
    dx: frame.dx,
    dy: frame.dy,
  };
  rows.push(row);
  // Without a shift the moved boxes are the boxes.
  if (!frame.aligned || !(frame.dx || frame.dy)) continue;
  const raw =
    (mask.outside && restoreBackdrop({ result: answer, capture, mask, layout, shift: frame })) || answer;
  const cuts: Cut[] = [];
  for (const crop of outlineCrops(fixtures, raw)) {
    const file = join(root, 'cuts', `${id}-${crop.fixture}.png`);
    if (!existsSync(file)) {
      row.missingCut = crop.fixture;
      continue;
    }
    const cut = await rgba(file);
    const alpha = new Uint8Array(crop.width * crop.height);
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++) {
        const sx = Math.min(cut.width - 1, Math.floor(((x + 0.5) * cut.width) / crop.width)),
          sy = Math.min(cut.height - 1, Math.floor(((y + 0.5) * cut.height) / crop.height));
        alpha[y * crop.width + x] = cut.data[(sy * cut.width + sx) * 4 + 3];
      }
    cuts.push({ ...crop, alpha });
  }
  const base = {
    raw,
    capture,
    mask,
    layout,
    fixtures,
    joints: await rgba(join(dir, 'joints.png')),
    behind: { image: await rgba(join(dir, 'behind.png')), mask: behindMask },
    soft: await rgba(join(dir, 'soft.png')),
    cuts,
  };
  const run = (tuning?: RefineTuning) => {
    const r = refineCurrentResult({ ...base, ...(tuning ? { tuning } : {}) });
    return {
      shown: r.shown,
      metal: [...(r.metal ?? [])].sort(),
      used: (r.outline?.verdicts ?? []).filter((v) => v.used).map((v) => v.fixture),
    };
  };
  const app = run();
  if (!app.shown) continue;
  row.kinds = fixtures.map((f: { kind: string }) => f.kind);
  row.metal = app.metal;
  const saved = join(root, 'refined-s184default', `${id}.png`);
  if (check && existsSync(saved)) row.asSaved = differ(app.shown, await rgba(saved)).px;
  let kept = false;
  const places: Record<string, unknown> = {};
  let rare = false;
  for (const place of ['rare', 'restoreFixtureLightness', 'finishFixtureBodies', ...RARE, 'all'] as const) {
    if ((RARE as string[]).includes(place) && !rare) continue;
    if (place === 'all' && !kept) continue;
    const got = run({ boxesAt: place === 'all' ? BOX_PLACES : place === 'rare' ? RARE : [place] });
    if (!got.shown) continue;
    const d = differ(app.shown, got.shown);
    const flips = {
      ...(String(got.metal) !== String(app.metal) ? { metal: got.metal } : {}),
      ...(String(got.used) !== String(app.used) ? { used: [app.used, got.used] } : {}),
    };
    if (!d.px && !Object.keys(flips).length) continue;
    if (place === 'rare') rare = true;
    places[place] = { ...d, ...flips };
    if (!kept) await save(app.shown, 'app', `${index}.png`);
    kept = true;
    await save(got.shown, place, `${index}.png`);
  }
  row.places = places;
  writeFileSync(join(OUT, `rows-${k}.json`), JSON.stringify(rows));
}
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, `rows-${k}.json`), JSON.stringify(rows));
console.log('done', k, rows.length, readdirSync(OUT).length);
