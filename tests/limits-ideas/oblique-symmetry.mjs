// Step 133 (docs/limits-ideas-20261206.md 13-b, E/G path), no AI call: can the photo's own silhouette tell an
// angled (3/4) front photo from a face-on one, where "shown ÷ registered width" could not (layout-width 5절)?
// A face-on product photo is nearly left-right symmetric; an angled one shows one side face. Per photo of
// test-results/layout-width/oblique.json (the 26 local catalogue front photos, same order as oblique-sheet.jpg):
//   mirror: IoU of the visible mask (alpha > 8) with its own left-right mirror about the visible box's centre
//   base:   the bottom contour's tilt, |mean lowest row of the left fifth − the right fifth| ÷ visible height
// Labels (by eye from oblique-sheet.jpg, written before this ran): angled = sheet 1–3, 15–23; face-on = the rest.
//   node tests/limits-ideas/oblique-symmetry.mjs
// Output: test-results/limits-ideas/oblique-symmetry.json + table on stdout
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const ANGLED = new Set([1, 2, 3, 15, 16, 17, 18, 19, 20, 21, 22, 23]);
const list = JSON.parse(readFileSync('test-results/layout-width/oblique.json', 'utf8'));
const rows = [];
for (const [i, o] of list.entries()) {
  const { data, info } = await sharp(o.file)
    .ensureAlpha()
    .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
    .extract(o.crop)
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width,
    h = info.height;
  const on = (x, y) => data[(y * w + x) * 4 + 3] > 8;
  let both = 0,
    any = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const a = on(x, y),
        b = on(w - 1 - x, y);
      if (a && b) both++;
      if (a || b) any++;
    }
  const lowest = (x) => {
    for (let y = h - 1; y >= 0; y--) if (on(x, y)) return y;
    return 0;
  };
  const fifth = Math.max(1, Math.floor(w / 5));
  let l = 0,
    r = 0;
  for (let x = 0; x < fifth; x++) {
    l += lowest(x);
    r += lowest(w - 1 - x);
  }
  rows.push({
    n: i + 1,
    name: o.name,
    angled: ANGLED.has(i + 1),
    ratio: o.ratio,
    mirror: +(both / any).toFixed(3),
    base: +(Math.abs(l - r) / fifth / h).toFixed(3),
  });
}
for (const r of rows)
  console.log(
    `${String(r.n).padStart(2)} ${r.angled ? 'ANGLED ' : 'face-on'} mirror ${r.mirror.toFixed(3)} base ${r.base.toFixed(3)} ratio ${r.ratio}  ${r.name}`,
  );
const sep = (key) => {
  const a = rows.filter((r) => r.angled).map((r) => r[key]),
    f = rows.filter((r) => !r.angled).map((r) => r[key]);
  return { angled: [Math.min(...a), Math.max(...a)], faceOn: [Math.min(...f), Math.max(...f)] };
};
const summary = { mirror: sep('mirror'), base: sep('base'), ratio: sep('ratio') };
console.log(JSON.stringify(summary));
mkdirSync('test-results/limits-ideas', { recursive: true });
writeFileSync('test-results/limits-ideas/oblique-symmetry.json', JSON.stringify({ summary, rows }, null, 1));
