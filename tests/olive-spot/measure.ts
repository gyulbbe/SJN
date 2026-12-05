/**
 * Item 4-b's numbers (docs/olive-spot-20261205.md 3절, set before any result was looked at), on the
 * finished pictures of tests/side-tile-ai/refine.ts run with SIDE_TILE_OUT=test-results/olive-spot:
 *
 * - spot (front wall, the wall whose middle is nearest the picture's): L* of the picture and of the
 *   capture, each blurred inside the face over 1.5% of the width; d = the difference less the face's
 *   median difference; spot pixels d > 4, in 4-connected pieces of at least 0.1% of the face. The spot
 *   share, the largest piece, mean and p95 of d, and the same on the face's left half.
 * - pattern (each wall): the app's joint score (joints.ts faceScores, capture against picture) and the
 *   contrast ratio, the spread of L* less its 3 px blur in the picture over the capture's.
 * - every face's mean L* and chroma, the ceramics' bright share and peak (fixture-glare's measure on
 *   the render's fixture mask), and with --base <sub> the ceramics' mean ΔE2000 against that picture.
 *
 * No AI call. Usage:
 *   npx tsx tests/olive-spot/measure.ts [--subs refined,refined-k1] [--base refined] [--out name] [--root tree]
 * Output: test-results/olive-spot/<name>.json (default measure.json) and a table on stdout.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import {
  deltaE2000,
  FIXTURE_REGION,
  projectCapture,
  projectMask,
  rgbToLab,
  type Pixels,
  type RegionMask,
} from '../../src/lib/ai-export/color';
import type { FluxInputLayout } from '../../src/lib/ai-export/contract';
import { fixtureMask } from '../../src/lib/ai-export/fixture-light';
import { blurInside, faceScores } from '../../src/lib/ai-export/joints';
import type { FluxScene } from '../../src/lib/ai-export/scene-contract';

const RESULTS = join(process.cwd(), 'test-results', 'olive-spot');
const arg = (name: string, fallback = '') => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
// --root <tree>: another side-tile-ai results tree (step 105: test-results/olive-spot/s105).
const OUT = arg('root') ? resolve(arg('root')) : RESULTS;
const subs = arg('subs', 'original,refined').split(',');
const base = arg('base');

async function rgba(file: string): Promise<Pixels> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
}
const gray = async (file: string) => new Uint8Array(await sharp(file).extractChannel(0).raw().toBuffer());
const lightness = (p: Pixels) => {
  const L = new Float32Array(p.width * p.height);
  for (let i = 0; i < L.length; i++) L[i] = rgbToLab(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2])[0];
  return L;
};
const quantile = (values: number[], q: number) => {
  if (!values.length) return 0;
  const s = [...values].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(q * s.length))];
};
const r1 = (v: number) => +v.toFixed(1),
  r2 = (v: number) => +v.toFixed(2),
  r3 = (v: number) => +v.toFixed(3);

type Scene = { capture: Pixels; mask: RegionMask; layout: FluxInputLayout; facts: FluxScene };
const scenes = new Map<string, Scene>();
async function scene(dir: string): Promise<Scene> {
  if (scenes.has(dir)) return scenes.get(dir)!;
  const regions = JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8')) as Omit<RegionMask, 'data'>;
  const loaded: Scene = {
    capture: await rgba(join(dir, 'capture.png')),
    mask: { ...regions, data: await gray(join(dir, 'mask.png')) },
    layout: (JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as { layout: FluxInputLayout })
      .layout,
    facts: (JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')) as { scene: FluxScene }).scene,
  };
  scenes.set(dir, loaded);
  return loaded;
}

/** The pixels of label k whose blur window lies inside the face (the face's rim left out). */
function inner(labels: Uint8Array, k: number, width: number, height: number, radius: number) {
  const n = width * height;
  const label = new Float32Array(n),
    ones = new Float32Array(n).fill(1);
  for (let i = 0; i < n; i++) if (labels[i] === k) label[i] = 1;
  const cover = blurInside(label, ones, width, height, radius).mean;
  const inside = new Uint8Array(n);
  for (let i = 0; i < n; i++) inside[i] = label[i] && cover[i] >= 0.999 ? 1 : 0;
  return { label, inside };
}

