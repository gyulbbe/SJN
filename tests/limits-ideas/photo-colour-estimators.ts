/**
 * Step 133 (docs/limits-ideas-20261206.md 8-a, E path), no AI call: other ways to read a photo product's
 * colour than the app's alpha-weighted mean (scene.ts averageColor), on the public catalogue photos of item 9
 * (test-results/photo-colour-20261126/catalog). For each photo's product pixels (alpha ≥ 0.5): L* at the
 * 50th / 75th / 90th percentile with the median a*, b* (a matte white product's lit side is nearer its own
 * colour than its shaded mean), and what prompt.ts colorWords says of each.
 *   npx tsx tests/limits-ideas/photo-colour-estimators.ts
 * Output: test-results/limits-ideas/photo-colour-estimators.json + table
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { colorWords } from '../../src/lib/ai-export/prompt';

const SRC = join(process.cwd(), 'test-results', 'photo-colour-20261126');
const catalog = JSON.parse(readFileSync(join(SRC, 'catalog', 'catalog.json'), 'utf8'));
const files = readdirSync(join(SRC, 'catalog', 'images'));
const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
const toLab = (r: number, g: number, b: number) => {
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047,
    Y = 0.2126 * R + 0.7152 * G + 0.0722 * B,
    Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
};
const fi = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
const gam = (v: number) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055);
const toHex = (L: number, a: number, b: number) => {
  const fy = (L + 16) / 116,
    X = 0.95047 * fi(fy + a / 500),
    Y = fi(fy),
    Z = 1.08883 * fi(fy - b / 200);
  const rgb = [
    3.2406 * X - 1.5372 * Y - 0.4986 * Z,
    -0.9689 * X + 1.8758 * Y + 0.0415 * Z,
    0.0557 * X - 0.204 * Y + 1.057 * Z,
  ];
  return `#${rgb
    .map((v) =>
      Math.round(Math.max(0, Math.min(255, gam(v))))
        .toString(16)
        .padStart(2, '0'),
    )
    .join('')}`;
};
const pct = (v: number[], p: number) =>
  [...v].sort((x, y) => x - y)[Math.min(v.length - 1, Math.floor(p * v.length))];
const rows = [];
for (const p of catalog.placements) {
  const photos = p.views.length
    ? p.views
    : p.images
        .filter((i: { kind: string }) => i.kind === 'product')
        .map((i: { id: string }) => ({ assetId: i.id, direction: '-' }));
  for (const view of photos) {
    const file = files.find((x) => x.startsWith(`${view.assetId}.`));
    if (!file) continue;
    const { data, info } = await sharp(join(SRC, 'catalog', 'images', file))
      .ensureAlpha()
      .resize(256, 256, { fit: 'inside' })
      .raw()
      .toBuffer({ resolveWithObject: true });
    const Ls: number[] = [],
      as: number[] = [],
      bs: number[] = [];
    let sr = 0,
      sg = 0,
      sb = 0,
      sw = 0;
    for (let i = 0; i < info.width * info.height; i++) {
      const al = data[i * 4 + 3] / 255;
      sr += data[i * 4] * al;
      sg += data[i * 4 + 1] * al;
      sb += data[i * 4 + 2] * al;
      sw += al;
      if (al < 0.5) continue;
      const [L, a, b] = toLab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
      Ls.push(L);
      as.push(a);
      bs.push(b);
    }
    const a = pct(as, 0.5),
      b = pct(bs, 0.5);
    const mean = toHex(...(toLab(sr / sw, sg / sw, sb / sw) as [number, number, number]));
    const est = Object.fromEntries(
      [
        ['mean', mean],
        ['p50', toHex(pct(Ls, 0.5), a, b)],
        ['p75', toHex(pct(Ls, 0.75), a, b)],
        ['p90', toHex(pct(Ls, 0.9), a, b)],
      ].map(([k, hex]) => [k, { hex, words: colorWords(hex) }]),
    );
    rows.push({
      kind: p.category,
      name: p.name,
      record: `${p.color}/${p.finish}`,
      view: view.direction,
      ...est,
    });
    console.log(
      `${p.category.padEnd(7)} ${p.name.slice(0, 18).padEnd(18)} ${view.direction.padEnd(3)} ${`${p.color}/${p.finish}`.padEnd(8)} ` +
        ['mean', 'p75', 'p90'].map((k) => `${k} ${est[k].hex} "${est[k].words.split(' (')[0]}"`).join(' | '),
    );
  }
}
mkdirSync('test-results/limits-ideas', { recursive: true });
writeFileSync('test-results/limits-ideas/photo-colour-estimators.json', JSON.stringify(rows, null, 1));
