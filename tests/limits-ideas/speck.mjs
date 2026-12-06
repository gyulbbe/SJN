// Step 133 (6-a C path), no AI call: remove small dark specks left on wall/floor faces after the refine
// (the 1–2 px dot where the valve was). On a run's final (`refined-<suffix>`) and its result outline
// (`refined-<suffix>-outline`, face pixels = neither 0 nor 255), a speck is a 4-connected group of face
// pixels each ≥ DROP L* darker than the median of its 9×9 face neighbours, with at most MAX px and a box no
// longer than BOX px (so grout and marble veins, which are long, are not specks). Its pixels take the
// per-channel median of the non-speck face neighbours. Written to `refined-<suffix>-speck`.
// --design 1: "darker" is measured against the design instead (scenes/<scene>/capture.png scaled by the
// 9×9 median of final ÷ design L*), so marks that the design's own tiles have (brick texture, veins) are
// not specks; written to `refined-<suffix>-speckd`.
//   node tests/limits-ideas/speck.mjs <suffix> [--drop 15 --max 30 --box 7 --design 1]
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { TREES } from './trees.mjs';

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? Number(process.argv[i + 1]) : d;
};
const suffix = process.argv[2];
const DROP = arg('drop', 15),
  MAX = arg('max', 30),
  BOX = arg('box', 7),
  DESIGN = arg('design', 0);
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const Lof = (r, g, b) => {
  const Y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : (24389 / 27) * Y;
};
const report = [];
let changedAnswers = 0;
for (const root of TREES) {
  const dir = join(root, `refined-${suffix}`);
  if (!existsSync(dir)) continue;
  const outDir = join(root, `refined-${suffix}-speck${DESIGN ? 'd' : ''}`);
  mkdirSync(outDir, { recursive: true });
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.png'))) {
    const { data, info } = await sharp(join(dir, file))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const w = info.width,
      h = info.height,
      n = w * h;
    const ol = join(root, `refined-${suffix}-outline`, file);
    if (!existsSync(ol)) {
      copyFileSync(join(dir, file), join(outDir, file));
      continue;
    }
    const outline = await sharp(ol).extractChannel(0).raw().toBuffer();
    const face = (i) => outline[i] !== 0 && outline[i] !== 255;
    const L = new Float32Array(n);
    for (let i = 0; i < n; i++) L[i] = Lof(data[i * 3], data[i * 3 + 1], data[i * 3 + 2]);
    const dark = new Uint8Array(n);
    let D;
    if (DESIGN) {
      const scene = file.replace(/-\d+\.png$/, '');
      const dd = await sharp(join(root, 'scenes', scene, 'capture.png'))
        .resize(w, h, { fit: 'fill' })
        .removeAlpha()
        .raw()
        .toBuffer();
      D = new Float32Array(n);
      for (let i = 0; i < n; i++) D[i] = Lof(dd[i * 3], dd[i * 3 + 1], dd[i * 3 + 2]);
    }
    for (let y = 4; y < h - 4; y++)
      for (let x = 4; x < w - 4; x++) {
        const i = y * w + x;
        if (!face(i)) continue;
        const nb = [];
        for (let dy = -4; dy <= 4; dy++)
          for (let dx = -4; dx <= 4; dx++) {
            const j = i + dy * w + dx;
            if (face(j)) nb.push(L[j]);
          }
        if (nb.length < 40) continue;
        if (D) {
          const g = [];
          for (let dy = -4; dy <= 4; dy++)
            for (let dx = -4; dx <= 4; dx++) {
              const j = i + dy * w + dx;
              if (face(j) && D[j] > 1) g.push(L[j] / D[j]);
            }
          g.sort((a, b) => a - b);
          if (g.length && D[i] * g[g.length >> 1] - L[i] >= DROP) dark[i] = 1;
          continue;
        }
        nb.sort((a, b) => a - b);
        if (nb[nb.length >> 1] - L[i] >= DROP) dark[i] = 1;
      }
    const seen = new Uint8Array(n);
    const out = Buffer.from(data);
    let specks = 0,
      px = 0;
    for (let s = 0; s < n; s++) {
      if (!dark[s] || seen[s]) continue;
      const comp = [s];
      seen[s] = 1;
      for (let k = 0; k < comp.length && comp.length <= MAX; k++) {
        const i = comp[k];
        for (const j of [i - 1, i + 1, i - w, i + w])
          if (j >= 0 && j < n && dark[j] && !seen[j]) {
            seen[j] = 1;
            comp.push(j);
          }
      }
      if (comp.length > MAX) {
        // mark the rest of a big group seen so it is not re-entered
        const st = [...comp];
        while (st.length) {
          const i = st.pop();
          for (const j of [i - 1, i + 1, i - w, i + w])
            if (j >= 0 && j < n && dark[j] && !seen[j]) {
              seen[j] = 1;
              st.push(j);
            }
        }
        continue;
      }
      const xs = comp.map((i) => i % w),
        ys = comp.map((i) => (i / w) | 0);
      if (Math.max(...xs) - Math.min(...xs) + 1 > BOX || Math.max(...ys) - Math.min(...ys) + 1 > BOX)
        continue;
      const inComp = new Set(comp);
      for (const i of comp) {
        const nb = [[], [], []];
        for (let dy = -4; dy <= 4; dy++)
          for (let dx = -4; dx <= 4; dx++) {
            const j = i + dy * w + dx;
            if (j < 0 || j >= n || !face(j) || inComp.has(j) || dark[j]) continue;
            for (let c = 0; c < 3; c++) nb[c].push(data[j * 3 + c]);
          }
        if (!nb[0].length) continue;
        for (let c = 0; c < 3; c++) out[i * 3 + c] = nb[c].sort((a, b) => a - b)[nb[c].length >> 1];
        px++;
      }
      specks++;
    }
    if (px) {
      await sharp(out, { raw: { width: w, height: h, channels: 3 } })
        .png()
        .toFile(join(outDir, file));
      changedAnswers++;
      report.push({ tree: root.split('test-results')[1], file, specks, px });
    } else copyFileSync(join(dir, file), join(outDir, file));
  }
}
for (const r of report) console.log(`${r.tree} ${r.file}: ${r.specks} specks, ${r.px} px`);
console.log(
  `speck${DESIGN ? ' vs design' : ''} drop ${DROP} max ${MAX} box ${BOX}: ${changedAnswers} answers changed, ${report.reduce((a, r) => a + r.px, 0)} px`,
);
mkdirSync('test-results/limits-ideas', { recursive: true });
writeFileSync(
  `test-results/limits-ideas/speck${DESIGN ? 'd' : ''}-${suffix}.json`,
  JSON.stringify({ DROP, MAX, BOX, report }, null, 1),
);
