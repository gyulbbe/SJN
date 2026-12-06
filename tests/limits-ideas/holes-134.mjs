// Step 134 (docs/limits-ideas-20261206.md 10절), no AI call: sheets for the supervisor's eye labels of
// the 21 new Cloudflare answers (N1R seed 1003), and the blind fill sheet.
//   holes-step-134/pNN.png: product photo | the new answer (whole) — row 2: the bowl's inside ×2 (the
//     upper 60 % of the object's box, where H1 looks). No H1 mark on any sheet.
//   holes-step-134/h1.json: H1's result per place (flagged, where): not for the eye labels.
//   holes-step-134/fill/: the flagged answers, now and filled (hole-fill.mjs), through sheet.mjs (key.json).
//   node tests/limits-ideas/holes-134.mjs
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { PREP } from '../sanitary-guides/paths.mjs';

const RUNS = 'test-results/basin-side-20261204/runs/cf';
const OUT = 'docs/plans/pictures/limits/holes-step-134';
mkdirSync(OUT, { recursive: true });
const manifest = JSON.parse(readFileSync(join(PREP, 'manifest.json'), 'utf8'));
const det = JSON.parse(readFileSync('test-results/limits-ideas/hole-detect-seed1003.json', 'utf8'));
const rows = [...det.rows].sort((a, b) => {
  const n = (r) => Number(r.answer.match(/^B(\d+)/)[1]);
  return n(a) - n(b) || a.answer.localeCompare(b.answer);
});
if (rows.length !== 21) throw new Error(`${rows.length} answers`);
const label = (text, w, h = 30) =>
  Buffer.from(
    `<svg width="${w}" height="${h}"><rect width="100%" height="100%" fill="white"/><text x="8" y="22" font-family="Malgun Gothic" font-size="19" font-weight="bold">${text}</text></svg>`,
  );
const VIEW = { left: '왼쪽', right: '오른쪽', back: '뒤' };
const h1 = {};
const fillPlaces = [];
for (const [i, row] of rows.entries()) {
  const id = `p${String(i + 1).padStart(2, '0')}`;
  const [cls, who, , file] = row.answer.split('/');
  const view = file.replace(/-\d+$/, '');
  const product = manifest[cls][who];
  const answerFile = join(RUNS, `${row.answer}.png`);
  const meta = await sharp(answerFile).metadata();
  const W = meta.width,
    H = meta.height;
  // The object's box as hole-detect.ts finds it (luma differs from the corners' by more than 12).
  const { data } = await sharp(answerFile).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const luma = (p) => 0.2126 * data[p * 3] + 0.7152 * data[p * 3 + 1] + 0.0722 * data[p * 3 + 2];
  const bg = (luma(0) + luma(W - 1) + luma((H - 1) * W) + luma(H * W - 1)) / 4;
  let x0 = W,
    y0 = H,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      if (Math.abs(luma(y * W + x) - bg) > 12) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  const box = { left: x0, top: y0, width: x1 - x0 + 1, height: Math.max(1, Math.round((y1 - y0 + 1) * 0.6)) };
  const photo = await sharp(product.photo)
    .flatten({ background: '#ffffff' })
    .resize({ height: H, width: W, fit: 'contain', background: '#ffffff' })
    .png()
    .toBuffer();
  const zoom = sharp(answerFile)
    .removeAlpha()
    .extract(box)
    .resize(box.width * 2, box.height * 2, {
      kernel: 'nearest',
    });
  const zw = box.width * 2,
    zh = box.height * 2;
  const top = 2 * W + 24;
  const scale = Math.min(1, top / zw);
  const zoomed = await zoom
    .png()
    .toBuffer()
    .then((b) =>
      sharp(b)
        .resize(Math.round(zw * scale), Math.round(zh * scale), { kernel: 'nearest' })
        .png()
        .toBuffer(),
    );
  const zmeta = await sharp(zoomed).metadata();
  const sheetW = Math.max(top, zmeta.width),
    sheetH = 30 + H + 30 + zmeta.height;
  const sheet = sharp({
    create: { width: sheetW, height: sheetH, channels: 3, background: '#ffffff' },
  }).composite([
    {
      input: label(
        `${id} · ${cls} ${product.cd} ${VIEW[view] ?? view} · 제품 사진 | 새 답(seed 1003)`,
        sheetW,
      ),
      left: 0,
      top: 0,
    },
    { input: photo, left: 0, top: 30 },
    { input: await sharp(answerFile).removeAlpha().png().toBuffer(), left: W + 24, top: 30 },
    {
      input: label(`볼 안쪽 ×2${scale < 1 ? `(줄임 ${scale.toFixed(2)})` : ''}`, sheetW),
      left: 0,
      top: 30 + H,
    },
    { input: zoomed, left: 0, top: 60 + H },
  ]);
  const buf = await sheet.png().toBuffer();
  const m = await sharp(buf).metadata();
  const long = Math.max(m.width, m.height);
  await (long > 2048 ? sharp(buf).resize({ width: Math.round((m.width * 2048) / long) }) : sharp(buf))
    .png()
    .toFile(join(OUT, `${id}.png`));
  h1[id] = {
    answer: row.answer,
    flagged: row.flagged,
    hits: row.hits.map((b) => ({ area: b.area, box: b.box })),
  };
  if (row.flagged)
    fillPlaces.push({
      // fNN, not the place: the file names must not tell the eye sheets which places H1 flagged.
      id: `f${String(fillPlaces.length + 1).padStart(2, '0')}`,
      place: id,
      design: product.photo,
      answers: {
        now: answerFile,
        fill: join('test-results/limits-ideas/hole-fill', `${row.answer}.png`),
      },
    });
}
writeFileSync(join(OUT, 'h1.json'), JSON.stringify({ thresholds: det.thresholds, places: h1 }, null, 1));
const cfg = join('test-results/limits-ideas', 'holes-134-fill.json');
writeFileSync(cfg, JSON.stringify({ seed: 134, places: fillPlaces }, null, 1));
const run = spawnSync(process.execPath, ['tests/limits-ideas/sheet.mjs', cfg, join(OUT, 'fill')], {
  encoding: 'utf8',
});
if (run.status !== 0) throw new Error(run.stderr);
// The place of each fill sheet, only in key.json.
const keyFile = join(OUT, 'fill', 'key.json');
const key = JSON.parse(readFileSync(keyFile, 'utf8'));
for (const p of fillPlaces) key[p.id] = { order: key[p.id], place: p.place };
writeFileSync(keyFile, JSON.stringify(key, null, 1));
console.log(
  `eye sheets ${rows.length}, H1 flagged ${fillPlaces.length}, fill sheets in ${join(OUT, 'fill')}`,
);
