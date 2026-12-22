/**
 * Step 146 (docs/hose-3d-20261208.md 6절), no AI call: blind sheets, today's app against a candidate.
 * Per answer one row: 3D input | left · right at 1:1 (a 400 × 336 window around the shower: grout, the
 * mixer and rail, the product beside it) | left · right ×4 (the shower's box). Which side is the candidate
 * is drawn per row (seeded) and kept only in key.json; `-swap` sheets put every row the other way.
 *   npx tsx tests/hose-3d/blind.ts --out <n>/<name> --now <tree>:<dir> --cand <tree>:<dir> [--files a.png,…]
 *     tree: a results tree under test-results (its scenes/ and refined-*-faces for the shift)
 *     For P2 (another input) both trees have their own capture: --now-input / --cand-input not needed, the
 *     3D input column is the now tree's.
 * Output: docs/plans/pictures/hose-3d/<n>/<name>-1.png …, <name>-swap-1.png …, <name>-key.json
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { thinPart } from '../../src/lib/ai-export/hose-finish';

const arg = (name: string, fallback = '') => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const [outDir, name] = arg('out').split('/');
const pair = (s: string) => {
  const [tree, dir] = s.split(':');
  return { tree: join('test-results', tree), dir };
};
const extra = arg('extra')
  .split(',')
  .filter(Boolean)
  .map((s) => {
    const [now, cand, file] = s.split('|');
    return { now: pair(now), cand: pair(cand), file };
  });
// --side (step 147): the ×4 hose crop centred where the two differ, plus a ×4 crop (64 × 64) of the
// render shower's thick part (mixer box, head: thinPart's complement) as the side-effect place.
const SIDE = process.argv.includes('--side');
// --over (step 177): the last ×4 crop is instead where the most px changed in another fixture's box (named
// "겹친 설비 ×4"), and the hose crop stays on the shower's box.
const OVER = process.argv.includes('--over');
const NOW = pair(arg('now')),
  CAND = pair(arg('cand'));
const files = arg('files')
  ? arg('files').split(',')
  : readdirSync(join(NOW.tree, NOW.dir))
      .filter((f) => f.endsWith('.png'))
      .sort();
const rows = [...files.map((file) => ({ now: NOW, cand: CAND, file })), ...extra];
const OUT = join('docs/plans/pictures/hose-3d', outDir);
mkdirSync(OUT, { recursive: true });
const LABEL = 22,
  GAP = 6,
  WIN = [400, 336] as const,
  ZOOM = 4;
const text = (s: string, w: number) =>
  Buffer.from(
    `<svg width="${w}" height="${LABEL}"><rect width="100%" height="100%" fill="#fff"/><text x="4" y="16" font-size="15" font-family="Malgun Gothic, Arial">${s}</text></svg>`,
  );
// A seeded coin per row (mulberry32), so the key does not follow the order.
let seed = [...name].reduce((a, c) => a * 31 + c.charCodeAt(0), 146) >>> 0;
const coin = () => {
  seed = (seed + 0x6d2b79f5) >>> 0;
  let t = seed;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296 < 0.5;
};
type Row = { label: string; tiles: { img: Buffer; w: number; h: number; label: string }[] };
const key: Record<string, string> = {};
const built: { normal: Row; swapped: Row }[] = [];
let index = 0;
for (const r of rows) {
  index++;
  const scene = r.file.replace(/-\d+\.png$/, '');
  const dir = join(r.now.tree, 'scenes', scene);
  const box = (
    JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')) as {
      scene: { fixtures: { kind: string; box: number[] }[] };
    }
  ).scene.fixtures.find((f) => f.kind === 'shower')!.box;
  const besides = (
    JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')) as {
      scene: { fixtures: { kind: string; box: number[] }[] };
    }
  ).scene.fixtures.filter((f) => f.kind !== 'shower');
  const nowFile = join(r.now.tree, r.now.dir, r.file),
    candFile = join(r.cand.tree, r.cand.dir, r.file);
  const meta = await sharp(nowFile).metadata();
  const W = meta.width!,
    H = meta.height!;
  const facesFile = join(r.now.tree, `${r.now.dir}-faces`, r.file.replace(/\.png$/, '.json'));
  const frame = existsSync(facesFile)
    ? (JSON.parse(readFileSync(facesFile, 'utf8')) as { frame: { dx: number; dy: number } }).frame
    : { dx: 0, dy: 0 };
  const bx0 = Math.max(0, Math.floor(box[0] * W + frame.dx) - 8),
    by0 = Math.max(0, Math.floor(box[1] * H + frame.dy) - 8),
    bx1 = Math.min(W - 1, Math.ceil(box[2] * W + frame.dx) + 8),
    by1 = Math.min(H - 1, Math.ceil(box[3] * H + frame.dy) + 8);
  const cx = (bx0 + bx1) / 2,
    cy = (by0 + by1) / 2;
  const wx = Math.round(Math.min(W - WIN[0], Math.max(0, cx - WIN[0] / 2))),
    wy = Math.round(Math.min(H - WIN[1], Math.max(0, cy - WIN[1] / 2)));
  const win = (f: string | Buffer) =>
    sharp(f).extract({ left: wx, top: wy, width: WIN[0], height: WIN[1] }).png().toBuffer();
  const zw = bx1 - bx0 + 1,
    zh = Math.min(by1 - by0 + 1, 220);
  // The hose crop's top: the box's, or (--side) centred on the rows where the two pictures differ.
  let zy = by0;
  let side: { x: number; y: number } | undefined;
  if (SIDE) {
    const [a, b] = await Promise.all(
      [nowFile, candFile].map((f) => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true })),
    );
    const rowsDiff: number[] = [];
    const over: [number, number][] = [];
    for (let y = by0; y <= by1; y++)
      for (let x = bx0; x <= bx1; x++) {
        const i = (y * W + x) * 4;
        if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2]) {
          rowsDiff.push(y);
          if (
            besides.some(
              (o) =>
                x >= o.box[0] * W + frame.dx - 1 &&
                x <= o.box[2] * W + frame.dx + 1 &&
                y >= o.box[1] * H + frame.dy - 1 &&
                y <= o.box[3] * H + frame.dy + 1,
            )
          )
            over.push([x, y]);
        }
      }
    if (rowsDiff.length) {
      rowsDiff.sort((p, q) => p - q);
      const mid = rowsDiff[rowsDiff.length >> 1];
      zy = Math.max(by0, Math.min(by1 + 1 - zh, Math.round(mid - zh / 2)));
    }
    // The render's shower on the answer's grid (capture vs behind, nearest), its thick part's centre.
    const { layout: lay } = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as {
      layout: { scale: number; x: number; y: number };
    };
    const [cp, bh] = await Promise.all(
      ['capture.png', 'behind.png'].map((n) =>
        sharp(join(dir, n)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
      ),
    );
    const bw = bx1 - bx0 + 1,
      bhh = by1 - by0 + 1;
    const set = new Uint8Array(bw * bhh);
    for (let y = by0; y <= by1; y++)
      for (let x = bx0; x <= bx1; x++) {
        const cx2 = Math.floor(((x - frame.dx + 0.5) / 2 - lay.x) / lay.scale),
          cy2 = Math.floor(((y - frame.dy + 0.5) / 2 - lay.y) / lay.scale);
        if (cx2 < 0 || cy2 < 0 || cx2 >= cp.info.width || cy2 >= cp.info.height) continue;
        const c = (cy2 * cp.info.width + cx2) * 4;
        if ([0, 1, 2].some((k) => Math.abs(cp.data[c + k] - bh.data[c + k]) > 6))
          set[(y - by0) * bw + x - bx0] = 1;
      }
    const thin = thinPart(set, bw, bhh);
    let sx = 0,
      sy = 0,
      n = 0;
    for (let k = 0; k < set.length; k++)
      if (set[k] && !thin[k]) {
        sx += k % bw;
        sy += (k / bw) | 0;
        n++;
      }
    if (n) side = { x: bx0 + sx / n, y: by0 + sy / n };
    if (OVER && over.length) {
      // The 64 × 64 window (centred on a changed px) that holds the most changed px.
      let best = -1;
      for (const [px, py] of over) {
        const held = over.filter(([x, y]) => Math.abs(x - px) < 30 && Math.abs(y - py) < 30).length;
        if (held > best) {
          best = held;
          side = { x: px, y: py };
        }
      }
    }
  }
  const SW = 64;
  const sideCrop = (f: string | Buffer) => {
    const l = Math.round(Math.min(W - SW, Math.max(0, (side?.x ?? cx) - SW / 2))),
      t = Math.round(Math.min(H - SW, Math.max(0, (side?.y ?? cy) - SW / 2)));
    return sharp(f)
      .extract({ left: l, top: t, width: SW, height: SW })
      .resize({ width: SW * ZOOM, kernel: 'nearest' })
      .png()
      .toBuffer();
  };
  const zoom = (f: string | Buffer) =>
    sharp(f)
      .extract({ left: bx0, top: zy, width: zw, height: zh })
      .resize({ width: zw * ZOOM, kernel: 'nearest' })
      .png()
      .toBuffer();
  // The 3D input on the answer's grid (layout, ×2, no shift), as tests/hose-3d/look.ts.
  const { layout } = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as {
    layout: { scale: number; x: number; y: number };
  };
  const cap = await sharp(join(dir, 'capture.png')).metadata();
  const placed = await sharp({
    create: { width: W / 2, height: H / 2, channels: 3, background: '#ffffff' },
  })
    .composite([
      {
        input: await sharp(join(dir, 'capture.png'))
          .resize(Math.round(cap.width! * layout.scale), Math.round(cap.height! * layout.scale))
          .png()
          .toBuffer(),
        left: Math.round(layout.x),
        top: Math.round(layout.y),
      },
    ])
    .png()
    .toBuffer();
  const input = await sharp(placed).resize(W, H, { kernel: 'nearest' }).png().toBuffer();
  const [nw, cw, nz, cz, iw] = await Promise.all([
    win(nowFile),
    win(candFile),
    zoom(nowFile),
    zoom(candFile),
    win(input),
  ]);
  const [ns, cs] = SIDE ? await Promise.all([sideCrop(nowFile), sideCrop(candFile)]) : [nz, cz];
  const candLeft = coin();
  const id = `${index}`;
  key[id] = `${r.file} (${r.now.tree.split('test-results')[1]}) 후보=${candLeft ? '왼쪽' : '오른쪽'}`;
  const tile = (img: Buffer, w: number, h: number, label: string) => ({ img, w, h, label });
  const make = (left: Buffer[], right: Buffer[]): Row => ({
    label: `${id}. ${scene}`,
    tiles: [
      tile(iw, WIN[0], WIN[1], '3D 입력'),
      tile(left[0], WIN[0], WIN[1], '왼쪽 1:1'),
      tile(right[0], WIN[0], WIN[1], '오른쪽 1:1'),
      tile(left[1], zw * ZOOM, zh * ZOOM, '왼쪽 ×4'),
      tile(right[1], zw * ZOOM, zh * ZOOM, '오른쪽 ×4'),
      ...(SIDE
        ? [
            tile(left[2], SW * ZOOM, SW * ZOOM, `왼쪽 ${OVER ? '겹친 설비' : '수전·헤드'} ×4`),
            tile(right[2], SW * ZOOM, SW * ZOOM, `오른쪽 ${OVER ? '겹친 설비' : '수전·헤드'} ×4`),
          ]
        : []),
    ],
  });
  const now = [nw, nz, ns],
    cand = [cw, cz, cs];
  built.push({
    normal: candLeft ? make(cand, now) : make(now, cand),
    swapped: candLeft ? make(now, cand) : make(cand, now),
  });
}
const PER = 3;
const sheet = async (list: Row[], file: string) => {
  const width = Math.max(...list.map((r) => r.tiles.reduce((a, t) => a + t.w + GAP, 0)));
  const heights = list.map((r) => LABEL * 2 + Math.max(...r.tiles.map((t) => t.h)) + GAP * 2);
  const parts: OverlayOptions[] = [];
  let y = 0;
  list.forEach((r, k) => {
    parts.push({ input: text(r.label, 600), left: 0, top: y });
    let x = 0;
    for (const t of r.tiles) {
      parts.push({ input: text(t.label, t.w), left: x, top: y + LABEL });
      parts.push({ input: t.img, left: x, top: y + LABEL * 2 });
      x += t.w + GAP;
    }
    y += heights[k];
  });
  await sharp({ create: { width, height: y, channels: 3, background: '#d8d8d8' } })
    .composite(parts)
    .png()
    .toFile(file);
};
for (let p = 0; p * PER < built.length; p++) {
  const slice = built.slice(p * PER, (p + 1) * PER);
  await sheet(
    slice.map((b) => b.normal),
    join(OUT, `${name}-${p + 1}.png`),
  );
  await sheet(
    slice.map((b) => b.swapped),
    join(OUT, `${name}-swap-${p + 1}.png`),
  );
}
writeFileSync(join(OUT, `${name}-key.json`), JSON.stringify(key, null, 1));
console.log(name, built.length, 'rows,', Math.ceil(built.length / PER), 'sheets');
