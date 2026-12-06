// Step 133 (4-a), no AI call: wall L*, C*, hue and bright % (wallColour copied from tests/olive-name/stats.mjs,
// which runs on import) of the local FLUX raw answers in test-results/limits-ideas/olive/{cur,g1,g2}/raw.
//   node tests/limits-ideas/olive-stats.mjs
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
const lab = (r, g, b) => {
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047,
    Y = 0.2126 * R + 0.7152 * G + 0.0722 * B,
    Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
};
export async function wallColour(image, dir) {
  const regions = JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8')).regions;
  const pic = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = await sharp(join(dir, 'mask.png'))
    .extractChannel(0)
    .resize(pic.info.width, pic.info.height, { kernel: 'nearest' })
    .raw()
    .toBuffer();
  const s = [0, 0, 0];
  let n = 0,
    bright = 0;
  for (let i = 0; i < mask.length; i++) {
    const k = mask[i];
    if (!k || k === 255 || regions[k - 1]?.kind !== 'wall') continue;
    const L = lab(pic.data[i * 3], pic.data[i * 3 + 1], pic.data[i * 3 + 2]);
    for (let c = 0; c < 3; c++) s[c] += L[c];
    if (L[0] > 92) bright++;
    n++;
  }
  const [L, A, B] = s.map((v) => v / n);
  const h = ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360;
  // bright: the share of wall pixels above L* 92 (reflections and glare; light grout is about 84), in percent.
  return {
    L: +L.toFixed(1),
    C: +Math.hypot(A, B).toFixed(1),
    h: Math.round(h),
    bright: +((100 * bright) / n).toFixed(2),
  };
}
// --cf: the step-29 Cloudflare tree (reuse.mjs, cloud.ts), today's prompt (cur) and the app's (n2) only.
// --alt: the step-30 local alternatives (alt.mjs), with the bath front's patchiness.
const TREE = join(process.cwd(), 'test-results', 'limits-ideas', 'olive');
const revs = ['cur', 'g1', 'g2'];
const ids = readdirSync(join(TREE, 'cur', 'raw'))
  .filter((x) => x.endsWith('.png'))
  .map((x) => x.slice(0, -4))
  .sort();
const rows = {};
for (const id of ids) {
  const dir = join(TREE, 'cur', 'scenes', id.replace(/-\d+$/, ''));
  const row = { app: await wallColour(join(dir, 'capture.png'), dir) };
  for (const rev of revs)
    if (existsSync(join(TREE, rev, 'raw', `${id}.png`)))
      row[rev] = await wallColour(join(TREE, rev, 'raw', `${id}.png`), dir);
  rows[id] = row;
  console.log(
    id.padEnd(24),
    ...['app', ...revs].map((r) =>
      (row[r] ? `${r} L${row[r].L} C${row[r].C} h${row[r].h} b${row[r].bright}` : '').padEnd(30),
    ),
  );
}
const mean = (rev, key, f = () => true) => {
  const s = ids.filter(f).filter((id) => rows[id][rev]);
  return +(s.reduce((a, id) => a + rows[id][rev][key], 0) / s.length).toFixed(1);
};
const summary = {};
for (const [name, f] of [
  ['all', () => true],
  ['bath', (id) => id.startsWith('bath')],
  ['toilet', (id) => !id.startsWith('bath')],
])
  summary[name] = Object.fromEntries(
    ['app', ...revs].map((r) => [
      r,
      { L: mean(r, 'L', f), C: mean(r, 'C', f), h: mean(r, 'h', f), bright: mean(r, 'bright', f) },
    ]),
  );
console.log(JSON.stringify(summary, null, 1));
writeFileSync(join(TREE, 'stats.json'), JSON.stringify({ rows, summary }, null, 1));
