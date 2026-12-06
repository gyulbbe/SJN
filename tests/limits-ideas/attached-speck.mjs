// Step 133 (6-a C path), no AI call: the dot ATTACHED (D2) leaves where the valve was. Only where D2 turned
// fixture pixels into wall (result outline 255 with `attached: false`, a face without), grown by GROW px, a
// pixel ≥ DROP L* darker than the median of its 9×9 face neighbours takes their per-channel median.
// Everything else is the run's final byte for byte. Valve scene only (D2 changes no other saved answer,
// docs/attached-object-20261205.md 5절).
//   node tests/limits-ideas/attached-speck.mjs [--grow 6 --drop 10]
// Output: big-fixture-20261124/app/refined-k1128-ats/bath-white-90-424242.png
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? Number(process.argv[i + 1]) : d;
};
const GROW = arg('grow', 6),
  DROP = arg('drop', 10);
const T = 'test-results/big-fixture-20261124/app',
  F = 'bath-white-90-424242.png';
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const Lof = (r, g, b) => {
  const Y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : (24389 / 27) * Y;
};
const { data, info } = await sharp(join(T, 'refined-k1128', F))
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true });
const w = info.width,
  h = info.height,
  n = w * h;
const now = await sharp(join(T, 'refined-k1128-outline', F))
  .extractChannel(0)
  .raw()
  .toBuffer();
const off = await sharp(join(T, 'refined-na133-outline', F))
  .extractChannel(0)
  .raw()
  .toBuffer();
const face = (i) => now[i] !== 0 && now[i] !== 255;
const region = new Uint8Array(n);
let turned = 0;
for (let i = 0; i < n; i++)
  if (off[i] === 255 && face(i)) {
    turned++;
    const x = i % w,
      y = (i / w) | 0;
    for (let dy = -GROW; dy <= GROW; dy++)
      for (let dx = -GROW; dx <= GROW; dx++) {
        const xx = x + dx,
          yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < w && yy < h) region[yy * w + xx] = 1;
      }
  }
const L = new Float32Array(n);
for (let i = 0; i < n; i++) L[i] = Lof(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
const out = Buffer.from(data);
let fixed = 0;
for (let i = 0; i < n; i++) {
  if (!region[i] || !face(i)) continue;
  const nb = [],
    rgb = [[], [], []];
  for (let dy = -4; dy <= 4; dy++)
    for (let dx = -4; dx <= 4; dx++) {
      const j = i + dy * w + dx;
      if (j < 0 || j >= n || !face(j)) continue;
      nb.push(L[j]);
      for (let c = 0; c < 3; c++) rgb[c].push(data[j * 3 + c]);
    }
  if (nb.length < 30) continue;
  nb.sort((a, b) => a - b);
  if (nb[nb.length >> 1] - L[i] < DROP) continue;
  for (let c = 0; c < 3; c++) out[i * 3 + c] = rgb[c].sort((a, b) => a - b)[rgb[c].length >> 1];
  fixed++;
}
mkdirSync(join(T, 'refined-k1128-ats'), { recursive: true });
await sharp(out, { raw: { width: w, height: h, channels: 3 } })
  .png()
  .toFile(join(T, 'refined-k1128-ats', F));
console.log(JSON.stringify({ turned, region: region.reduce((a, b) => a + b, 0), fixed }));
