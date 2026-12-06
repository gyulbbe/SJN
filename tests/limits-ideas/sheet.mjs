// Step 133 blind sheets (docs/limits-ideas-20261206.md 4절), no AI call. One sheet per place:
//   row 1: design | answers (letters, shuffled with a fixed seed) — whole picture at ½
//   row 2: the same, cropped around where the answers differ, at 1:1
//   row 3: that crop ×4 (nearest)          (row 4, ×12 of the crop's middle third, when the place asks)
// Long side ≤ 2048 px (DEVELOPER.md 1-5).
// plus `-swap` with the answers in reverse order. Which letter is which method is only in key.json.
//   node tests/limits-ideas/sheet.mjs <config.json> <out dir>
// config: { seed, places: [{ id, design, answers: { method: file }, box?: [x0,y0,x1,y1], zoom12?: true }] }
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const [cfgFile, out] = process.argv.slice(2);
const cfg = JSON.parse(readFileSync(cfgFile, 'utf8'));
mkdirSync(out, { recursive: true });
let s = cfg.seed ?? 133;
const rand = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
const LETTERS = 'ABCD';
const label = (text, w, h = 26) =>
  Buffer.from(
    `<svg width="${w}" height="${h}"><rect width="100%" height="100%" fill="white"/><text x="6" y="19" font-family="Arial" font-size="17" font-weight="bold">${text}</text></svg>`,
  );
async function raw(file, size) {
  const img = size ? sharp(file).resize(size.width, size.height, { fit: 'fill' }) : sharp(file);
  const { data, info } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
const key = {};
for (const place of cfg.places) {
  const methods = Object.keys(place.answers);
  const order = [...methods];
  for (let i = order.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  const first = await raw(place.answers[order[0]]);
  const size = { width: first.width, height: first.height };
  const pics = [
    await raw(place.design, size),
    ...(await Promise.all(order.map((m) => raw(place.answers[m], size)))),
  ];
  let box = place.box;
  if (!box) {
    // where the answers differ most: the densest 64-px cell of differing pixels, and the box of the
    // differing pixels within 64 px of it
    const pts = [];
    for (let i = 0; i < size.width * size.height; i++)
      if (pics.slice(2).some((p) => [0, 1, 2].some((c) => p.data[i * 3 + c] !== pics[1].data[i * 3 + c])))
        pts.push([i % size.width, (i / size.width) | 0]);
    if (!pts.length) box = [0, 0, 63, 63];
    else {
      const bins = new Map();
      for (const [x, y] of pts) bins.set(`${x >> 6},${y >> 6}`, (bins.get(`${x >> 6},${y >> 6}`) ?? 0) + 1);
      const [bx, by] = [...bins.entries()]
        .sort((a, b) => b[1] - a[1])[0][0]
        .split(',')
        .map(Number);
      const cx = bx * 64 + 32,
        cy = by * 64 + 32;
      const near = pts.filter(([x, y]) => Math.abs(x - cx) <= 96 && Math.abs(y - cy) <= 96);
      box = [
        Math.min(...near.map((p) => p[0])),
        Math.min(...near.map((p) => p[1])),
        Math.max(...near.map((p) => p[0])),
        Math.max(...near.map((p) => p[1])),
      ];
    }
  }
  const pad = 24;
  let [x0, y0, x1, y1] = box;
  x0 = Math.max(0, x0 - pad);
  y0 = Math.max(0, y0 - pad);
  x1 = Math.min(size.width - 1, x1 + pad);
  y1 = Math.min(size.height - 1, y1 + pad);
  // keep the crop at most 120 × 80 px (×4 = 480 × 320) so four columns stay under 2048 px: centre on the box
  const cw = Math.min(120, x1 - x0 + 1),
    chh = Math.min(80, y1 - y0 + 1);
  const cx = Math.round((x0 + x1) / 2),
    cy = Math.round((y0 + y1) / 2);
  const crop = {
    left: Math.max(0, Math.min(size.width - cw, cx - (cw >> 1))),
    top: Math.max(0, Math.min(size.height - chh, cy - (chh >> 1))),
    width: cw,
    height: chh,
  };
  for (const swap of [false, true]) {
    const names = [place.designLabel ?? '설계', ...order.map((_, i) => LETTERS[i])];
    const seq = swap ? [pics[0], ...pics.slice(1).reverse()] : pics;
    const tags = swap ? [names[0], ...names.slice(1).reverse()] : names;
    const half = { width: Math.round(size.width / 2), height: Math.round(size.height / 2) };
    const zooms = place.zoom12 ? [4, 12] : [4];
    const rows = [
      { scale: 0.5, w: half.width, h: half.height, crop: null },
      { scale: 1, w: crop.width, h: crop.height, crop },
      ...zooms.map((z) => ({ scale: z, w: crop.width * z, h: crop.height * z, crop })),
    ].map((r) =>
      r.scale === 12
        ? {
            ...r,
            crop: {
              left: crop.left + Math.round(crop.width / 3),
              top: crop.top + Math.round(crop.height / 3),
              width: Math.round(crop.width / 3),
              height: Math.round(crop.height / 3),
            },
            w: Math.round(crop.width / 3) * 12,
            h: Math.round(crop.height / 3) * 12,
          }
        : r,
    );
    const colW = Math.max(...rows.map((r) => r.w)) + 10;
    const parts = [];
    let top = 0;
    for (const r of rows) {
      for (let k = 0; k < seq.length; k++) {
        const p = seq[k];
        let img = sharp(p.data, { raw: { width: p.width, height: p.height, channels: 3 } });
        if (r.crop) img = sharp(await img.extract(r.crop).png().toBuffer());
        const buf = await img
          .resize(r.w, r.h, { kernel: r.scale >= 1 ? 'nearest' : 'lanczos3' })
          .png()
          .toBuffer();
        parts.push({
          input: label(
            `${tags[k]}${r.scale === 1 ? ' · 원래 크기' : r.scale > 1 ? ` · ×${r.scale}` : ''}`,
            colW - 10,
          ),
          left: k * colW,
          top,
        });
        parts.push({ input: buf, left: k * colW, top: top + 28 });
      }
      top += r.h + 40;
    }
    let sheet = sharp({
      create: { width: colW * seq.length, height: top, channels: 3, background: '#d8d8d8' },
    }).composite(parts);
    const meta = { width: colW * seq.length, height: top };
    const long = Math.max(meta.width, meta.height);
    let png = await sheet.png().toBuffer();
    if (long > 2048)
      png = await sharp(png)
        .resize(Math.round((meta.width * 2048) / long), Math.round((meta.height * 2048) / long))
        .png()
        .toBuffer();
    writeFileSync(join(out, `${place.id}${swap ? '-swap' : ''}.png`), png);
  }
  key[place.id] = {
    ...Object.fromEntries(order.map((m, i) => [LETTERS[i], m])),
    answer: place.answers[order[0]].split('test-results')[1] ?? place.answers[order[0]],
    crop,
  };
  console.log(place.id, 'done');
}
writeFileSync(join(out, 'key.json'), JSON.stringify(key, null, 1));
