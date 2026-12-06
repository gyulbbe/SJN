/**
 * Step 138 5단계 (docs/hole-trace-20261206.md 3-3·3-4절), no AI call: the back view's two free rules.
 *   K2: an overflow dot in the product photo (3-4절, written before the results): the product's cut-out,
 *     long side 1,024, inside the upper 60 % of the object's box, a blob with luma ≤ its radius-20 box
 *     mean − 30, of 0.002–0.2 % of the picture, 85 % of its 3-px ring brighter than its mean + 30.
 *   K3: where the hole sits in the back answer: the real overflow is on the front inner wall, in the
 *     middle (centre x within ±15 % of the object's width from its centre) and high (centre y in the
 *     object's top 30 %). Only holes outside that place are filled.
 * Every back answer H1 flags (saved and new) is filled with the app's fill and with X (quick.ts), and
 * each rule's decision is written. Output: test-results/hole-trace/back.json, pictures in
 * test-results/hole-trace/quick/{now,X}/<answer>.png (from quick.ts).
 *   npx tsx tests/hole-trace/back.ts
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { findBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';
import { allAnswers, RUNS } from './answers';
import { luma } from './measure';

const manifest = JSON.parse(readFileSync(join(PREP, 'manifest.json'), 'utf8')) as Manifest;

/** The object's box: luma differs from the corners' mean by more than 12. */
function objectBox(L: Float32Array, w: number, h: number) {
  const n = w * h;
  const bg = (L[0] + L[w - 1] + L[(h - 1) * w] + L[n - 1]) / 4;
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      if (Math.abs(L[y * w + x] - bg) > 12) {
        x0 = Math.min(x0, x);
        x1 = Math.max(x1, x);
        y0 = Math.min(y0, y);
        y1 = Math.max(y1, y);
      }
  return { x0, y0, x1, y1 };
}

/** K2 on the product's cut-out (RGBA, clear background → white). */
export async function photoDots(cutout: string) {
  const { data, info } = await sharp(cutout)
    .resize({ width: 1024, height: 1024, fit: 'inside' })
    .flatten({ background: '#ffffff' })
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width,
    h = info.height,
    n = w * h;
  const L = luma(data, n);
  const box = objectBox(L, w, h);
  const yMax = box.y0 + 0.6 * (box.y1 - box.y0);
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++)
    for (let x = 0, row = 0; x < w; x++) {
      row += L[y * w + x];
      I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row;
    }
  const R = 20;
  const dark = new Uint8Array(n);
  for (let y = box.y0; y <= yMax; y++)
    for (let x = box.x0; x <= box.x1; x++) {
      const a = Math.max(0, x - R),
        b = Math.min(w, x + R + 1),
        c = Math.max(0, y - R),
        d = Math.min(h, y + R + 1);
      const s = I[d * (w + 1) + b] - I[c * (w + 1) + b] - I[d * (w + 1) + a] + I[c * (w + 1) + a];
      if (L[y * w + x] <= s / ((b - a) * (d - c)) - 30) dark[y * w + x] = 1;
    }
  const seen = new Int32Array(n).fill(-1);
  const dots: { area: number; box: number[]; ring: number }[] = [];
  let id = 0;
  for (let s = 0; s < n; s++) {
    if (!dark[s] || seen[s] >= 0) continue;
    const blob = id++;
    const px: number[] = [];
    const stack = [s];
    seen[s] = blob;
    while (stack.length) {
      const p = stack.pop()!;
      px.push(p);
      const x = p % w;
      for (const q of [x > 0 ? p - 1 : -1, x < w - 1 ? p + 1 : -1, p - w, p + w])
        if (q >= 0 && q < n && dark[q] && seen[q] < 0) {
          seen[q] = blob;
          stack.push(q);
        }
    }
    if (px.length < 0.00002 * n || px.length > 0.002 * n) continue;
    let x0 = w,
      y0 = h,
      x1 = 0,
      y1 = 0,
      sum = 0;
    for (const p of px) {
      x0 = Math.min(x0, p % w);
      x1 = Math.max(x1, p % w);
      y0 = Math.min(y0, (p / w) | 0);
      y1 = Math.max(y1, (p / w) | 0);
      sum += L[p];
    }
    const mean = sum / px.length;
    let ringN = 0,
      ringB = 0;
    for (let y = Math.max(0, y0 - 3); y <= Math.min(h - 1, y1 + 3); y++)
      for (let x = Math.max(0, x0 - 3); x <= Math.min(w - 1, x1 + 3); x++) {
        const p = y * w + x;
        if (seen[p] === blob) continue;
        let near = false;
        for (let dy = -3; dy <= 3 && !near; dy++)
          for (let dx = -3; dx <= 3 && !near; dx++) {
            const nx = x + dx,
              ny = y + dy;
            if (nx >= 0 && ny >= 0 && nx < w && ny < h && seen[ny * w + nx] === blob) near = true;
          }
        if (!near) continue;
        ringN++;
        if (L[p] > mean + 30) ringB++;
      }
    const ring = ringN ? ringB / ringN : 0;
    if (ring >= 0.85) dots.push({ area: px.length, box: [x0, y0, x1, y1], ring: +ring.toFixed(2) });
  }
  return dots;
}

