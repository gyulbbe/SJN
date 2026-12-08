/**
 * Step 146 (docs/hose-3d-20261208.md 2절), no AI call: how much of the shower the model drew (rail, hose,
 * handset, mixer) a refine stage turns back to wall. Around the shower (its box on the answer's grid, grown
 * 16 px), a pixel of the AI original is "drawn" when its L* differs from its wall (the median 7–15 px away,
 * sampled) by more than T = max(6, 0.4 × the input hose's contrast) and the design itself (the capture without
 * the shower, on the same grid) has no line within 2 px there (no grout or vein). A drawn pixel is "lost" in a
 * stage when that stage differs from its own wall there by less than T / 2.
 *   lost: lost ÷ drawn; offRender: share of drawn pixels more than 2 px from the render's shower;
 *   lostOn / lostOff: lost share of drawn pixels on (≤ 2 px) / off the render's shower
 * Works for the photo shower too (its render pixels: capture vs capture without it).
 *   npx tsx tests/hose-3d/loss.ts [--suffix app] [--tree <answers tree>] [--stages joints,colour,final]
 * Output: <tree>/../loss-<suffix>.json (one per tree name)
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import sharp from 'sharp';
import { rgbToLab } from '../../src/lib/ai-export/color';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const suffix = arg('suffix', 'app');
const TREE = arg('tree', 'test-results/hose-3d-20261208/app');
const stages = arg('stages', 'joints,colour,final').split(',');
const SCENES = existsSync(join(TREE, 'scenes'))
  ? join(TREE, 'scenes')
  : 'test-results/hose-3d-20261208/app/scenes';
const rgba = async (f: string) => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const parts = JSON.parse(readFileSync('test-results/hose-3d-20261208/parts.json', 'utf8')) as Record<
  string,
  { hoseL?: number; wallBehindL?: number }
>;
type Img = { data: Buffer; info: { width: number; height: number } };
const lightness = (img: Img) => {
  const n = img.info.width * img.info.height;
  const L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = rgbToLab(img.data[i * 4], img.data[i * 4 + 1], img.data[i * 4 + 2])[0];
  return L;
};
const out: Record<string, unknown> = {};
for (const file of readdirSync(join(TREE, 'original'))
  .filter((f) => f.endsWith('.png'))
  .sort()) {
  const scene = file.replace(/-\d+\.png$/, '');
  const dir = join(SCENES, scene);
  const facesFile = join(TREE, `refined-${suffix}-faces`, file.replace(/\.png$/, '.json'));
  const frame = existsSync(facesFile)
    ? (JSON.parse(readFileSync(facesFile, 'utf8')) as { frame: { dx: number; dy: number } }).frame
    : { dx: 0, dy: 0 };
  const raw = await rgba(join(TREE, 'original', file));
  const { width: w, height: h } = raw.info;
  const { layout } = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as {
    layout: { scale: number; x: number; y: number };
  };
  const [cap, bare] = await Promise.all([
    rgba(join(dir, 'capture.png')),
    rgba(join(dir, 'capture-bare.png')),
  ]);
  const cw = cap.info.width,
    ch = cap.info.height;
  // The design without the shower and the render's shower, on the answer's grid (moved by the shift).
  const design = Buffer.alloc(w * h * 4, 255);
  const render = new Uint8Array(w * h);
  let box = [w, h, -1, -1];
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const cx = Math.floor(((x - frame.dx + 0.5) / 2 - layout.x) / layout.scale),
        cy = Math.floor(((y - frame.dy + 0.5) / 2 - layout.y) / layout.scale);
      if (cx < 0 || cy < 0 || cx >= cw || cy >= ch) continue;
      const c = cy * cw + cx,
        i = y * w + x;
      for (let k = 0; k < 4; k++) design[i * 4 + k] = bare.data[c * 4 + k];
      let d = false;
      for (let k = 0; k < 3; k++) if (Math.abs(cap.data[c * 4 + k] - bare.data[c * 4 + k]) > 6) d = true;
      if (d) {
        render[i] = 1;
        box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
      }
    }
  const near = (set: Uint8Array, r: number) => {
    const g = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++)
      if (set[i]) {
        const x = i % w,
          y = (i / w) | 0;
        for (let dy = -r; dy <= r; dy++)
          for (let dx = -r; dx <= r; dx++) {
            const nx = x + dx,
              ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < w && ny < h) g[ny * w + nx] = 1;
          }
      }
    return g;
  };
  const renderNear = near(render, 2);
  const T = Math.max(6, 0.4 * Math.abs((parts[scene]?.hoseL ?? 0) - (parts[scene]?.wallBehindL ?? 0)));
  const x0 = Math.max(0, box[0] - 16),
    y0 = Math.max(0, box[1] - 16),
    x1 = Math.min(w - 1, box[2] + 16),
    y1 = Math.min(h - 1, box[3] + 16);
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
  const Lraw = lightness(raw),
    Ld = lightness({ data: design, info: { width: w, height: h } });
  // Lines of the design (grout, veins) grown 2 px.
  const lines = new Uint8Array(w * h);
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++)
      if (Math.abs(Ld[y * w + x] - wallOf(Ld, x, y)) > T / 2) lines[y * w + x] = 1;
  const linesNear = near(lines, 2);
  const drawn: number[] = [];
  for (let y = y0; y <= y1; y++)
    for (let x = x0; x <= x1; x++) {
      const i = y * w + x;
      if (!linesNear[i] && Math.abs(Lraw[i] - wallOf(Lraw, x, y)) > T) drawn.push(i);
    }
  const row: Record<string, unknown> = {
    T: +T.toFixed(1),
    drawn: drawn.length,
    offRender: +(drawn.filter((i) => !renderNear[i]).length / Math.max(1, drawn.length)).toFixed(3),
  };
  for (const stage of stages) {
    const f =
      stage === 'final'
        ? join(TREE, `refined-${suffix}`, file)
        : join(TREE, `refined-${suffix}-${stage}`, file);
    if (!existsSync(f)) continue;
    const L = lightness(await rgba(f));
    let lost = 0,
      lostOn = 0,
      on = 0;
    for (const i of drawn) {
      const gone = Math.abs(L[i] - wallOf(L, i % w, (i / w) | 0)) < T / 2;
      if (renderNear[i]) on++;
      if (gone) {
        lost++;
        if (renderNear[i]) lostOn++;
      }
    }
    row[stage] = {
      lost: +(lost / Math.max(1, drawn.length)).toFixed(3),
      lostOn: +(lostOn / Math.max(1, on)).toFixed(3),
      lostOff: +((lost - lostOn) / Math.max(1, drawn.length - on)).toFixed(3),
    };
  }
  out[file.replace(/\.png$/, '')] = row;
  console.log(file, JSON.stringify(row));
}
writeFileSync(join(TREE, '..', `loss-${basename(TREE)}-${suffix}.json`), JSON.stringify(out, null, 1));
