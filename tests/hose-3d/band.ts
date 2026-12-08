/**
 * Step 146 (docs/hose-3d-20261208.md 6절), no AI call, app code unchanged: three free post-steps on the
 * finished picture (today's refine), run only inside each shower's box (grounding.json), so an answer with
 * no shower comes out byte for byte the same.
 *   band   (P1-D1): a pixel within BAND px of the render's fixtures where the model drew something (its L*
 *          more than T from its wall around), the design has no line (behind.png) and the final went back
 *          to wall (within T / 2) takes the model's pixel: the shower the model drew next to the render's
 *          is kept, not only where the two overlap.
 *   render (P1-D2): a render shower pixel (capture vs behind.png) the final turned back to wall takes the
 *          render's pixel: the design's shape is kept, the model's drawing is not added.
 *   ghost  (P3-E1): a render shower pixel the final shows apart from its wall (T / 2) where the model drew
 *          wall (within T / 2) and the design has no line takes the final's wall colour around (the dashes
 *          in the render's shape left where the model drew its hose elsewhere).
 *   npx tsx tests/hose-3d/band.ts --mode band|render|ghost
 * Trees: the two hose-3d trees (refined-app) and the 113 answers of steps 143–145 (refined-s145app, the app).
 * Output: test-results/hose-3d-20261208/check/<mode>/<tree>/<file> (changed answers only) and summary.json.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { rgbToLab } from '../../src/lib/ai-export/color';
import { TREES } from '../limits-ideas/trees.mjs';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const MODE = arg('mode', 'band');
// Written before the results (6절): band 3 px, drawn T = 10 L*, lost T / 2, design line 4 L* within 1 px.
const BAND = 3,
  T = 10,
  LINE = 4;
const HOSE = 'test-results/hose-3d-20261208';
const OUT = join(HOSE, 'check', MODE);
const trees: [string, string][] = [
  [join(HOSE, 'app'), 'refined-app'],
  [join(HOSE, 'cf'), 'refined-app'],
  ...[...(TREES as string[]), join(process.cwd(), 'test-results/remain-ideas/cf/app')].map(
    (t) => [t, 'refined-s145app'] as [string, string],
  ),
];
const rgba = async (f: string) => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const key = (t: string) => t.split('test-results')[1].replace(/\\/g, '/').replace(/^\//, '');

type Img = { data: Buffer; info: { width: number; height: number } };
const lightness = (img: Img) => {
  const n = img.info.width * img.info.height;
  const L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = rgbToLab(img.data[i * 4], img.data[i * 4 + 1], img.data[i * 4 + 2])[0];
  return L;
};
const summary: Record<string, unknown>[] = [];
let total = 0,
  same = 0;
for (const [tree, ref] of trees) {
  if (!existsSync(join(tree, ref))) continue;
  for (const file of readdirSync(join(tree, ref))
    .filter((f) => f.endsWith('.png'))
    .sort()) {
    total++;
    const scene = file.replace(/-\d+\.png$/, '');
    const dir = join(tree, 'scenes', scene);
    const facts = JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')) as {
      scene: { fixtures: { kind: string; box: number[] }[] };
    };
    const showers = facts.scene.fixtures.filter((f) => f.kind === 'shower');
    if (!showers.length) {
      same++;
      continue;
    }
    const facesFile = join(tree, `${ref}-faces`, file.replace(/\.png$/, '.json'));
    const frame = existsSync(facesFile)
      ? (JSON.parse(readFileSync(facesFile, 'utf8')) as { frame: { dx: number; dy: number } }).frame
      : { dx: 0, dy: 0 };
    const [raw, fin, cap, behind, mask] = await Promise.all([
      rgba(join(tree, 'original', file)),
      rgba(join(tree, ref, file)),
      rgba(join(dir, 'capture.png')),
      rgba(join(dir, 'behind.png')),
      rgba(join(dir, 'mask.png')),
    ]);
    const { layout } = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as {
      layout: { scale: number; x: number; y: number };
    };
    const w = raw.info.width,
      h = raw.info.height,
      cw = cap.info.width,
      ch = cap.info.height;
    // Capture pixel under each answer pixel (moved by the shift).
    const capAt = new Int32Array(w * h).fill(-1);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const cx = Math.floor(((x - frame.dx + 0.5) / 2 - layout.x) / layout.scale),
          cy = Math.floor(((y - frame.dy + 0.5) / 2 - layout.y) / layout.scale);
        if (cx >= 0 && cy >= 0 && cx < cw && cy < ch) capAt[y * w + x] = cy * cw + cx;
      }
    const Lraw = lightness(raw),
      Lfin = lightness(fin);
    const design = Buffer.alloc(w * h * 4, 255);
    for (let i = 0; i < w * h; i++)
      if (capAt[i] >= 0) for (let k = 0; k < 4; k++) design[i * 4 + k] = behind.data[capAt[i] * 4 + k];
    const Ld = lightness({ data: design, info: { width: w, height: h } });
    const wallOf = (L: Float32Array, x: number, y: number) => {
      const v: number[] = [];
      for (let dy = -15; dy <= 15; dy += 3)
        for (let dx = -15; dx <= 15; dx += 3) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) continue;
          const nx = x + dx,
            ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h) v.push(L[ny * w + nx]);
        }
      return median(v);
    };
    const out = Buffer.from(fin.data);
    let changed = 0;
    const boxes: number[][] = [];
    for (const s of showers) {
      const x0 = Math.max(0, Math.floor(s.box[0] * w + frame.dx) - 8),
        y0 = Math.max(0, Math.floor(s.box[1] * h + frame.dy) - 8),
        x1 = Math.min(w - 1, Math.ceil(s.box[2] * w + frame.dx) + 8),
        y1 = Math.min(h - 1, Math.ceil(s.box[3] * h + frame.dy) + 8);
      boxes.push([x0, y0, x1, y1]);
      const fixture = (i: number) => capAt[i] >= 0 && mask.data[capAt[i] * 4] === 255;
      const renderShower = (i: number) => {
        const c = capAt[i];
        if (c < 0) return false;
        for (let k = 0; k < 3; k++)
          if (Math.abs(cap.data[c * 4 + k] - behind.data[c * 4 + k]) > 6) return true;
        return false;
      };
      const nearBy = (x: number, y: number, r: number, test: (i: number) => boolean) => {
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            const nx = x + dx,
              ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < w && ny < h && test(ny * w + nx)) return true;
          }
        return false;
      };
      const line = (i: number) => Math.abs(Ld[i] - wallOf(Ld, i % w, (i / w) | 0)) > LINE;
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const i = y * w + x;
          if (MODE === 'ghost') {
            // A render shower pixel the final shows apart from its wall where the model drew wall: the
            // final's wall colour there (per channel, the median of its ring), no design line within 1 px.
            if (!renderShower(i)) continue;
            if (Math.abs(Lfin[i] - wallOf(Lfin, x, y)) < T / 2) continue;
            if (Math.abs(Lraw[i] - wallOf(Lraw, x, y)) >= T / 2) continue;
            if (nearBy(x, y, 1, line)) continue;
            const ring: number[][] = [[], [], []];
            for (let dy = -15; dy <= 15; dy += 3)
              for (let dx = -15; dx <= 15; dx += 3) {
                if (Math.max(Math.abs(dx), Math.abs(dy)) < 7) continue;
                const nx = x + dx,
                  ny = y + dy;
                if (nx >= 0 && ny >= 0 && nx < w && ny < h)
                  for (let k = 0; k < 3; k++) ring[k].push(fin.data[(ny * w + nx) * 4 + k]);
              }
            for (let k = 0; k < 3; k++) out[i * 4 + k] = median(ring[k]);
            changed++;
            continue;
          }
          if (Math.abs(Lfin[i] - wallOf(Lfin, x, y)) >= T / 2) continue; // the final kept something here
          if (MODE === 'band') {
            if (!nearBy(x, y, BAND, fixture)) continue;
            if (Math.abs(Lraw[i] - wallOf(Lraw, x, y)) <= T) continue;
            if (nearBy(x, y, 1, line)) continue;
            for (let k = 0; k < 3; k++) out[i * 4 + k] = raw.data[i * 4 + k];
          } else {
            if (!renderShower(i)) continue;
            for (let k = 0; k < 3; k++) out[i * 4 + k] = cap.data[capAt[i] * 4 + k];
          }
          changed++;
        }
    }
    if (!changed) {
      same++;
      continue;
    }
    const dest = join(OUT, key(tree));
    mkdirSync(dest, { recursive: true });
    await sharp(out, { raw: { width: w, height: h, channels: 4 } })
      .removeAlpha()
      .png()
      .toFile(join(dest, file));
    summary.push({ tree: key(tree), file, changed, boxes });
    console.log(key(tree), file, changed);
  }
}
mkdirSync(OUT, { recursive: true });
writeFileSync(
  join(OUT, 'summary.json'),
  JSON.stringify({ mode: MODE, total, same, changed: summary }, null, 1),
);
console.log(MODE, `바이트 같음 ${same}/${total}`);
