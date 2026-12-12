/**
 * Step 155 (docs/hose-3d-20261208.md 15절), no AI call: the shower hose's leftover flaws, measured on a
 * finished picture against the refine without hoses ('off') and the model's picture.
 *   H1 두 줄   a render-joined pixel (changed from 'off', not the model's pixel) with the model's hose still
 *              shown 2–R px beside it (Chebyshev; the offset at least 45° off the join's way), running the same
 *              way (local directions within 30°)
 *   H2 엇갈림  a joined group whose box (+2 px) holds the model's drawn hose still shown (L* more than 10 off
 *              its wall around in the finished picture; off design lines and the group) of at least k × its
 *              pixels (hose-finish.ts F2; `bothSides` also counts those with it on both sides of the long axis)
 *   H3 두 겹   on a photo shower: pixels 1–3 px outside the render's shower, off design lines, where the
 *              finished picture is more than L* 10 off its wall around (the render shows wall there)
 * For H1 it also writes the distance to the nearest same-way model hose (2–24 px, or none) per joined pixel.
 * The model's hose shown: drawn (L* more than 10 off its wall around in the model's picture), off the design's
 * lines by 1 px, off the render's fixtures, still more than L* 10 off its wall around in the finished picture
 * (the refine moves its colour on dark walls, so not the model's own L*).
 *   npx tsx tests/hose-3d/rest-155.ts [--cand refined-s154default] [--tag app] [--R 16] [--k 1]
 *     [--pictures id,...] [--trees 150,153,new,156,158] [--joins <dir: the joins from this picture (step 158)>]
 * Output: test-results/hose-3d-20261208/rest-155-<tag>.json, docs/plans/pictures/hose-3d/causes-155/*.png
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { projectCapture, rgbToLab, type Pixels } from '../../src/lib/ai-export/color';
import { fluxInputLayout } from '../../src/lib/ai-export/contract';
import { isPhotoShower } from '../../src/lib/ai-export/hose-finish';
import type { FluxFixture } from '../../src/lib/ai-export/scene-contract';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const CAND = arg('cand', 'refined-s154default');
const TAG = arg('tag', 'app');
const R = +arg('R', '16');
const K = +arg('k', '1');
const PICTURES = arg('pictures', '').split(',').filter(Boolean);
// step 158 (18.2): take the joins from this picture dir (the app); a candidate that turns pixels to wall
// changes them from 'off' too, and they are not joins.
const JOINS = arg('joins', '');
type Tree = { name: string; root: string; off: string; summary: string };
const ALL: Tree[] = [
  {
    name: '150',
    root: 'test-results/hose-3d-20261209/app',
    off: 'refined-app',
    summary: 'refine-app-s154default.json',
  },
  {
    name: '153',
    root: 'test-results/hose-3d-20261210/app',
    off: 'refined-s152off',
    summary: 'refine-app-s154default.json',
  },
  {
    name: 'new',
    root: 'test-results/hose-3d-20261211/app',
    off: 'refined-s155off',
    summary: 'refine-app-s155default.json',
  },
  {
    name: '156',
    root: 'test-results/hose-3d-20261212/app',
    off: 'refined-s156off',
    summary: 'refine-app-s156default.json',
  },
  {
    name: '158',
    root: 'test-results/hose-3d-20261213/app',
    off: 'refined-s158off',
    summary: 'refine-app-s158default.json',
  },
  {
    name: '159',
    root: 'test-results/hose-3d-20261214/app',
    off: 'refined-s159off',
    summary: 'refine-app-s159default.json',
  },
  {
    name: '160',
    root: 'test-results/hose-3d-20261215/app',
    off: 'refined-s160off',
    summary: 'refine-app-s160default.json',
  },
];
const TREES = ALL.filter((t) => arg('trees', '150,153').split(',').includes(t.name));

const rgba = async (f: string): Promise<Pixels> => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const Lab = (p: Pixels, i: number) => rgbToLab(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]);
const same = (a: Pixels, b: Pixels, i: number) =>
  a.data[i * 4] === b.data[i * 4] &&
  a.data[i * 4 + 1] === b.data[i * 4 + 1] &&
  a.data[i * 4 + 2] === b.data[i * 4 + 2];
/** Principal direction (radians, 0–π) of points. */
const direction = (pts: [number, number][]) => {
  if (pts.length < 3) return NaN;
  const mx = pts.reduce((s, p) => s + p[0], 0) / pts.length,
    my = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  let sxx = 0,
    syy = 0,
    sxy = 0;
  for (const [x, y] of pts) {
    sxx += (x - mx) ** 2;
    syy += (y - my) ** 2;
    sxy += (x - mx) * (y - my);
  }
  const a = 0.5 * Math.atan2(2 * sxy, sxx - syy);
  return a < 0 ? a + Math.PI : a;
};
const angleOff = (a: number, b: number) => {
  const d = Math.abs(a - b) % Math.PI;
  return Math.min(d, Math.PI - d);
};