/** K3: is the hole where a real overflow would be (front inner wall, middle, high)? */
function overflowPlace(hole: { box: number[] }, ob: ReturnType<typeof objectBox>) {
  const cx = (hole.box[0] + hole.box[2]) / 2,
    cy = (hole.box[1] + hole.box[3]) / 2;
  const mid = (ob.x0 + ob.x1) / 2,
    width = ob.x1 - ob.x0,
    height = ob.y1 - ob.y0;
  return {
    dx: +((cx - mid) / width).toFixed(3),
    dy: +((cy - ob.y0) / height).toFixed(3),
    real: Math.abs(cx - mid) <= 0.15 * width && cy - ob.y0 <= 0.3 * height,
  };
}

if (process.argv[1]?.endsWith('back.ts')) {
  // K2 on every place's product (other) cut-out.
  const k2: Record<string, unknown> = {};
  for (const cls of Object.keys(manifest).sort((a, b) => Number(a.slice(1)) - Number(b.slice(1)))) {
    const p = manifest[cls].other;
    if (!p?.cutout || !existsSync(p.cutout)) continue;
    const dots = await photoDots(p.cutout);
    k2[cls] = { cd: p.cd, overflow: dots.length > 0, dots };
    console.log(`K2 ${cls} ${p.cd}: ${dots.length ? `넘침 있음 ${JSON.stringify(dots)}` : '없음'}`);
  }
  const backs: { name: string; file: string; cls: string }[] = allAnswers()
    .filter((a) => /\/back-\d+$/.test(a))
    .map((a) => ({ name: a, file: join(RUNS, `${a}.png`), cls: a.split('/')[0] }));
  const APP = 'test-results/hole-trace/app';
  for (const place of readdirSync(APP).filter(
    (p) => p.endsWith('-back') && existsSync(join(APP, p, 'done.json')),
  )) {
    const done = JSON.parse(readFileSync(join(APP, place, 'done.json'), 'utf8'));
    for (const r of done.requests as { n: number; raw?: string }[])
      if (r.raw) backs.push({ name: `${place}/n${r.n}`, file: r.raw, cls: place.split('-')[0] });
  }
  const rows = [];
  for (const b of backs) {
    const { data, info } = await sharp(b.file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const holes = findBasinHoles(data, info.width, info.height);
    if (!holes.length) {
      rows.push({ answer: b.name, holes: 0 });
      continue;
    }
    const ob = objectBox(luma(data, info.width * info.height), info.width, info.height);
    const places = holes.map((h) => ({ box: h.box, ...overflowPlace(h, ob) }));
    const photo = k2[b.cls] as { overflow: boolean } | undefined;
    rows.push({
      answer: b.name,
      holes: holes.length,
      places,
      K2fill: photo ? !photo.overflow : null,
      K3fill: places.some((p) => !p.real),
    });
  }
  for (const r of rows) console.log(JSON.stringify(r));
  writeFileSync('test-results/hole-trace/back.json', JSON.stringify({ k2, rows }, null, 1));
}
