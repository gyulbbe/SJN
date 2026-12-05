// Step 122 (docs/recheck-20261205.md), no AI call: the numbers of each small item on the saved answers,
// with today's refine (`refined-<suffix>`, default r122). Design = scenes/<scene>/capture.png, its mask
// (255 = fixture) and grounding.json boxes; ΔE is CIE76.
//   node tests/recheck/measure.mjs [suffix]
// Output: test-results/recheck/measure.json and a summary on stdout.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';

const SUFFIX = process.argv[2] ?? 'r122';
const TR = join(ROOT, 'test-results');
const lin = (v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const f = (t) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
const lab = (r, g, b) => {
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047,
    Y = 0.2126 * R + 0.7152 * G + 0.0722 * B,
    Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
};
const dE = (a, b, i) => {
  const p = lab(a[i], a[i + 1], a[i + 2]),
    q = lab(b[i], b[i + 1], b[i + 2]);
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]);
};
async function rgb(file, size) {
  const img = size ? sharp(file).resize(size.width, size.height, { fit: 'fill' }) : sharp(file);
  const { data, info } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}
async function fixtureMask(dir, size) {
  return sharp(join(dir, 'mask.png'))
    .extractChannel(0)
    .resize(size.width, size.height, { kernel: 'nearest' })
    .raw()
    .toBuffer();
}
const sceneOf = (file) => file.replace(/-\d+\.png$/, '');
const fixturesOf = (dir) => JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')).scene.fixtures;
/** Pixels of a box (clipped) for which test(i) holds. */
function count(size, box, test) {
  let n = 0,
    all = 0;
  const x0 = Math.max(0, Math.round(box.left)),
    y0 = Math.max(0, Math.round(box.top)),
    x1 = Math.min(size.width, Math.round(box.left + box.width)),
    y1 = Math.min(size.height, Math.round(box.top + box.height));
  for (let y = y0; y < y1; y++)
    for (let x = x0; x < x1; x++) {
      all++;
      if (test((y * size.width + x) * 3, y * size.width + x)) n++;
    }
  return { n, all };
}
/** The wall pixels' mean L*, C*, hue (as tests/olive-name/stats.mjs wallColour, which runs on import). */
async function wallColour(image, dir) {
  const regions = JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8')).regions;
  const pic = await sharp(image).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const mask = await fixtureMask(dir, pic.info);
  const s = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < mask.length; i++) {
    const k = mask[i];
    if (!k || k === 255 || regions[k - 1]?.kind !== 'wall') continue;
    const L = lab(pic.data[i * 3], pic.data[i * 3 + 1], pic.data[i * 3 + 2]);
    for (let c = 0; c < 3; c++) s[c] += L[c];
    n++;
  }
  const [L, A, B] = s.map((v) => v / n);
  return {
    L: +L.toFixed(1),
    C: +Math.hypot(A, B).toFixed(1),
    h: Math.round(((Math.atan2(B, A) * 180) / Math.PI + 360) % 360),
  };
}
const out = {};

// ---------- 1-a: the flat grey piece by the bath's left foot (90°) ----------
out['1-a'] = [];
for (const [tree, file] of [
  ['big-fixture-20261124/app', 'bath-olive-90-424242.png'],
  ['big-fixture-20261124/app', 'bath-olive-90-777001.png'],
  ['olive-alt-20261125/cur', 'bath-olive-90-424242.png'],
  ['olive-alt-20261125/cur', 'bath-olive-90-777001.png'],
  ['olive-alt-20261125/a1', 'bath-olive-90-424242.png'],
  ['olive-alt-20261125/a1', 'bath-olive-90-777001.png'],
  ['olive-name-20261124/n2', 'bath-olive-90-424242.png'],
  ['olive-name-20261124/n2', 'bath-olive-90-777001.png'],
  ['olive-dark-cf-20261125/cur', 'bath-olive-90-424242.png'],
  ['olive-dark-cf-20261125/a1', 'bath-olive-90-424242.png'],
]) {
  const root = join(TR, tree);
  const dir = join(root, 'scenes', sceneOf(file));
  const final = await rgb(join(root, `refined-${SUFFIX}`, file));
  const size = { width: final.width, height: final.height };
  const ai = await rgb(join(root, 'original', file), size);
  const design = await rgb(join(dir, 'capture.png'), size);
  const mask = await fixtureMask(dir, size);
  const bath = fixturesOf(dir).find((x) => x.kind === 'bath');
  const [bx0, , bx1, by1] = bath.box;
  const box = (cx) => ({ left: cx * size.width - 80, top: by1 * size.height - 70, width: 160, height: 100 });
  const piece = (img) => (corner) =>
    count(size, box(corner), (i, p) => mask[p] !== 255 && dE(img.data, design.data, i) > 12).n;
  out['1-a'].push({
    tree,
    file,
    leftFoot: { ai: piece(ai)(bx0), final: piece(final)(bx0) },
    rightControl: { ai: piece(ai)(bx1), final: piece(final)(bx1) },
  });
}

