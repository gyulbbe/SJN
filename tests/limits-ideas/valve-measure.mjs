// Step 133 (6-a), no AI call: the two marks ATTACHED (D2) leaves in the valve scene
// big-fixture-20261124/app bath-white-90-424242 — the 1–2 px dot where the valve was, and the grey pipe on the
// floor behind the toilet — counted on a run's final (default k1128 = today's main, byte-checked = m133).
//   dot:  in the valve box (760–792, 480–520) the pixels ≥ 10 L* darker than the median of their 9×9 neighbours
//   pipe: in the box behind the toilet (735–775, 520–612), non-fixture pixels of the design whose final L*
//         is ≥ 12 below the design's (design = scenes/bath-white-90/capture.png)
//   node tests/limits-ideas/valve-measure.mjs [suffix...]
import { join } from 'node:path';
import sharp from 'sharp';

const T = 'test-results/big-fixture-20261124/app';
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const Lof = (r, g, b) => {
  const Y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : (24389 / 27) * Y;
};
const load = async (file, size) => {
  const img = size ? sharp(file).resize(size.w, size.h) : sharp(file);
  const { data, info } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const L = new Float32Array(info.width * info.height);
  for (let i = 0; i < L.length; i++) L[i] = Lof(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
  return { L, w: info.width, h: info.height };
};
const out = {};
for (const suffix of process.argv.slice(2).length ? process.argv.slice(2) : ['k1128']) {
  const f = await load(join(T, `refined-${suffix}`, 'bath-white-90-424242.png'));
  const d = await load(join(T, 'scenes/bath-white-90/capture.png'), f);
  const m = await sharp(join(T, 'scenes/bath-white-90/mask.png'))
    .extractChannel(0)
    .resize(f.w, f.h, { kernel: 'nearest' })
    .raw()
    .toBuffer();
  let dot = 0,
    dotMax = 0,
    pipe = 0,
    pipeSum = 0;
  for (let y = 480; y <= 520; y++)
    for (let x = 760; x <= 792; x++) {
      const nb = [];
      for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) nb.push(f.L[(y + dy) * f.w + x + dx]);
      nb.sort((a, b) => a - b);
      const drop = nb[40] - f.L[y * f.w + x];
      if (drop >= 10) {
        dot++;
        dotMax = Math.max(dotMax, drop);
      }
    }
  for (let y = 520; y <= 612; y++)
    for (let x = 735; x <= 775; x++) {
      const i = y * f.w + x;
      if (m[i] === 255) continue;
      const drop = d.L[i] - f.L[i];
      if (drop >= 12) {
        pipe++;
        pipeSum += drop;
      }
    }
  out[suffix] = {
    dot,
    dotMaxDrop: +dotMax.toFixed(1),
    pipe,
    pipeMeanDrop: pipe ? +(pipeSum / pipe).toFixed(1) : 0,
  };
  console.log(suffix, JSON.stringify(out[suffix]));
}
