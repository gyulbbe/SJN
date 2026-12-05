// Item 4-c (step 112, docs/black-corner-20261205.md 1절): how dark the wall–wall corners are against
// the middle of the same wall, in the design (capture) and in the AI's pictures (raw and refined). No AI call.
//
// Per wall and row: the run of that wall's pixels; an end touching another wall (within 3 px) is a
// corner. Corner band: 3–15 px from that end; middle: the run's middle 30%. Pixels within 6 px of the
// floor, ceiling, background or a fixture are left out, and runs under 60 px. Distances are in capture
// pixels (1024 wide) and scale with the picture.
//   dL     L*(middle) − L*(corner band), from each band's mean linear luminance (positive: darker corner)
//   ratio  Y(corner band) / Y(middle)
//   edge   11-23's wall–wall number (tests/room-depth/depth-stats.mjs): |ΔL*| of the bands 3–12 px
//          either side of the corner line
//
// Usage: node tests/black-corner/corner-stats.mjs <out-name> <tree>[,<tree>…] [<suffix>,…]
//   <tree>: a results folder with scenes/<scene>/ and original/<scene>-<seed>.png (side-tile-ai layout)
//   <suffix>: refined-<suffix>/ folders to read too ('' or 'refined' for refined/)
// Output: test-results/black-corner/<out-name>.json and a table.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';

const OUT = join(ROOT, 'test-results', 'black-corner');
mkdirSync(OUT, { recursive: true });
const [name = 'corners', treesArg = '', suffixArg = ''] = process.argv.slice(2);
const trees = treesArg
  .split(',')
  .filter(Boolean)
  .map((t) => resolve(t));
const suffixes = suffixArg.split(',').filter((s) => s !== undefined);

const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const LIN = Float64Array.from({ length: 256 }, (_, v) => lin(v));
const lstarOf = (Y) => (Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : (24389 / 27) * Y);

/** The capture's labels on a picture's own pixel grid (as tests/room-depth/depth-stats.mjs). */
async function labelsFor(dir, width, height) {
  const m = await sharp(join(dir, 'mask.png')).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  const cw = m.info.width,
    ch = m.info.height;
  if (width === cw && height === ch) return m.data;
  const saved = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8'));
  const layout = saved.layout ?? saved;
  const kx = layout.width / width,
    ky = layout.height / height;
  const out = new Uint8Array(width * height);
  for (let v = 0; v < height; v++) {
    const y = Math.floor((((v + 0.5) * ky - layout.y) * ch) / layout.contentHeight);
    for (let u = 0; u < width; u++) {
      const x = Math.floor((((u + 0.5) * kx - layout.x) * cw) / layout.contentWidth);
      out[v * width + u] = x < 0 || y < 0 || x >= cw || y >= ch ? 0 : m.data[y * cw + x];
    }
  }
  return out;
}
/** Box dilation of a 0/1 mask by r pixels. */
function dilate(mask, w, h, r) {
  const a = new Uint8Array(mask.length),
    b = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++) {
    let last = -1e9;
    for (let x = 0; x < w; x++)
      if (mask[y * w + x]) last = x;
      else if (x - last <= r) a[y * w + x] = 1;
    for (let x = 0; x < w; x++) if (mask[y * w + x]) a[y * w + x] = 1;
    last = 1e9;
    for (let x = w - 1; x >= 0; x--)
      if (mask[y * w + x]) last = x;
      else if (last - x <= r) a[y * w + x] = 1;
  }
  for (let x = 0; x < w; x++) {
    let last = -1e9;
    for (let y = 0; y < h; y++)
      if (a[y * w + x]) last = y;
      else if (y - last <= r) b[y * w + x] = 1;
    for (let y = 0; y < h; y++) if (a[y * w + x]) b[y * w + x] = 1;
    last = 1e9;
    for (let y = h - 1; y >= 0; y--)
      if (a[y * w + x]) last = y;
      else if (last - y <= r) b[y * w + x] = 1;
  }
  return b;
}

