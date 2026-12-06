// Step 133 (6-a C/D path), no AI call: the valve-scene dot is one pixel the result outline still calls fixture
// (255), alone inside wall. Candidate: fixture islands — 8-connected groups of outline 255 of at most MAX px
// that touch no larger fixture group — take the per-channel median of their face neighbours (9×9).
// Counts islands in every saved answer (side effects) and writes `refined-<suffix>-isl`.
//   node tests/limits-ideas/island.mjs <suffix> [--max 16]
import { copyFileSync, existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { TREES } from './trees.mjs';

const suffix = process.argv[2];
const mi = process.argv.indexOf('--max');
const MAX = mi > 0 ? Number(process.argv[mi + 1]) : 16;
const report = [];
for (const root of TREES) {
  const dir = join(root, `refined-${suffix}`);
  if (!existsSync(dir)) continue;
  const outDir = join(root, `refined-${suffix}-isl`);
  mkdirSync(outDir, { recursive: true });
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.png'))) {
    const ol = join(root, `refined-${suffix}-outline`, file);
    if (!existsSync(ol)) {
      copyFileSync(join(dir, file), join(outDir, file));
      continue;
    }
    const { data, info } = await sharp(join(dir, file))
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const w = info.width,
      n = w * info.height;
    const o = await sharp(ol).extractChannel(0).raw().toBuffer();
    const face = (i) => o[i] !== 0 && o[i] !== 255;
    const seen = new Uint8Array(n);
    const out = Buffer.from(data);
    let islands = 0,
      px = 0;
    for (let s = 0; s < n; s++) {
      if (o[s] !== 255 || seen[s]) continue;
      const comp = [s];
      seen[s] = 1;
      for (let k = 0; k < comp.length; k++) {
        const i = comp[k],
          x = i % w;
        for (const dy of [-1, 0, 1])
          for (const dx of [-1, 0, 1]) {
            if ((dx < 0 && x === 0) || (dx > 0 && x === w - 1)) continue;
            const j = i + dy * w + dx;
            if (j >= 0 && j < n && o[j] === 255 && !seen[j]) {
              seen[j] = 1;
              comp.push(j);
            }
          }
      }
      if (comp.length > MAX) continue;
      // only islands inside faces (every 8-neighbour outside the group is a face pixel)
      const inC = new Set(comp);
      let ok = true;
      for (const i of comp)
        for (const d of [-w - 1, -w, -w + 1, -1, 1, w - 1, w, w + 1]) {
          const j = i + d;
          if (j < 0 || j >= n || inC.has(j)) continue;
          if (!face(j)) ok = false;
        }
      if (!ok) continue;
      islands++;
      for (const i of comp) {
        const rgb = [[], [], []];
        for (let dy = -4; dy <= 4; dy++)
          for (let dx = -4; dx <= 4; dx++) {
            const j = i + dy * w + dx;
            if (j >= 0 && j < n && face(j)) for (let c = 0; c < 3; c++) rgb[c].push(data[j * 3 + c]);
          }
        for (let c = 0; c < 3; c++) out[i * 3 + c] = rgb[c].sort((a, b) => a - b)[rgb[c].length >> 1];
        px++;
      }
    }
    if (px) {
      await sharp(out, { raw: { width: w, height: info.height, channels: 3 } })
        .png()
        .toFile(join(outDir, file));
      report.push({ tree: root.split('test-results')[1], file, islands, px });
    } else copyFileSync(join(dir, file), join(outDir, file));
  }
}
for (const r of report) console.log(`${r.tree} ${r.file}: ${r.islands} islands, ${r.px} px`);
console.log(
  `islands ≤ ${MAX}px: ${report.length} answers changed, ${report.reduce((a, r) => a + r.px, 0)} px`,
);
writeFileSync(`test-results/limits-ideas/island-${suffix}.json`, JSON.stringify({ MAX, report }, null, 1));
