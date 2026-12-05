// Open issue 13-b (docs/layout-width-20261205.md): can a photo tell that it was taken at an angle?
// For every product of the local development catalog with a 정면 photo: the width the room shows
// against the registered width. shown ÷ registered = (the photo's visible width ÷ height) ÷
// (registered width ÷ height): one number. A contact sheet of the photos (sorted by it) is written
// so the angled ones can be told by eye. Read only: the store is copied first (as
// e2e/helpers/local-product-photo.ts). No AI call.
//
// Usage: node tests/layout-width/oblique.mjs
// Output: test-results/layout-width/oblique.json, oblique-sheet.jpg
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { join } from 'node:path';
import sharp from 'sharp';

const STORE = '.wrangler/development/v3';
const OUT = 'test-results/layout-width';
mkdirSync(OUT, { recursive: true });
const only = (dir) => {
  const files = readdirSync(dir).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite');
  return files.length === 1 ? join(dir, files[0]) : undefined;
};
const copy = (file, to) => {
  copyFileSync(file, to);
  for (const end of ['-wal', '-shm']) if (existsSync(file + end)) copyFileSync(file + end, to + end);
};
copy(only(join(STORE, 'd1', 'miniflare-D1DatabaseObject')), join(OUT, 'd1.sqlite'));
copy(only(join(STORE, 'r2', 'miniflare-R2BucketObject')), join(OUT, 'r2.sqlite'));
const blobs = join(STORE, 'r2', 'sjn-development-assets', 'blobs');
const d1 = new DatabaseSync(join(OUT, 'd1.sqlite')),
  r2 = new DatabaseSync(join(OUT, 'r2.sqlite'));
const rows = d1
  .prepare(
    'SELECT v.payload_json AS p FROM d1_materials m JOIN d1_material_versions v ON v.id = m.current_version_id',
  )
  .all();
const out = [];
for (const { p } of rows) {
  const material = JSON.parse(p);
  const view = material.views?.find((v) => v.direction === '정면');
  if (!view || !(material.widthMm > 0 && material.heightMm > 0)) continue;
  const asset = d1.prepare('SELECT object_key FROM d1_assets WHERE id = ?').get(view.assetId);
  const object = asset && r2.prepare('SELECT blob_id FROM _mf_objects WHERE key = ?').get(asset.object_key);
  const file = object && join(blobs, object.blob_id);
  if (!file || !existsSync(file)) continue;
  // The visible area as productContentBounds reads it: longest side ≤ 1024, alpha > 8.
  const image = sharp(file).ensureAlpha().resize(1024, 1024, { fit: 'inside', withoutEnlargement: true });
  const { data, info } = await image.raw().toBuffer({ resolveWithObject: true });
  let left = info.width,
    right = -1,
    top = info.height,
    bottom = -1;
  for (let y = 0; y < info.height; y++)
    for (let x = 0; x < info.width; x++)
      if (data[(y * info.width + x) * 4 + 3] > 8) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
  if (right < 0) continue;
  const visible = (right - left + 1) / (bottom - top + 1);
  const shown = material.heightMm * visible;
  out.push({
    name: material.name,
    category: material.category,
    widthMm: material.widthMm,
    heightMm: material.heightMm,
    shownMm: Math.round(shown),
    ratio: +(shown / material.widthMm).toFixed(2),
    file,
    crop: { left, top, width: right - left + 1, height: bottom - top + 1, scale: info.width },
  });
}
d1.close();
r2.close();
out.sort((a, b) => a.ratio - b.ratio);
writeFileSync(join(OUT, 'oblique.json'), JSON.stringify(out, null, 1));
for (const o of out)
  console.log(
    `${o.ratio.toFixed(2)}  ${String(o.shownMm).padStart(5)} / ${String(o.widthMm).padStart(5)}  ${o.category.padEnd(8)} ${o.name}`,
  );
// Contact sheet: 6 across, each photo's visible part on white, its ratio and name under it.
const W = 220,
  H = 200,
  per = 6;
const tiles = await Promise.all(
  out.map(async (o, i) => {
    const fitted = await sharp(o.file)
      .ensureAlpha()
      .resize(1024, 1024, { fit: 'inside', withoutEnlargement: true })
      .png()
      .toBuffer();
    const pic = await sharp(fitted)
      .extract(o.crop)
      .resize(W - 10, H - 40, { fit: 'inside' })
      .flatten({ background: 'white' })
      .png()
      .toBuffer();
    const label = Buffer.from(
      `<svg width="${W}" height="36"><rect width="100%" height="100%" fill="white"/><text x="4" y="14" font-family="Arial" font-size="13">${i + 1}. ${o.ratio.toFixed(2)} (${o.shownMm}/${o.widthMm})</text><text x="4" y="30" font-family="Arial" font-size="12">${o.name.replace(/[<&>]/g, '')}</text></svg>`,
    );
    return [
      { input: pic, left: (i % per) * W + 5, top: Math.floor(i / per) * H },
      { input: label, left: (i % per) * W, top: Math.floor(i / per) * H + H - 38 },
    ];
  }),
);
await sharp({
  create: {
    width: per * W,
    height: Math.ceil(out.length / per) * H,
    channels: 3,
    background: 'white',
  },
})
  .composite(tiles.flat())
  .jpeg({ quality: 88 })
  .toFile(join(OUT, 'oblique-sheet.jpg'));
