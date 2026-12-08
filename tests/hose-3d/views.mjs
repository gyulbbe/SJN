// Step 146 (docs/hose-3d-20261208.md 1절), no AI call: each hose scene in the three places the user sees or
// the AI gets it: the 2D editor (PhotoCompositor 1200 × 800), the 3D view (the editor's 3D, defaultRoomView)
// and the AI input capture (1024 px; the model gets it at half that). Per row: the three whole pictures,
// then the shower in each, ×N with no smoothing (N = 4 when it fits, the factor written on the panel).
// The shower's box comes from the same picture drawn without the shower (capture.ts HOSE_PARTS=1).
//   node tests/hose-3d/views.mjs
// Output: docs/plans/pictures/hose-3d/views-1.png … views-3.png
import { mkdirSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';

const SCENES = join(ROOT, 'test-results', 'hose-3d-20261208', 'app', 'scenes');
const OUT = join(ROOT, 'docs', 'plans', 'pictures', 'hose-3d');
mkdirSync(OUT, { recursive: true });
const VIEWS = [
  ['2D 편집', 'editor-2d.png', 'editor-2d-bare.png'],
  ['3D 화면', 'editor-3d.png', 'editor-3d-bare.png'],
  ['AI 입력(캡처)', 'capture.png', 'capture-bare.png'],
];
const WHOLE = 300,
  CROP_H = 300,
  LABEL = 20;
const text = (s, w, size = 14) =>
  Buffer.from(
    `<svg width="${w}" height="${LABEL}"><rect width="100%" height="100%" fill="#fff"/><text x="4" y="15" font-size="${size}" font-family="Malgun Gothic, Arial">${s}</text></svg>`,
  );
const raw = async (f) => sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true });
/** The box where the two pictures differ (any channel > 6), padded. */
const box = async (a, b) => {
  const [x, y] = [await raw(a), await raw(b)];
  const { width: w, height: h } = x.info;
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let i = 0; i < w * h; i++)
    for (let c = 0; c < 3; c++)
      if (Math.abs(x.data[i * 3 + c] - y.data[i * 3 + c]) > 6) {
        const px = i % w,
          py = (i / w) | 0;
        x0 = Math.min(x0, px);
        x1 = Math.max(x1, px);
        y0 = Math.min(y0, py);
        y1 = Math.max(y1, py);
        break;
      }
  const pad = 8;
  return {
    left: Math.max(0, x0 - pad),
    top: Math.max(0, y0 - pad),
    width: Math.min(w, x1 + pad + 1) - Math.max(0, x0 - pad),
    height: Math.min(h, y1 + pad + 1) - Math.max(0, y0 - pad),
  };
};
const scenes = readdirSync(SCENES).sort();
const rowsPerSheet = 5;
for (let s = 0; s * rowsPerSheet < scenes.length; s++) {
  const part = scenes.slice(s * rowsPerSheet, (s + 1) * rowsPerSheet);
  const comps = [];
  let y = 0,
    width = 0;
  for (const scene of part) {
    const dir = join(SCENES, scene);
    comps.push({ input: text(scene, 600, 15), left: 0, top: y });
    y += LABEL;
    let x = 0;
    const rowH = Math.max(Math.round((WHOLE * 2) / 3), CROP_H) + LABEL;
    for (const [name, file] of VIEWS) {
      const img = await sharp(join(dir, file))
        .resize(WHOLE, Math.round((WHOLE * 2) / 3), { fit: 'contain', background: '#fff' })
        .png()
        .toBuffer();
      comps.push({ input: text(name, WHOLE), left: x, top: y }, { input: img, left: x, top: y + LABEL });
      x += WHOLE + 4;
    }
    for (const [name, file, bare] of VIEWS) {
      const b = await box(join(dir, file), join(dir, bare));
      const n = Math.max(1, Math.min(4, Math.floor(CROP_H / b.height), Math.floor(260 / b.width)));
      const crop = await sharp(join(dir, file))
        .extract(b)
        .resize(b.width * n, b.height * n, { kernel: 'nearest' })
        .png()
        .toBuffer();
      const w = Math.max(b.width * n, 130);
      comps.push(
        { input: text(`${name} ×${n}`, w), left: x, top: y },
        { input: crop, left: x, top: y + LABEL },
      );
      x += w + 4;
    }
    width = Math.max(width, x);
    y += rowH + 6;
  }
  await sharp({ create: { width, height: y, channels: 3, background: '#d9d9d9' } })
    .composite(comps)
    .png()
    .toFile(join(OUT, `views-${s + 1}.png`));
  console.log(`views-${s + 1}.png`, part.join(' '));
}