const rows: Record<string, unknown>[] = [];
mkdirSync('docs/plans/pictures/hose-3d/causes-155', { recursive: true });
for (const t of TREES) {
  const summaryFile = join(t.root, '..', t.summary);
  if (!existsSync(summaryFile)) continue;
  const summary = JSON.parse(readFileSync(summaryFile, 'utf8')) as Record<
    string,
    { refined?: boolean; hoses?: { walls: { wallL: number }[] } }
  >;
  for (const [key, v] of Object.entries(summary)) {
    if (!v.refined || !v.hoses?.walls.length) continue;
    const id = key.split('/').pop() as string;
    const file = `${id}.png`;
    if (!existsSync(join(t.root, CAND, file))) continue;
    const scene = id.replace(/-\d+$/, '');
    const sd = join(t.root, 'scenes', scene);
    const [fin, off, raw, cap, beh, jo] = await Promise.all([
      rgba(join(t.root, CAND, file)),
      rgba(join(t.root, t.off, file)),
      rgba(join(t.root, 'original', file)),
      rgba(join(sd, 'capture.png')),
      rgba(join(sd, 'behind.png')),
      JOINS ? rgba(join(t.root, JOINS, file)) : Promise.resolve(undefined),
    ]);
    const { dx, dy } = (
      JSON.parse(readFileSync(join(t.root, `${CAND}-faces`, `${id}.json`), 'utf8')) as {
        frame: { dx: number; dy: number };
      }
    ).frame;
    const w = fin.width,
      h = fin.height;
    const layout = fluxInputLayout(cap.width, cap.height);
    const size = { width: w, height: h };
    const render = projectCapture(cap, layout, size);
    const design = projectCapture(beh, layout, size);
    const under = (i: number) => {
      const x = (i % w) - dx,
        y = ((i / w) | 0) - dy;
      return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1;
    };
    const showers = (
      JSON.parse(readFileSync(join(sd, 'grounding.json'), 'utf8')) as { scene: { fixtures: FluxFixture[] } }
    ).scene.fixtures.filter((f) => f.kind === 'shower');
    const row: Record<string, unknown> & {
      twoLine: number;
      joined: number;
      cross: number;
      groups: number;
      rim: number;
      dist: Record<string, number>;
    } = {
      id: `${t.name}/${id}`,
      wallL: v.hoses.walls.map((x) => x.wallL),
      photo: showers.some(isPhotoShower),
      twoLine: 0,
      joined: 0,
      cross: 0,
      groups: 0,
      rim: 0,
      revived: 0,
      revivedOff: 0,
      dist: {},
      crossRatios: [] as number[],
    };
    for (const s of showers) {
      const x0 = Math.max(0, Math.floor(s.box[0] * w + dx) - 8),
        y0 = Math.max(0, Math.floor(s.box[1] * h + dy) - 8),
        x1 = Math.min(w - 1, Math.ceil(s.box[2] * w + dx) + 8),
        y1 = Math.min(h - 1, Math.ceil(s.box[3] * h + dy) + 8);
      const bw = x1 - x0 + 1,
        bh = y1 - y0 + 1;
      const g = (k: number) => (y0 + ((k / bw) | 0)) * w + x0 + (k % bw);
      const ring = (p: Pixels, i: number, shift: boolean) => {
        const x = i % w,
          y = (i / w) | 0;
        const vals: number[] = [];
        for (let ddy = -15; ddy <= 15; ddy += 3)
          for (let ddx = -15; ddx <= 15; ddx += 3) {
            if (Math.max(Math.abs(ddx), Math.abs(ddy)) < 7) continue;
            const nx = x + ddx,
              ny = y + ddy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const j = shift ? under(ny * w + nx) : ny * w + nx;
            if (j >= 0) vals.push(Lab(p, j)[0]);
          }
        return median(vals);
      };
      const local = new Uint8Array(bw * bh),
        line = new Uint8Array(bw * bh),
        drawn = new Uint8Array(bw * bh),
        Lfin = new Float32Array(bw * bh),
        ringFin = new Float32Array(bw * bh);
      for (let k = 0; k < local.length; k++) {
        const i = g(k),
          u = under(i);
        if (u >= 0) {
          if ([0, 1, 2].some((c) => Math.abs(render.data[u * 4 + c] - design.data[u * 4 + c]) > 6))
            local[k] = 1;
          if (Math.abs(Lab(design, u)[0] - ring(design, i, true)) > 4) line[k] = 1;
        }
        if (Math.abs(Lab(raw, i)[0] - ring(raw, i, false)) > 10) drawn[k] = 1;
        Lfin[k] = Lab(fin, i)[0];
        ringFin[k] = ring(fin, i, false);
      }
      const near = (k: number, r: number, set: Uint8Array) => {
        const lx = k % bw,
          ly = (k / bw) | 0;
        for (let ty = Math.max(0, ly - r); ty <= Math.min(bh - 1, ly + r); ty++)
          for (let tx = Math.max(0, lx - r); tx <= Math.min(bw - 1, lx + r); tx++)
            if (set[ty * bw + tx]) return true;
        return false;
      };
      // Joined: changed from 'off' and not the model's pixel. Revived: changed and the model's.
      const joined = new Uint8Array(bw * bh);
      const offL = (k: number) => Lab(off, g(k))[0];
      for (let k = 0; k < joined.length; k++) {
        const i = g(k);
        const from = jo ?? fin;
        if (same(from, off, i)) continue;
        if (same(from, raw, i)) row.revived = (row.revived as number) + 1;
        else joined[k] = 1;
      }
      // The model's hose shown in the finished picture.
      const shown = new Uint8Array(bw * bh);
      for (let k = 0; k < shown.length; k++) {
        if (!drawn[k] || joined[k] || local[k] || near(k, 1, line)) continue;
        if (Math.abs(Lfin[k] - ringFin[k]) <= 10) continue;
        shown[k] = 1;
      }
      const localDir = (set: Uint8Array, k: number, r = 5) => {
        const lx = k % bw,
          ly = (k / bw) | 0;
        const pts: [number, number][] = [];
        for (let ty = Math.max(0, ly - r); ty <= Math.min(bh - 1, ly + r); ty++)
          for (let tx = Math.max(0, lx - r); tx <= Math.min(bw - 1, lx + r); tx++)
            if (set[ty * bw + tx]) pts.push([tx, ty]);
        return direction(pts);
      };
      // H1: per joined pixel, the nearest same-way shown model hose 3–24 px off.
      for (let k = 0; k < joined.length; k++) {
        if (!joined[k]) continue;
        row.joined++;
        const lx = k % bw,
          ly = (k / bw) | 0;
        const dj = localDir(joined, k);
        let best = 99;
        for (let ty = Math.max(0, ly - 24); ty <= Math.min(bh - 1, ly + 24); ty++)
          for (let tx = Math.max(0, lx - 24); tx <= Math.min(bw - 1, lx + 24); tx++) {
            const q = ty * bw + tx;
            if (!shown[q]) continue;
            const d = Math.max(Math.abs(tx - lx), Math.abs(ty - ly));
            if (d < 2 || d >= best) continue;
            const ds = localDir(shown, q);
            if (!Number.isNaN(dj) && !Number.isNaN(ds) && angleOff(dj, ds) > Math.PI / 6) continue;
            // Beside, not ahead: the offset at least 45° off the join's way.
            if (!Number.isNaN(dj) && angleOff(dj, Math.atan2(ty - ly, tx - lx)) < Math.PI / 4) continue;
            best = d;
          }
        const bin =
          best <= 3 ? '2-3' : best <= 8 ? '4-8' : best <= 16 ? '9-16' : best <= 24 ? '17-24' : 'none';
        row.dist[bin] = (row.dist[bin] ?? 0) + 1;
        if (best <= R) row.twoLine++;
      }
      // H2: per joined group.
      const seen = new Uint8Array(bw * bh);
      for (let s0 = 0; s0 < joined.length; s0++) {
        if (!joined[s0] || seen[s0]) continue;
        const group = [s0];
        seen[s0] = 1;
        for (let n = 0; n < group.length; n++) {
          const p = group[n];
          const px = p % bw,
            py = (p / bw) | 0;
          for (let ty = Math.max(0, py - 1); ty <= Math.min(bh - 1, py + 1); ty++)
            for (let tx = Math.max(0, px - 1); tx <= Math.min(bw - 1, px + 1); tx++) {
              const q = ty * bw + tx;
              if (joined[q] && !seen[q]) {
                seen[q] = 1;
                group.push(q);
              }
            }
        }
        row.groups++;
        const pts = group.map((p) => [p % bw, (p / bw) | 0] as [number, number]);
        const xs = pts.map((p) => p[0]),
          ys = pts.map((p) => p[1]);
        const a = direction(pts);
        const mx = xs.reduce((s2, x) => s2 + x, 0) / xs.length,
          my = ys.reduce((s2, y) => s2 + y, 0) / ys.length;
        let inBox = 0,
          left = 0,
          right = 0;
        const inGroup = new Set(group);
        for (let ty = Math.max(0, Math.min(...ys) - 2); ty <= Math.min(bh - 1, Math.max(...ys) + 2); ty++)
          for (let tx = Math.max(0, Math.min(...xs) - 2); tx <= Math.min(bw - 1, Math.max(...xs) + 2); tx++) {
            const q = ty * bw + tx;
            if (inGroup.has(q) || !drawn[q] || near(q, 1, line)) continue;
            if (Math.abs(Lfin[q] - ringFin[q]) <= 10) continue;
            inBox++;
            if (Number.isNaN(a)) continue;
            const side = -(tx - mx) * Math.sin(a) + (ty - my) * Math.cos(a);
            if (side >= 2) left++;
            else if (side <= -2) right++;
          }
        const ratio = inBox / group.length;
        (row.crossRatios as number[]).push(Math.round(ratio * 100) / 100);
        if (left >= 2 && right >= 2) row.bothSides = ((row.bothSides as number) ?? 0) + (ratio >= K ? 1 : 0);
        if (ratio >= K) row.cross++;
      }
      // H3: a photo shower's rim.
      if (isPhotoShower(s)) {
        for (let k = 0; k < local.length; k++) {
          if (local[k] || !near(k, 3, local) || near(k, 1, line)) continue;
          if (Math.abs(Lfin[k] - ringFin[k]) > 10) row.rim++;
          if (Math.abs(offL(k) - ringFin[k]) > 10) row.revivedOff = (row.revivedOff as number) + 1;
        }
      }
      if (PICTURES.some((p) => id.includes(p))) {
        // ×3: 3D input (the render under) | model | off | candidate | flaws (joined red, two-line blue, model
        // hose shown green).
        const crop = (src: (i: number) => [number, number, number]) => {
          const data = Buffer.alloc(bw * bh * 3);
          for (let k = 0; k < bw * bh; k++) data.set(src(k), k * 3);
          return sharp(data, { raw: { width: bw, height: bh, channels: 3 } })
            .resize(bw * 3, bh * 3, { kernel: 'nearest' })
            .png()
            .toBuffer();
        };
        const px = (p: Pixels) => (i: number) =>
          [p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]] as [number, number, number];
        const paint = (k: number): [number, number, number] => {
          const i = g(k);
          if (joined[k]) return [255, 40, 40];
          if (shown[k]) return [40, 200, 60];
          const [r, gg, b] = px(fin)(i);
          return [(r + 255) / 2, (gg + 255) / 2, (b + 255) / 2];
        };
        const tiles = await Promise.all([
          crop((k) => {
            const u = under(g(k));
            return u < 0 ? [255, 255, 255] : px(render)(u);
          }),
          crop((k) => px(raw)(g(k))),
          crop((k) => px(off)(g(k))),
          crop((k) => px(fin)(g(k))),
          crop(paint),
        ]);
        const W = bw * 3 * 5 + 40;
        const label = Buffer.from(
          `<svg width="${W}" height="30" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><text x="6" y="20" font-size="15" font-family="Malgun Gothic, sans-serif">${t.name}/${id} — 3D 입력 | AI 원본 | 호스 손질 없음 | ${TAG} | 빨강 렌더 이음 · 초록 남은 AI 호스</text></svg>`,
        );
        await sharp({ create: { width: W, height: bh * 3 + 36, channels: 3, background: '#ffffff' } })
          .composite([
            { input: label, left: 0, top: 0 },
            ...tiles.map((tile, n) => ({ input: tile, left: n * (bw * 3 + 10), top: 34 })),
          ])
          .png()
          .toFile(`docs/plans/pictures/hose-3d/causes-155/${t.name}-${id}-${TAG}.png`);
      }
    }
    rows.push(row);
  }
}
const sum = (f: (r: (typeof rows)[number]) => number, pick?: (r: (typeof rows)[number]) => boolean) =>
  rows.filter((r) => !pick || pick(r)).reduce((s, r) => s + f(r), 0);
const light = (r: Record<string, unknown>) => (r.wallL as number[]).some((x) => x >= 55);
const total = {
  scenes: rows.length,
  twoLine: {
    light: sum((r) => r.twoLine as number, light),
    dark: sum(
      (r) => r.twoLine as number,
      (r) => !light(r),
    ),
  },
  cross: {
    light: sum((r) => r.cross as number, light),
    dark: sum(
      (r) => r.cross as number,
      (r) => !light(r),
    ),
  },
  rim: {
    light: sum((r) => r.rim as number, light),
    dark: sum(
      (r) => r.rim as number,
      (r) => !light(r),
    ),
  },
  joined: sum((r) => r.joined as number),
  groups: sum((r) => r.groups as number),
};
writeFileSync(
  `test-results/hose-3d-20261208/rest-155-${TAG}.json`,
  JSON.stringify({ R, K, total, rows }, null, 1),
);
for (const r of rows)
  console.log(
    r.id,
    JSON.stringify({
      wallL: r.wallL,
      joined: r.joined,
      twoLine: r.twoLine,
      dist: r.dist,
      groups: r.groups,
      cross: r.cross,
      rim: r.rim,
      rimOff: r.revivedOff,
    }),
  );
console.log(JSON.stringify(total));
