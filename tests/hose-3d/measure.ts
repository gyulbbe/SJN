/**
 * Step 146 (docs/hose-3d-20261208.md 2절), no AI call: the hose of each answer, in the AI original and after
 * each refine stage, against the 3D input (tests/hose-3d/parts.ts hose-mask.png, the hose drawn as a tube).
 * The input's hose pixels are put on the answer's grid (layout, ×2) and moved by the answer's framing shift
 * (refined-<suffix>-faces/*.json frame). Per picture:
 *   - wall: per hose pixel, the median L* of the picture 4–8 px away outside the shower (the shower: where the
 *     capture and the capture without it differ, grown 2 px)
 *   - kept: share of the input's hose pixels with a pixel within 2 px whose L* differs from that wall by more
 *     than max(4, 0.4 × the input's own hose contrast): the hose still drawn there
 *   - pieces: 8-connected groups of kept hose pixels (the input's own count beside it: the handset and holder
 *     cut it too)
 *   - extra: pixels in the shower's box grown 24 px, outside the shower grown 4 px, darker / lighter than their
 *     wall by more than that threshold: a second hose, a shadow or something else the model drew
 *   - hoseL / hoseC: median L* and C* of the kept hose pixels (the darkest within 2 px)
 * Stages: raw (AI original as the app shows it: original/), joints, colour, final (refined-<suffix>/).
 *   npx tsx tests/hose-3d/measure.ts [--suffix app] [--stages raw,joints,colour,final]
 * Output: test-results/hose-3d-20261208/measure-<suffix>.json
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { rgbToLab } from '../../src/lib/ai-export/color';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const suffix = arg('suffix', 'app');
const stages = arg('stages', 'raw,joints,colour,final').split(',');
const TREE = process.env.HOSE_TREE ?? 'test-results/hose-3d-20261208/app';
const SCENES = join(TREE, 'scenes');
const rgba = async (f: string) => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const gray = async (f: string) => sharp(f).greyscale().raw().toBuffer({ resolveWithObject: true });
type Img = { data: Buffer; info: { width: number; height: number } };
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const stageFile = (stage: string, file: string) =>
  stage === 'raw'
    ? join(TREE, 'original', file)
    : stage === 'final'
      ? join(TREE, `refined-${suffix}`, file)
      : join(TREE, `refined-${suffix}-${stage}`, file);

export type HoseMeasure = {
  kept: number;
  pieces: number;
  extra: number;
  extraDark: number;
  hoseL: number;
  hoseC: number;
  wallL: number;
  contrast: number;
};
/** Measure the hose pixels `hose` (indices on the picture's grid) in `img`. */
export function measureHose(
  img: Img,
  hose: Int32Array,
  shower: Uint8Array,
  box: [number, number, number, number],
  threshold: number,
): HoseMeasure {
  const { width: w, height: h } = img.info;
  const lab = (i: number) => rgbToLab(img.data[i * 4], img.data[i * 4 + 1], img.data[i * 4 + 2]);
  const Lc = new Float32Array(w * h).fill(NaN);
  const L = (i: number) => (Number.isNaN(Lc[i]) ? (Lc[i] = lab(i)[0]) : Lc[i]);
  const wallAt = (x: number, y: number) => {
    const v: number[] = [];
    for (let dy = -8; dy <= 8; dy += 2)
      for (let dx = -8; dx <= 8; dx += 2) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < 4) continue;
        const nx = x + dx,
          ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        if (!shower[j]) v.push(L(j));
      }
    return median(v);
  };
  const kept = new Uint8Array(w * h);
  let keptN = 0;
  const hoseL: number[] = [],
    hoseC: number[] = [],
    walls: number[] = [],
    contrasts: number[] = [];
  for (const i of hose) {
    const x = i % w,
      y = (i / w) | 0;
    const wall = wallAt(x, y);
    if (Number.isNaN(wall)) continue;
    walls.push(wall);
    let best = -1,
      bestD = 0;
    for (let dy = -2; dy <= 2; dy++)
      for (let dx = -2; dx <= 2; dx++) {
        const nx = x + dx,
          ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
        const j = ny * w + nx;
        const d = Math.abs(L(j) - wall);
        if (d > bestD) ((bestD = d), (best = j));
      }
    contrasts.push(bestD);
    if (bestD > threshold) {
      kept[i] = 1;
      keptN++;
      const [l, a, b] = lab(best);
      hoseL.push(l);
      hoseC.push(Math.hypot(a, b));
    }
  }
  // Pieces of kept hose pixels.
  let pieces = 0;
  const seen = new Uint8Array(w * h);
  for (const s of hose) {
    if (!kept[s] || seen[s]) continue;
    pieces++;
    const stack = [s];
    seen[s] = 1;
    while (stack.length) {
      const p = stack.pop()!;
      const x = p % w,
        y = (p / w) | 0;
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const nx = x + dx,
            ny = y + dy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = ny * w + nx;
          if (kept[j] && !seen[j]) ((seen[j] = 1), stack.push(j));
        }
    }
  }
  // Extra: around the shower, outside it grown 4 px.
  const grown = new Uint8Array(w * h);
  for (let i = 0; i < w * h; i++)
    if (shower[i]) {
      const x = i % w,
        y = (i / w) | 0;
      for (let dy = -4; dy <= 4; dy++)
        for (let dx = -4; dx <= 4; dx++) {
          const nx = x + dx,
            ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h) grown[ny * w + nx] = 1;
        }
    }
  let extra = 0,
    extraDark = 0;
  const [x0, y0, x1, y1] = box;
  for (let y = Math.max(0, y0 - 24); y <= Math.min(h - 1, y1 + 24); y += 1)
    for (let x = Math.max(0, x0 - 24); x <= Math.min(w - 1, x1 + 24); x += 1) {
      const i = y * w + x;
      if (grown[i]) continue;
      // The wall here: 9 px around, sampled.
      const v: number[] = [];
      for (let dy = -9; dy <= 9; dy += 3)
        for (let dx = -9; dx <= 9; dx += 3) {
          const nx = x + dx,
            ny = y + dy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && !grown[ny * w + nx]) v.push(L(ny * w + nx));
        }
      const d = L(i) - median(v);
      if (Math.abs(d) > threshold * 1.5) {
        extra++;
        if (d < 0) extraDark++;
      }
    }
  return {
    kept: +(keptN / Math.max(1, walls.length)).toFixed(3),
    pieces,
    extra,
    extraDark,
    hoseL: +median(hoseL).toFixed(1),
    hoseC: +median(hoseC).toFixed(1),
    wallL: +median(walls).toFixed(1),
    contrast: +median(contrasts).toFixed(1),
  };
}

