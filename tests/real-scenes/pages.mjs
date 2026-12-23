// Step 187: the side-by-side pages. Four scenes a page, a row `3D input | final` at 1:1 (a final pixel is a
// page pixel; the 496-wide input is drawn twice as large), flaws numbered on both, and the same without
// numbers in raw/. Flaws: tests/real-scenes/flaws-187.json [{scene, at: [x, y] in final pixels, …}].
//   node tests/real-scenes/pages.mjs [answers folder, local]
import { existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const answers = process.argv[2] ?? 'local';
const ROOT = join('test-results/real-scenes', answers);
const OUT = 'docs/plans/pictures/real-scenes/187';
mkdirSync(join(OUT, 'raw'), { recursive: true });
const FLAWS = 'tests/real-scenes/flaws-187.json';
const flaws = existsSync(FLAWS) ? JSON.parse(readFileSync(FLAWS, 'utf8')) : [];
const scenes = readdirSync(ROOT)
  .filter((s) => existsSync(join(ROOT, s, 'final.png')))
  .sort();
const HEAD = 34,
  GAP = 8;
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
for (let p = 0; p * 4 < scenes.length; p++) {
  const rows = [];
  let y = 0,
    width = 0;
  for (const scene of scenes.slice(p * 4, p * 4 + 4)) {
    const { width: w, height: h } = await sharp(join(ROOT, scene, 'final.png')).metadata();
    rows.push({ scene, w, h, y });
    y += h + HEAD + GAP;
    width = Math.max(width, w * 2 + GAP);
  }
  const layers = [];
  let text = '',
    marks = '';
  for (const r of rows) {
    const input = await sharp(join(ROOT, r.scene, 'input.png'))
      .resize(r.w, r.h, { kernel: 'lanczos3' })
      .png()
      .toBuffer();
    layers.push({ input, left: 0, top: r.y + HEAD });
    layers.push({ input: join(ROOT, r.scene, 'final.png'), left: r.w + GAP, top: r.y + HEAD });
    text += `<text x="8" y="${r.y + 24}" class="t">${esc(r.scene)} · 3D 입력(2배로 키움)</text><text x="${r.w + GAP + 8}" y="${r.y + 24}" class="t">최종</text>`;
    flaws
      .filter((f) => f.scene === r.scene.slice(0, 2))
      .forEach((f, i) => {
        for (const left of [0, r.w + GAP]) {
          const cx = left + Math.min(r.w - 14, Math.max(14, f.at[0])),
            cy = r.y + HEAD + Math.min(r.h - 14, Math.max(14, f.at[1]));
          marks += `<circle cx="${cx}" cy="${cy}" r="12" fill="#d00" stroke="#fff" stroke-width="2"/><text x="${cx}" y="${cy + 6}" class="n">${i + 1}</text>`;
        }
      });
  }
  const svg = (inner) =>
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${y}"><style>.t{font:20px sans-serif;fill:#111}.n{font:bold 16px sans-serif;fill:#fff;text-anchor:middle}</style>${inner}</svg>`,
    );
  for (const [folder, inner] of [
    ['raw', text],
    ['', text + marks],
  ])
    await sharp({ create: { width, height: y, channels: 3, background: '#e8e8e8' } })
      .composite([...layers, { input: svg(inner), left: 0, top: 0 }])
      .png()
      .toFile(join(OUT, folder, `page-${p + 1}.png`));
  console.log(`page-${p + 1}`, rows.map((r) => r.scene.slice(0, 2)).join(' '));
}
