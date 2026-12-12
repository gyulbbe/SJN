/**
 * Step 158 (docs/hose-3d-20261208.md 18절), no AI call: the second line beside a dark-wall shower's render
 * join, split by what it is, and a candidate's new blotches.
 *   - joined: changed from the refine without hoses (`--off`) and not the model's pixel (rest-155.ts).
 *   - the model's hose shown: rest-155.ts (drawn, off design lines by 1 px, off the render's fixtures, still
 *     more than L* 10 off its wall around in the picture `--app`).
 *   - second line: a shown pixel with a joined pixel 2–24 px beside it (Chebyshev; the offset at least 45° off
 *     the join's way), running the same way (local ways within 30°). Its groups (8-connected) are split by:
 *       parts  within 2 px of the render's fixtures (capture ≠ behind: shower rail, holder, mixer, head, toilet)
 *       length the box's longer side (< 12 px or not) and thickness (pixels ÷ length)
 *       grout  the box (+2 px) holds a design line pixel (grout, vein)
 *       dist   the group's nearest distance to a join (2–8 / 9–16 / 17–24 px)
 *   - new blotches (`--cand`, written before the results, 18.1): of the pixels the candidate changed from
 *     `--app`, those whose L* off the design (final − behind) differs by more than 6 from the median of the same
 *     over unchanged wall pixels 2–8 px around (off the render's fixtures, the model's shown hose, design lines;
 *     at least 8 of them). Grout keeps its own L* off the wall, so a pixel turned to grout is not a blotch.
 * Only standard showers on a wall under L* 55 (the refine summary's wallL).
 *   npx tsx tests/hose-3d/dark2-158.ts [--trees 150,153] [--app refined-s157default] [--cand <dir>]
 *     [--tag app] [--pictures id,...]
 * Groups link pixels up to `--link` px apart (3: across a grout line, which the shown hose skips by 1 px).
 * Output: test-results/hose-3d-20261208/dark2-158-<tag>.json, docs/plans/pictures/hose-3d/12/causes/*.png
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { projectCapture, rgbToLab, type Pixels } from '../../src/lib/ai-export/color';
import { fluxInputLayout } from '../../src/lib/ai-export/contract';
import { isPhotoShower, thinPart } from '../../src/lib/ai-export/hose-finish';
import type { FluxFixture } from '../../src/lib/ai-export/scene-contract';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const APP = arg('app', 'refined-s157default');
const CAND = arg('cand', '');
const TAG = arg('tag', 'app');
const PICTURES = arg('pictures', '').split(',').filter(Boolean);
const LINK = +arg('link', '3');
const OUTDIR = arg('outdir', 'docs/plans/pictures/hose-3d/12/causes');
type Tree = { name: string; root: string; off: string; summary: string };
const ALL: Tree[] = [
  {
    name: '150',
    root: 'test-results/hose-3d-20261209/app',
    off: 'refined-app',
    summary: 'refine-app-s157default.json',
  },
  {
    name: '153',
    root: 'test-results/hose-3d-20261210/app',
    off: 'refined-s152off',
    summary: 'refine-app-s157default.json',
  },
  {
    name: '155155',
    root: 'test-results/hose-3d-20261211/app',
    off: 'refined-s155off',
    summary: 'refine-app-s157default.json',
  },
  {
    name: '158',
    root: 'test-results/hose-3d-20261213/app',
    off: 'refined-s158off',
    summary: 'refine-app-s158default.json',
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

type Group = {
  px: number;
  length: number;
  thick: number;
  parts: 'thick' | 'thin' | 'apart';
  grout: boolean;
  dist: number;
};
const rows: Record<string, unknown>[] = [];
mkdirSync(OUTDIR, { recursive: true });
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
    if (!existsSync(join(t.root, APP, file))) continue;
    const scene = id.replace(/-\d+$/, '');
    const sd = join(t.root, 'scenes', scene);
    const showers = (
      JSON.parse(readFileSync(join(sd, 'grounding.json'), 'utf8')) as { scene: { fixtures: FluxFixture[] } }
    ).scene.fixtures.filter((f) => f.kind === 'shower');
    const dark = showers.filter((s, n) => !isPhotoShower(s) && v.hoses!.walls[n]?.wallL < 55);
    if (!dark.length) continue;
    const [app, off, raw, cap, beh, cand] = await Promise.all([
      rgba(join(t.root, APP, file)),
      rgba(join(t.root, t.off, file)),
      rgba(join(t.root, 'original', file)),
      rgba(join(sd, 'capture.png')),
      rgba(join(sd, 'behind.png')),
      CAND && existsSync(join(t.root, CAND, file))
        ? rgba(join(t.root, CAND, file))
        : Promise.resolve(undefined),
    ]);
    const { dx, dy } = (
      JSON.parse(readFileSync(join(t.root, `${APP}-faces`, `${id}.json`), 'utf8')) as {
        frame: { dx: number; dy: number };
      }
    ).frame;
    const w = app.width,
      h = app.height;
    const layout = fluxInputLayout(cap.width, cap.height);
    const size = { width: w, height: h };
    const render = projectCapture(cap, layout, size);
    const design = projectCapture(beh, layout, size);
    const under = (i: number) => {
      const x = (i % w) - dx,
        y = ((i / w) | 0) - dy;
      return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1;
    };
    const row = {
      id: `${t.name}/${id}`,
      wallL: v.hoses.walls.map((x) => x.wallL),
      joined: 0,
      second: 0,
      groups: [] as Group[],
      changed: 0,
      blotch: 0,
      unmeasured: 0,
    };
    for (const s of dark) {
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
        Lapp = new Float32Array(bw * bh),
        ringApp = new Float32Array(bw * bh),
        Ldes = new Float32Array(bw * bh).fill(NaN);
      for (let k = 0; k < local.length; k++) {
        const i = g(k),
          u = under(i);
        if (u >= 0) {
          if ([0, 1, 2].some((c) => Math.abs(render.data[u * 4 + c] - design.data[u * 4 + c]) > 6))
            local[k] = 1;
          Ldes[k] = Lab(design, u)[0];
          if (Math.abs(Ldes[k] - ring(design, i, true)) > 4) line[k] = 1;
        }
        if (Math.abs(Lab(raw, i)[0] - ring(raw, i, false)) > 10) drawn[k] = 1;
        Lapp[k] = Lab(app, i)[0];
        ringApp[k] = ring(app, i, false);
      }
      // The render's thick parts (mixer, head, holder, toilet): no 7 × 7 square of the render's fixtures fits.
      const thin = thinPart(local, bw, bh);
      const thickPart = local.map((v, k) => (v && !thin[k] ? 1 : 0));
      const near = (k: number, r: number, set: Uint8Array) => {
        const lx = k % bw,
          ly = (k / bw) | 0;
        for (let ty = Math.max(0, ly - r); ty <= Math.min(bh - 1, ly + r); ty++)
          for (let tx = Math.max(0, lx - r); tx <= Math.min(bw - 1, lx + r); tx++)
            if (set[ty * bw + tx]) return true;
        return false;
      };
      const joined = new Uint8Array(bw * bh);
      for (let k = 0; k < joined.length; k++) {
        const i = g(k);
        if (!same(app, off, i) && !same(app, raw, i)) joined[k] = 1;
      }
      const shown = new Uint8Array(bw * bh);
      for (let k = 0; k < shown.length; k++) {
        if (!drawn[k] || joined[k] || local[k] || near(k, 1, line)) continue;
        if (Math.abs(Lapp[k] - ringApp[k]) > 10) shown[k] = 1;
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
      // Per shown pixel: the nearest join 2–24 px beside it running its way.
      const dist = new Uint8Array(bw * bh);
      const joinDir = new Float32Array(bw * bh).fill(NaN);
      for (let k = 0; k < joined.length; k++) if (joined[k]) joinDir[k] = localDir(joined, k);
      for (let k = 0; k < shown.length; k++) {
        if (!shown[k]) continue;
        const lx = k % bw,
          ly = (k / bw) | 0;
        const ds = localDir(shown, k);
        let best = 99;
        for (let ty = Math.max(0, ly - 24); ty <= Math.min(bh - 1, ly + 24); ty++)
          for (let tx = Math.max(0, lx - 24); tx <= Math.min(bw - 1, lx + 24); tx++) {
            const q = ty * bw + tx;
            if (!joined[q]) continue;
            const d = Math.max(Math.abs(tx - lx), Math.abs(ty - ly));
            if (d < 2 || d >= best) continue;
            const dj = joinDir[q];
            if (!Number.isNaN(dj) && !Number.isNaN(ds) && angleOff(dj, ds) > Math.PI / 6) continue;
            if (!Number.isNaN(dj) && angleOff(dj, Math.atan2(ly - ty, lx - tx)) < Math.PI / 4) continue;
            best = d;
          }
        if (best <= 24) dist[k] = best;
      }
      row.joined += joined.reduce((a, b) => a + b, 0);
      const seen = new Uint8Array(bw * bh);
      for (let s0 = 0; s0 < dist.length; s0++) {
        if (!dist[s0] || seen[s0]) continue;
        const group = [s0];
        seen[s0] = 1;
        for (let n = 0; n < group.length; n++) {
          const p = group[n];
          const px = p % bw,
            py = (p / bw) | 0;
          for (let ty = Math.max(0, py - LINK); ty <= Math.min(bh - 1, py + LINK); ty++)
            for (let tx = Math.max(0, px - LINK); tx <= Math.min(bw - 1, px + LINK); tx++) {
              const q = ty * bw + tx;
              if (dist[q] && !seen[q]) {
                seen[q] = 1;
                group.push(q);
              }
            }
        }
        const xs = group.map((p) => p % bw),
          ys = group.map((p) => (p / bw) | 0);
        const gx0 = Math.min(...xs),
          gx1 = Math.max(...xs),
          gy0 = Math.min(...ys),
          gy1 = Math.max(...ys);
        const length = Math.max(gx1 - gx0, gy1 - gy0) + 1;
        let grout = false;
        for (let ty = Math.max(0, gy0 - 2); ty <= Math.min(bh - 1, gy1 + 2) && !grout; ty++)
          for (let tx = Math.max(0, gx0 - 2); tx <= Math.min(bw - 1, gx1 + 2) && !grout; tx++)
            if (line[ty * bw + tx]) grout = true;
        row.second += group.length;
        row.groups.push({
          px: group.length,
          length,
          thick: Math.round((group.length / length) * 10) / 10,
          parts: group.some((p) => near(p, 2, thickPart))
            ? 'thick'
            : group.some((p) => near(p, 2, local))
              ? 'thin'
              : 'apart',
          grout,
          dist: Math.min(...group.map((p) => dist[p])),
        });
      }
      // A candidate's new blotches.
      const changed = new Uint8Array(bw * bh);
      if (cand) {
        for (let k = 0; k < changed.length; k++) if (!same(cand, app, g(k))) changed[k] = 1;
        for (let k = 0; k < changed.length; k++) {
          if (!changed[k] || Number.isNaN(Ldes[k])) continue;
          row.changed++;
          const lx = k % bw,
            ly = (k / bw) | 0;
          const offs: number[] = [];
          for (let ty = Math.max(0, ly - 8); ty <= Math.min(bh - 1, ly + 8); ty++)
            for (let tx = Math.max(0, lx - 8); tx <= Math.min(bw - 1, lx + 8); tx++) {
              const q = ty * bw + tx;
              if (Math.max(Math.abs(tx - lx), Math.abs(ty - ly)) < 2) continue;
              if (changed[q] || local[q] || shown[q] || line[q] || Number.isNaN(Ldes[q])) continue;
              offs.push(Lab(cand, g(q))[0] - Ldes[q]);
            }
          if (offs.length < 8) {
            row.unmeasured++;
            continue;
          }
          if (Math.abs(Lab(cand, g(k))[0] - Ldes[k] - median(offs)) > 6) row.blotch++;
        }
      }
      if (PICTURES.some((p) => id.includes(p))) {
        const S = 3;
        const crop = (src: (k: number) => [number, number, number]) => {
          const data = Buffer.alloc(bw * bh * 3);
          for (let k = 0; k < bw * bh; k++) data.set(src(k), k * 3);
          return sharp(data, { raw: { width: bw, height: bh, channels: 3 } })
            .resize(bw * S, bh * S, { kernel: 'nearest' })
            .png()
            .toBuffer();
        };
        const px = (p: Pixels, i: number) =>
          [p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]] as [number, number, number];
        const marks = (k: number): [number, number, number] => {
          if (cand && changed[k]) return [40, 90, 255];
          if (joined[k]) return [255, 40, 40];
          if (dist[k]) return [40, 200, 60];
          if (shown[k]) return [150, 230, 160];
          const [r, gg, b] = px(app, g(k));
          return [(r + 255) / 2, (gg + 255) / 2, (b + 255) / 2];
        };
        const cols = [
          crop((k) => {
            const u = under(g(k));
            return u < 0 ? [255, 255, 255] : px(render, u);
          }),
          crop((k) => px(raw, g(k))),
          crop((k) => px(app, g(k))),
          ...(cand ? [crop((k) => px(cand, g(k)))] : []),
          crop(marks),
        ];
        const tiles = await Promise.all(cols);
        const W = bw * S * tiles.length + 10 * (tiles.length - 1);
        const caption = `${t.name}/${id} — 3D 입력 | AI 원본 | 지금 앱 | ${cand ? `${TAG} | ` : ''}빨강 렌더 이음 · 초록 둘째 줄 · 연초록 남은 AI 호스${cand ? ' · 파랑 후보가 바꾼 곳' : ''}`;
        const label = Buffer.from(
          `<svg width="${W}" height="30" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><text x="6" y="20" font-size="15" font-family="Malgun Gothic, sans-serif">${caption}</text></svg>`,
        );
        await sharp({ create: { width: W, height: bh * S + 36, channels: 3, background: '#ffffff' } })
          .composite([
            { input: label, left: 0, top: 0 },
            ...tiles.map((tile, n) => ({ input: tile, left: n * (bw * S + 10), top: 34 })),
          ])
          .png()
          .toFile(join(OUTDIR, `${t.name}-${id}-${TAG}.png`));
      }
    }
    rows.push(row);
  }
}
const groups = rows.flatMap((r) => r.groups as Group[]);
const by = (pick: (g: Group) => string) => {
  const out: Record<string, { groups: number; px: number }> = {};
  for (const gr of groups) {
    const key = pick(gr);
    out[key] ??= { groups: 0, px: 0 };
    out[key].groups++;
    out[key].px += gr.px;
  }
  return out;
};
const total = {
  scenes: rows.length,
  joined: rows.reduce((s, r) => s + (r.joined as number), 0),
  second: rows.reduce((s, r) => s + (r.second as number), 0),
  groups: groups.length,
  parts: by((gr) => gr.parts),
  length: by((gr) => (gr.length < 12 ? '<12' : gr.length < 24 ? '12-23' : '>=24')),
  grout: by((gr) => (gr.grout ? 'over' : 'clear')),
  dist: by((gr) => (gr.dist <= 8 ? '2-8' : gr.dist <= 16 ? '9-16' : '17-24')),
  g2: by((gr) => (gr.parts === 'apart' && gr.length >= 12 ? 'erasable' : 'kept')),
  g2Thick: by((gr) => (gr.parts !== 'thick' && gr.length >= 12 ? 'erasable' : 'kept')),
  thickMedian: median(groups.map((gr) => gr.thick)),
  changed: rows.reduce((s, r) => s + (r.changed as number), 0),
  blotch: rows.reduce((s, r) => s + (r.blotch as number), 0),
  unmeasured: rows.reduce((s, r) => s + (r.unmeasured as number), 0),
};
writeFileSync(
  `test-results/hose-3d-20261208/dark2-158-${TAG}.json`,
  JSON.stringify({ total, rows }, null, 1),
);
for (const r of rows)
  console.log(
    r.id,
    JSON.stringify({
      joined: r.joined,
      second: r.second,
      groups: (r.groups as Group[]).length,
      blotch: r.blotch,
    }),
  );
console.log(JSON.stringify(total));
