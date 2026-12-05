/**
 * Item 7-a (step 119, docs/basin-hole-20261205.md): the held-out basin places of the side-photo trial
 * (docs/basin-side-20261204.md 3단계, step 86) side by side, no AI call: the class guide (image 0), the
 * product photo, the saved Cloudflare N1 answer (seed 1001, no photo sent) and G2's (the photo sent), plus
 * the N1 sentence about hidden parts. With `dev` as the last argument: the 14 development places
 * (the representative products) instead.
 *
 *   node tests/run-browser-test.mjs tests/basin-hole/look.ts <out dir> [06,07,09 | -] [dev]
 *
 * <out>/all.png: the 21 places in cells; <out>/place-NN-full.png: the chosen places at their own sizes
 * (guide and N1 answer as made, the photo at the answer's height); <out>/places.json: per place the
 * class, product, view, files and the hidden-part sentence of its N1 prompt.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';
import { RUNS } from '../basin-side/paths.mjs';
import { DEV, holdout } from '../basin-side/sets';

const outDir = process.argv[3];
if (!outDir) throw new Error('usage: look.ts <out dir> [NN,NN]');
const full = new Set((process.argv[4] ?? '06,07,09').split(','));
const dev = process.argv[5] === 'dev';
const who = dev ? 'rep' : 'other';
mkdirSync(outDir, { recursive: true });
const manifest = JSON.parse(readFileSync(path.join(PREP, 'manifest.json'), 'utf8')) as Manifest;
const places = dev ? DEV : holdout(manifest);
if (places.length !== (dev ? 14 : 21)) throw new Error(`${places.length} places`);

const HEAD = 34,
  GAP = 8,
  CELL = 360;
const label = (text: string, width: number) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEAD}"><text x="8" y="24" font-family="Malgun Gothic" font-size="20">${text.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text></svg>`,
  );
const VIEW = { left: '왼쪽', right: '오른쪽', back: '뒤', front: '정면' } as const;

const rows: Record<string, unknown>[] = [];
const cells: OverlayOptions[] = [];
for (const [i, p] of places.entries()) {
  const nn = String(i + 1).padStart(2, '0');
  const product = manifest[p.id][who]!;
  const n1 = path.join(RUNS, 'cf', p.id, who, 'N1', `${p.view}-1001.png`);
  const g2 = path.join(RUNS, 'cf', p.id, who, 'G2', `${p.view}-1001.png`);
  const files = { guide: product.guides.G![p.view], photo: product.photo, ref: product.ref, n1, g2 };
  for (const f of Object.values(files)) if (!existsSync(f)) throw new Error(`missing ${f}`);
  const prompt = readFileSync(path.join(path.dirname(n1), 'prompts.jsonl'), 'utf8')
    .trim()
    .split(/\r?\n/)
    .map((l) => JSON.parse(l) as { view: string; seed: number; prompt: string })
    .find((l) => l.view === p.view && l.seed === 1001)!.prompt;
  const hidden = prompt.match(/In this view [^;]*; do not draw (it|them)\./)?.[0] ?? '';
  rows.push({
    place: nn,
    class: p.id,
    product: product.cd,
    view: p.view,
    sizeMm: product.sizeMm,
    hidden,
    files,
  });
  const y = i * (HEAD + CELL + GAP);
  cells.push({
    input: label(`${nn} · ${p.id} ${product.cd} ${VIEW[p.view]} · 가이드 | 사진 | N1 | G2`, 4 * CELL),
    left: 0,
    top: y,
  });
  for (const [k, f] of [files.guide, files.photo, files.n1, files.g2].entries())
    cells.push({
      input: await sharp(f)
        .flatten({ background: '#ffffff' })
        .resize(CELL, CELL, { fit: 'contain', background: '#ffffff' })
        .png()
        .toBuffer(),
      left: GAP + k * (CELL + GAP),
      top: y + HEAD,
    });
  if (full.has(nn)) {
    const answer = await sharp(n1).metadata();
    const h = answer.height!;
    const parts = await Promise.all(
      [files.guide, files.photo, n1].map(async (f) => {
        const buf = await sharp(f).flatten({ background: '#ffffff' }).resize({ height: h }).png().toBuffer();
        return { buf, width: (await sharp(buf).metadata()).width! };
      }),
    );
    const width = parts.reduce((s, q) => s + q.width + GAP, GAP);
    let left = GAP;
    const over: OverlayOptions[] = [
      {
        input: label(
          `${nn} · ${p.id} ${product.cd} ${VIEW[p.view]} · 가이드 | 사진 | N1 (높이 ${h}px)`,
          width,
        ),
        left: 0,
        top: 0,
      },
    ];
    for (const q of parts) {
      over.push({ input: q.buf, left, top: HEAD });
      left += q.width + GAP;
    }
    await sharp({ create: { width, height: HEAD + h + GAP, channels: 3, background: '#e4e4e4' } })
      .composite(over)
      .png()
      .toFile(path.join(outDir, `place-${nn}-full.png`));
  }
}
await sharp({
  create: {
    width: 4 * CELL + 5 * GAP,
    height: places.length * (HEAD + CELL + GAP),
    channels: 3,
    background: '#e4e4e4',
  },
})
  .composite(cells)
  .png()
  .toFile(path.join(outDir, dev ? 'dev.png' : 'all.png'));
writeFileSync(path.join(outDir, dev ? 'dev.json' : 'places.json'), JSON.stringify(rows, null, 1));
console.log(
  rows.map((r) => `${r.place} ${r.class} ${r.view} ${JSON.stringify(r.sizeMm)} ${r.hidden}`).join('\n'),
);