function spot(
  L: Float32Array,
  C: Float32Array,
  labels: Uint8Array,
  k: number,
  width: number,
  height: number,
) {
  const radius = Math.max(3, Math.round(0.015 * width));
  const { label, inside } = inner(labels, k, width, height, radius);
  const a = blurInside(L, label, width, height, radius).mean,
    b = blurInside(C, label, width, height, radius).mean;
  const idx: number[] = [];
  for (let i = 0; i < inside.length; i++) if (inside[i]) idx.push(i);
  const median = quantile(
    idx.map((i) => a[i] - b[i]),
    0.5,
  );
  const d = new Float32Array(L.length);
  let xs = 0;
  for (const i of idx) {
    d[i] = a[i] - b[i] - median;
    xs += i % width;
  }
  const middle = xs / Math.max(1, idx.length);
  // 4-connected pieces of spot pixels.
  const on = new Uint8Array(L.length);
  for (const i of idx) if (d[i] > 4) on[i] = 1;
  const seen = new Uint8Array(L.length);
  const pieces: number[][] = [];
  for (const start of idx) {
    if (!on[start] || seen[start]) continue;
    const piece: number[] = [];
    const stack = [start];
    seen[start] = 1;
    while (stack.length) {
      const i = stack.pop()!;
      piece.push(i);
      const x = i % width;
      for (const j of [x > 0 ? i - 1 : -1, x < width - 1 ? i + 1 : -1, i - width, i + width])
        if (j >= 0 && j < on.length && on[j] && !seen[j]) {
          seen[j] = 1;
          stack.push(j);
        }
    }
    if (piece.length >= 0.001 * idx.length) pieces.push(piece);
  }
  const summary = (pixels: number[], total: number, largest: number) => {
    const ds = pixels.map((i) => d[i]);
    return {
      share: r2((100 * pixels.length) / Math.max(1, total)),
      largest: r2((100 * largest) / Math.max(1, total)),
      mean: r1(ds.length ? ds.reduce((s, v) => s + v, 0) / ds.length : 0),
      p95: r1(quantile(ds, 0.95)),
    };
  };
  const all = pieces.flat();
  const left = idx.filter((i) => i % width < middle);
  const leftSpot = all.filter((i) => i % width < middle);
  const leftLargest = Math.max(0, ...pieces.map((p) => p.filter((i) => i % width < middle).length));
  return {
    pixels: idx.length,
    ...summary(all, idx.length, Math.max(0, ...pieces.map((p) => p.length))),
    left: summary(leftSpot, left.length, leftLargest),
  };
}

/**
 * Added after the first results (5절): a broad light patch (CF olive 90°, the judged spot) lies under
 * the 4 L* spot line after the 1.5% blur. Its unevenness: d blurred over 6% of the width inside the
 * face, less its median; the spread p95 − p5 and the share of the face more than 3 L* above.
 */
function broad(
  L: Float32Array,
  C: Float32Array,
  labels: Uint8Array,
  k: number,
  width: number,
  height: number,
) {
  const radius = Math.max(3, Math.round(0.06 * width));
  const { label } = inner(labels, k, width, height, 1);
  const { inside } = inner(labels, k, width, height, Math.round(0.015 * width));
  const a = blurInside(L, label, width, height, radius).mean,
    b = blurInside(C, label, width, height, radius).mean;
  const ds: number[] = [];
  for (let i = 0; i < inside.length; i++) if (inside[i]) ds.push(a[i] - b[i]);
  const median = quantile(ds, 0.5);
  const rel = ds.map((v) => v - median);
  return {
    spread: r1(quantile(rel, 0.95) - quantile(rel, 0.05)),
    above3: r2((100 * rel.filter((v) => v > 3).length) / Math.max(1, rel.length)),
  };
}

function contrast(
  L: Float32Array,
  C: Float32Array,
  labels: Uint8Array,
  k: number,
  width: number,
  height: number,
) {
  const { label, inside } = inner(labels, k, width, height, 3);
  const a = blurInside(L, label, width, height, 3).mean,
    b = blurInside(C, label, width, height, 3).mean;
  let sa = 0,
    sb = 0,
    n = 0;
  for (let i = 0; i < inside.length; i++)
    if (inside[i]) {
      sa += (L[i] - a[i]) ** 2;
      sb += (C[i] - b[i]) ** 2;
      n++;
    }
  return n ? Math.sqrt(sa / n) / Math.max(1e-6, Math.sqrt(sb / n)) : NaN;
}