async function corners(file, dir) {
  const regions = JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8')).regions;
  const img = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const { width: w, height: h } = img.info;
  const s = w / 1024;
  const labels = await labelsFor(dir, w, h);
  const Y = new Float64Array(w * h);
  for (let i = 0; i < Y.length; i++)
    Y[i] =
      0.2126 * LIN[img.data[i * 3]] + 0.7152 * LIN[img.data[i * 3 + 1]] + 0.0722 * LIN[img.data[i * 3 + 2]];
  const isWall = (v) => v > 0 && v < 255 && regions[v - 1]?.kind === 'wall';
  const excluded = dilate(
    Uint8Array.from(labels, (v) => (isWall(v) ? 0 : 1)),
    w,
    h,
    Math.round(6 * s),
  );
  const near0 = Math.round(3 * s),
    near1 = Math.round(15 * s),
    minRun = Math.round(60 * s),
    touch = Math.max(1, Math.round(3 * s));
  // Per wall and side: sums of Y in the corner band and the middle.
  const acc = {};
  const add = (key, band, y) => {
    const a = (acc[key] ??= { corner: [0, 0], middle: [0, 0] });
    a[band][0] += y;
    a[band][1]++;
  };
  for (let y = 0; y < h; y++) {
    let x = 0;
    while (x < w) {
      const v = labels[y * w + x];
      if (!isWall(v)) {
        x++;
        continue;
      }
      let x1 = x;
      while (x1 + 1 < w && labels[y * w + x1 + 1] === v) x1++;
      const len = x1 - x + 1;
      if (len >= minRun) {
        const other = (from, step) => {
          for (let k = 1; k <= touch; k++) {
            const xx = from + step * k;
            if (xx < 0 || xx >= w) return 0;
            const u = labels[y * w + xx];
            if (u !== v && isWall(u)) return u;
            if (u !== v && u !== 0) return 0;
          }
          return 0;
        };
        const sides = [
          ['left', other(x, -1), (d) => x + d],
          ['right', other(x1, 1), (d) => x1 - d],
        ];
        const m0 = x + Math.floor(len * 0.35),
          m1 = x + Math.ceil(len * 0.65);
        for (const [side, nb, at] of sides) {
          if (!nb) continue;
          const key = `${v}-${nb}-${side}`;
          for (let d = near0; d <= near1; d++) {
            const i = y * w + at(d);
            if (!excluded[i]) add(key, 'corner', Y[i]);
          }
          for (let xx = m0; xx < m1; xx++) {
            const i = y * w + xx;
            if (!excluded[i]) add(key, 'middle', Y[i]);
          }
        }
      }
      x = x1 + 1;
    }
  }
  const sides = [];
  for (const [key, a] of Object.entries(acc)) {
    if (a.corner[1] < 200 * s * s || a.middle[1] < 200 * s * s) continue;
    const yc = a.corner[0] / a.corner[1],
      ym = a.middle[0] / a.middle[1];
    sides.push({
      key,
      middleL: +lstarOf(ym).toFixed(1),
      dL: +(lstarOf(ym) - lstarOf(yc)).toFixed(2),
      ratio: +(yc / ym).toFixed(3),
      n: a.corner[1],
    });
  }
  // 11-23's number: |ΔL*| across the corner line, bands 3–12 px either side.
  const edges = [];
  const wallIds = regions.map((r, i) => (r.kind === 'wall' ? i + 1 : 0)).filter(Boolean);
  const fixtureNear = dilate(
    Uint8Array.from(labels, (v) => (v === 255 ? 1 : 0)),
    w,
    h,
    Math.round(6 * s),
  );
  for (const a of wallIds)
    for (const b of wallIds) {
      if (a >= b) continue;
      const band = (p, q) => {
        const mq = Uint8Array.from(labels, (v) => (v === q ? 1 : 0));
        const far = dilate(mq, w, h, Math.round(12 * s)),
          close = dilate(mq, w, h, Math.round(2 * s));
        let sum = 0,
          n = 0;
        for (let i = 0; i < Y.length; i++)
          if (labels[i] === p && far[i] && !close[i] && !fixtureNear[i]) {
            sum += lstarOf(Y[i]);
            n++;
          }
        return n >= 200 * s * s ? sum / n : undefined;
      };
      const pa = band(a, b),
        pb = band(b, a);
      if (pa !== undefined && pb !== undefined) edges.push(+Math.abs(pa - pb).toFixed(1));
    }
  const avg = (xs) => (xs.length ? +(xs.reduce((t, v) => t + v, 0) / xs.length).toFixed(2) : null);
  return {
    dL: avg(sides.map((x) => x.dL)),
    ratio: avg(sides.map((x) => x.ratio)),
    middleL: avg(sides.map((x) => x.middleL)),
    edge: avg(edges),
    sides,
  };
}

const rows = [];
for (const tree of trees) {
  const label = relative(join(ROOT, 'test-results'), tree).replaceAll('\\', '/');
  for (const scene of readdirSync(join(tree, 'scenes'))) {
    const dir = join(tree, 'scenes', scene);
    if (!existsSync(join(dir, 'capture.png'))) continue;
    const add = async (kind, file, id) => {
      if (!existsSync(file)) return;
      const r = await corners(file, dir);
      rows.push({ tree: label, scene, id, kind, ...r });
      console.log(
        `${label.padEnd(34)} ${id.padEnd(22)} ${kind.padEnd(16)} dL ${String(r.dL).padStart(6)} ratio ${String(r.ratio).padStart(6)} L ${String(r.middleL).padStart(5)} edge ${String(r.edge).padStart(5)}`,
      );
    };
    await add('design', join(dir, 'capture.png'), scene);
    const originals = existsSync(join(tree, 'original'))
      ? readdirSync(join(tree, 'original')).filter((f) => f.replace(/-\d+\.png$/, '') === scene)
      : [];
    for (const f of originals) {
      const id = f.replace(/\.png$/, '');
      await add('raw', join(tree, 'original', f), id);
      for (const suffix of suffixes) {
        const folder = suffix === '' || suffix === 'refined' ? 'refined' : `refined-${suffix}`;
        await add(folder, join(tree, folder, f), id);
      }
    }
  }
}
writeFileSync(join(OUT, `${name}.json`), JSON.stringify(rows, null, 1));
