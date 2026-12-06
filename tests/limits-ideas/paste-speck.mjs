// Step 133 (2-d C path), no AI call: the small dark points under a C2-pasted thin basin's underside (p11),
// where E1 filled the 1–4 px band outside the render outline only in places. Region: pixels where the app
// (k1128 = main) differs from the paste before (o126, `paste: false`), grown by 2 px — the pasted basin and
// the band E1 filled. Inside it, a pixel ≥ DROP L* darker than the median of its own row's 7 pixels
// (x−3..x+3) — a point broken out of a light row along the underside — takes their per-channel median.
// (First rule, 5×5 median and darker than above and below, missed p11: its points sit on the band's last
// row with darker wall below.) Only the bottom boundary rows of a fixture region in the result outline
// (refined-k1128-outline: a 255 pixel with a face pixel below it, or a face pixel with 255 above it), so
// the pasted basin's inside and its tap are never touched; a row window leaves vertical edges alone. Other answers are copied. Output: refined-k1128-pst.
//   node tests/limits-ideas/paste-speck.mjs [--drop 6] [--base k1128 --old o126 --out k1128-pst]
// Step 134: `--base m133 --old np134 --out m133-pst134` is the same rule against the paste before made with
// today's code (o126 was made before K1, so its difference also held rim pixels K1 changed).
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { TREES } from './trees.mjs';

const di = process.argv.indexOf('--drop');
const DROP = di > 0 ? Number(process.argv[di + 1]) : 6;
const opt = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const BASE = opt('base', 'k1128'),
  OLD = opt('old', 'o126'),
  OUT = opt('out', 'k1128-pst');
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const Lof = (r, g, b) => {
  const Y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : (24389 / 27) * Y;
};
const report = [];
for (const root of TREES) {
  const a = join(root, `refined-${BASE}`),
    o = join(root, `refined-${OLD}`),
    out = join(root, `refined-${OUT}`);
  if (!existsSync(a)) continue;
  mkdirSync(out, { recursive: true });
  for (const file of readdirSync(a).filter((f) => f.endsWith('.png'))) {
    if (!existsSync(join(o, file))) {
      copyFileSync(join(a, file), join(out, file));
      continue;
    }
    const { data, info } = await sharp(join(a, file))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const old = await sharp(join(o, file)).removeAlpha().raw().toBuffer();
    const w = info.width,
      h = info.height,
      n = w * h;
    const ch = new Uint8Array(n);
    for (let i = 0; i < n; i++)
      if (
        data[i * 3] !== old[i * 3] ||
        data[i * 3 + 1] !== old[i * 3 + 1] ||
        data[i * 3 + 2] !== old[i * 3 + 2]
      )
        ch[i] = 1;
    // only answers where C2 pasted something (more than K1's few rim pixels)
    if (ch.reduce((s, v) => s + v, 0) < 300) {
      copyFileSync(join(a, file), join(out, file));
      continue;
    }
    const region = new Uint8Array(n);
    for (let i = 0; i < n; i++)
      if (ch[i]) {
        const x = i % w,
          y = (i / w) | 0;
        for (let dy = -2; dy <= 2; dy++)
          for (let dx = -2; dx <= 2; dx++) {
            const xx = x + dx,
              yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < w && yy < h) region[yy * w + xx] = 1;
          }
      }
    const olFile = join(root, `refined-${BASE}-outline`, file);
    if (existsSync(olFile)) {
      const ol = await sharp(olFile).extractChannel(0).raw().toBuffer();
      for (let i = 0; i < n; i++) {
        const bottom =
          (ol[i] === 255 && i + w < n && ol[i + w] !== 255) ||
          (ol[i] !== 255 && i - w >= 0 && ol[i - w] === 255);
        if (!bottom) region[i] = 0;
      }
    }
    const L = new Float32Array(n);
    for (let i = 0; i < n; i++) L[i] = Lof(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
    const res = Buffer.from(data);
    let px = 0;
    for (let y = 2; y < h - 2; y++)
      for (let x = 3; x < w - 3; x++) {
        const i = y * w + x;
        if (!region[i]) continue;
        const nb = [],
          rgb = [[], [], []];
        for (let dx = -3; dx <= 3; dx++) {
          const j = i + dx;
          nb.push(L[j]);
          for (let c = 0; c < 3; c++) rgb[c].push(data[j * 3 + c]);
        }
        nb.sort((p, q) => p - q);
        if (nb[3] - L[i] < DROP) continue;
        for (let c = 0; c < 3; c++) res[i * 3 + c] = rgb[c].sort((p, q) => p - q)[3];
        px++;
      }
    if (px) {
      await sharp(res, { raw: { width: w, height: h, channels: 3 } })
        .png()
        .toFile(join(out, file));
      report.push({ tree: root.split('test-results')[1], file, px });
    } else copyFileSync(join(a, file), join(out, file));
  }
}
for (const r of report) console.log(`${r.tree} ${r.file}: ${r.px} px`);
console.log(
  `paste speck drop ${DROP}: ${report.length} answers changed, ${report.reduce((s, r) => s + r.px, 0)} px`,
);
writeFileSync(
  `test-results/limits-ideas/paste-speck${OUT === 'k1128-pst' ? '' : `-${OUT}`}.json`,
  JSON.stringify({ DROP, BASE, OLD, report }, null, 1),
);