function ceramics(L: Float32Array, labels: Uint8Array, count: number, width: number, height: number) {
  const out = [];
  for (let k = 1; k <= count; k++) {
    const { inside } = inner(labels, k, width, height, 2);
    const values: number[] = [];
    for (let i = 0; i < inside.length; i++) if (inside[i]) values.push(L[i]);
    if (values.length < 200) continue;
    const median = quantile(values, 0.5);
    out.push({
      bright: r3(values.filter((v) => v > median + 8).length / values.length),
      peak: r1(quantile(values, 0.98) - median),
    });
  }
  return out;
}

const rows: Record<string, unknown>[] = [];
for (const rev of readdirSync(OUT).filter((d) => existsSync(join(OUT, d, 'raw')))) {
  for (const sub of subs) {
    const dir = join(OUT, rev, sub);
    if (!existsSync(dir)) continue;
    for (const file of readdirSync(dir).filter((f) => f.endsWith('.png'))) {
      const id = file.slice(0, -4);
      const s = await scene(join(OUT, rev, 'scenes', id.replace(/-\d+$/, '')));
      const picture = await rgba(join(dir, file));
      const { width, height } = picture;
      const size = { width, height };
      const capture = projectCapture(s.capture, s.layout, size);
      const mask = projectMask(s.mask, s.layout, size);
      const L = lightness(picture),
        C = lightness(capture);
      // Each face's middle, mean L* and chroma.
      const faces = mask.regions.map((region, j) => {
        let n = 0,
          x = 0,
          sl = 0,
          sa = 0,
          sb = 0;
        for (let i = 0; i < mask.data.length; i++)
          if (mask.data[i] === j + 1) {
            const [l, aa, bb] = rgbToLab(
              picture.data[i * 4],
              picture.data[i * 4 + 1],
              picture.data[i * 4 + 2],
            );
            n++;
            x += i % width;
            sl += l;
            sa += aa;
            sb += bb;
          }
        return {
          k: j + 1,
          kind: region.kind,
          middle: x / Math.max(1, n),
          L: r1(sl / Math.max(1, n)),
          C: r1(Math.hypot(sa, sb) / Math.max(1, n)),
        };
      });
      const walls = faces.filter((f) => f.kind === 'wall');
      const front = walls.reduce((best, f) =>
        Math.abs(f.middle - width / 2) < Math.abs(best.middle - width / 2) ? f : best,
      );
      const scores = new Map(faceScores(capture, picture, mask).map((f) => [f.key, f.score]));
      const ceramic = fixtureMask(mask, s.facts.fixtures ?? []);
      let fixtureDE: number | undefined;
      if (base && sub !== base && existsSync(join(OUT, rev, base, file))) {
        const other = await rgba(join(OUT, rev, base, file));
        let sum = 0,
          n = 0;
        for (let i = 0; i < mask.data.length; i++)
          if (mask.data[i] === FIXTURE_REGION) {
            const p = (img: Pixels) => rgbToLab(img.data[i * 4], img.data[i * 4 + 1], img.data[i * 4 + 2]);
            sum += deltaE2000(p(picture), p(other));
            n++;
          }
        fixtureDE = r2(sum / Math.max(1, n));
      }
      const row = {
        rev,
        sub,
        id,
        spot: spot(L, C, mask.data, front.k, width, height),
        broad: broad(L, C, mask.data, front.k, width, height),
        faces: faces.map((f) => ({
          face:
            f === front ? 'front' : f.kind === 'floor' ? 'floor' : f.middle < width / 2 ? 'left' : 'right',
          L: f.L,
          C: f.C,
          joints: r3(scores.get(mask.regions[f.k - 1].key) ?? NaN),
          contrast: r2(contrast(L, C, mask.data, f.k, width, height)),
        })),
        ceramics: ceramics(L, ceramic.mask.data, ceramic.mask.regions.length, width, height),
        ...(fixtureDE !== undefined ? { fixtureDE } : {}),
      };
      rows.push(row);
      const sp = row.spot;
      console.log(
        `${rev}/${sub}/${id}`.padEnd(34),
        `spot ${sp.share}% big ${sp.largest}% d ${sp.mean}/${sp.p95} | left ${sp.left.share}% p95 ${sp.left.p95} | broad ${row.broad.spread}/${row.broad.above3}%`,
        '|',
        row.faces.map((f) => `${f.face} L${f.L} C${f.C} j${f.joints} c${f.contrast}`).join(' '),
        '|',
        row.ceramics.map((c) => `br${c.bright} pk${c.peak}`).join(' '),
        fixtureDE !== undefined ? `| fixΔE ${fixtureDE}` : '',
      );
    }
  }
}
writeFileSync(join(RESULTS, `${arg('out', 'measure')}.json`), JSON.stringify(rows, null, 1));