// ---------- 2-a: metal and haze round the thin side-wall basin (LL-802, 0°) ----------
const metal = (a, i) => {
  const max = Math.max(a[i], a[i + 1], a[i + 2]),
    min = Math.min(a[i], a[i + 1], a[i + 2]);
  return max - min < 18 && max >= 60 && max <= 170;
};
const diff = (a, b, i) =>
  Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
out['2-a'] = [];
for (const scene of ['l-white-0', 'l-beige-0'])
  for (const seed of [424242, 777001]) {
    const root = join(TR, 'basin-photo', 'app');
    const file = `${scene}-${seed}.png`;
    const final = await rgb(join(root, `refined-${SUFFIX}`, file));
    const size = { width: final.width, height: final.height };
    const old = existsSync(join(root, 'refined-65', file))
      ? await rgb(join(root, 'refined-65', file), size)
      : undefined;
    const raw = await rgb(join(root, 'raw', file), size);
    const design = await rgb(join(root, 'scenes', scene, 'input.png'), size);
    const behind = await rgb(join(root, 'scenes', scene, 'behind.png'), size);
    const BOX = { left: 140, top: 270, width: 280, height: 300 };
    const outside = (i) => diff(design.data, behind.data, i) <= 12;
    const m = (img) => count(size, BOX, (i) => outside(i) && metal(img.data, i)).n;
    const kept = (img) => count(size, BOX, (i) => outside(i) && diff(img.data, design.data, i) > 30).n;
    out['2-a'].push({
      file,
      metal: { design: m(design), ai: m(raw), old65: old ? m(old) : null, final: m(final) },
      changedOutside: { ai: kept(raw), old65: old ? kept(old) : null, final: kept(final) },
    });
  }

// ---------- 2-c: basins C2 puts back as the render's, and how different that looks ----------
const verdicts = JSON.parse(readFileSync(join(TR, 'cutout-haze-2', SUFFIX, 'verdicts-all.json'), 'utf8'));
const basinLog = readFileSync(join(ROOT, 'tmp', `${SUFFIX}-basin.log`), 'utf8');
for (const line of basinLog.split('\n')) {
  const m = line.match(/^app (\S+) (\{.*\})$/);
  if (m) verdicts[`basin-photo/app/${m[1]}`] = { set: 'basin-photo', ...JSON.parse(m[2]) };
}
const basinsSeen = Object.values(verdicts).reduce(
  (s, v) => s + (v.verdicts ?? []).filter((x) => x.kind === 'basin').length,
  0,
);
out['2-c'] = { answers: Object.keys(verdicts).length, basins: basinsSeen, reshaped: [] };
for (const [id, v] of Object.entries(verdicts))
  if (v.reshaped?.length) {
    const [tree, rev] =
      id.split('/').length > 3
        ? [id.split('/').slice(0, 2).join('/'), id.split('/')[2]]
        : [id.split('/')[0], id.split('/')[1]];
    const name = id.split('/').at(-1);
    const root = join(TR, tree, rev);
    const a = join(root, `refined-${SUFFIX}`, `${name}.png`),
      b = join(root, `refined-${SUFFIX}n`, `${name}.png`);
    let look = null;
    if (existsSync(b)) {
      const A = await rgb(a);
      const B = await rgb(b);
      const size = { width: A.width, height: A.height };
      const dir = join(root, 'scenes', name.replace(/-\d+$/, ''));
      const fx = fixturesOf(dir);
      look = v.reshaped.map((k) => {
        const [x0, y0, x1, y1] = fx[k].box;
        const box = {
          left: x0 * size.width,
          top: y0 * size.height,
          width: (x1 - x0) * size.width,
          height: (y1 - y0) * size.height,
        };
        let s = 0,
          big = 0;
        const { all } = count(size, box, (i) => {
          const d = dE(A.data, B.data, i);
          s += d;
          if (d > 10) big++;
          return false;
        });
        return { fixture: k, meanDE: +(s / all).toFixed(2), over10: +((100 * big) / all).toFixed(1) };
      });
    }
    out['2-c'].reshaped.push({ id, reshaped: v.reshaped, look });
  }

// ---------- 4-a: the olive wall in the AI original and the final ----------
out['4-a'] = [];
for (const tree of ['olive-alt-20261125/cur', 'olive-dark-cf-20261125/cur']) {
  const root = join(TR, tree);
  for (const scene of ['olive-0', 'olive-90', 'bath-olive-0', 'bath-olive-90'])
    for (const seed of [424242, 777001]) {
      const file = `${scene}-${seed}.png`;
      if (!existsSync(join(root, 'raw', file))) continue;
      const dir = join(root, 'scenes', scene);
      out['4-a'].push({
        tree,
        file,
        design: await wallColour(join(dir, 'capture.png'), dir),
        ai: await wallColour(join(root, 'raw', file), dir),
        final: await wallColour(join(root, `refined-${SUFFIX}`, file), dir),
      });
    }
}

// 8-a has no number: the render's thin shower outline mostly holds wall pixels in the final (step 122).

mkdirSync(join(TR, 'recheck'), { recursive: true });
writeFileSync(join(TR, 'recheck', 'measure.json'), JSON.stringify(out, null, 1));
console.log(JSON.stringify(out, null, 1));