/** The input's hose and shower on the answer's grid, moved by the framing shift. */
export async function hoseOnGrid(
  scene: string,
  width: number,
  height: number,
  shift: { dx: number; dy: number },
) {
  const dir = join(SCENES, scene);
  const { layout } = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as {
    layout: { scale: number; x: number; y: number };
  };
  const mask = await gray(join(dir, 'hose-mask.png'));
  const [cap, bare] = await Promise.all([
    rgba(join(dir, 'capture.png')),
    rgba(join(dir, 'capture-bare.png')),
  ]);
  const cw = mask.info.width,
    ch = mask.info.height;
  const hose: number[] = [];
  const shower = new Uint8Array(width * height);
  let box: [number, number, number, number] = [width, height, -1, -1];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      // Answer pixel → capture pixel (inverse of capture × scale + offset, × 2, + shift).
      const cx = Math.floor(((x - shift.dx + 0.5) / 2 - layout.x) / layout.scale),
        cy = Math.floor(((y - shift.dy + 0.5) / 2 - layout.y) / layout.scale);
      if (cx < 0 || cy < 0 || cx >= cw || cy >= ch) continue;
      const c = cy * cw + cx;
      const i = y * width + x;
      if (mask.data[c] === 255) hose.push(i);
      let differs = false;
      for (let k = 0; k < 3; k++)
        if (Math.abs(cap.data[c * 4 + k] - bare.data[c * 4 + k]) > 6) differs = true;
      if (differs) {
        shower[i] = 1;
        box = [Math.min(box[0], x), Math.min(box[1], y), Math.max(box[2], x), Math.max(box[3], y)];
      }
    }
  // Grow the shower 2 px.
  const grown = Uint8Array.from(shower);
  for (let i = 0; i < width * height; i++)
    if (shower[i])
      for (let dy = -2; dy <= 2; dy++)
        for (let dx = -2; dx <= 2; dx++) {
          const x = (i % width) + dx,
            y = ((i / width) | 0) + dy;
          if (x >= 0 && y >= 0 && x < width && y < height) grown[y * width + x] = 1;
        }
  return { hose: Int32Array.from(hose), shower: grown, box };
}

if (import.meta.url.endsWith(process.argv[1].replace(/\\/g, '/').split('/').pop()!)) {
  const parts = JSON.parse(readFileSync('test-results/hose-3d-20261208/parts.json', 'utf8')) as Record<
    string,
    { hoseL?: number; wallBehindL?: number }
  >;
  const out: Record<string, unknown> = {};
  for (const file of readdirSync(join(TREE, 'original'))
    .filter((f) => f.endsWith('.png'))
    .sort()) {
    const scene = file.replace(/-\d+\.png$/, '');
    if (!existsSync(join(SCENES, scene, 'hose-mask.png'))) continue;
    const facesFile = join(TREE, `refined-${suffix}-faces`, file.replace(/\.png$/, '.json'));
    const frame = existsSync(facesFile)
      ? (JSON.parse(readFileSync(facesFile, 'utf8')) as { frame: { dx: number; dy: number } }).frame
      : { dx: 0, dy: 0 };
    const first = await rgba(join(TREE, 'original', file));
    const { width, height } = first.info;
    const grid = await hoseOnGrid(scene, width, height, frame);
    const inputContrast = Math.abs((parts[scene].hoseL ?? 0) - (parts[scene].wallBehindL ?? 0));
    const threshold = Math.max(4, 0.4 * inputContrast);
    // The input as the model saw it, on the answer's grid without the shift.
    const row: Record<string, HoseMeasure> = {};
    for (const stage of stages) {
      const f = stageFile(stage, file);
      if (!existsSync(f)) continue;
      row[stage] = measureHose(await rgba(f), grid.hose, grid.shower, grid.box, threshold);
    }
    out[file.replace(/\.png$/, '')] = { frame, threshold: +threshold.toFixed(1), ...row };
    console.log(file, JSON.stringify(row));
  }
  writeFileSync(
    join(TREE, `../measure-${TREE.split(/[\\/]/).pop()}-${suffix}.json`),
    JSON.stringify(out, null, 1),
  );
}
