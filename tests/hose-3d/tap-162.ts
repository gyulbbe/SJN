/**
 * Step 162 (docs/hose-3d-20261208.md 22절), no AI call: a photo shower's doubled mixer, per photo shower
 * (light and dark walls) of the hose trees. The render's photo shower (capture ≠ behind in the shower's box
 * grown 8 px, on the answer's grid moved by the shift) is split into its thin part (thinPart) and thick part
 * (mixer, holder, head); counts are in the grown box.
 *   - rim px (15.0, backlog 26): a pixel 1–3 px (Chebyshev) off the render photo, off the design's lines by
 *     1 px, where the picture is more than L* 10 off its wall around (median 7–15 px, every 3 px). "thick"
 *     when a thick-part pixel is within 3 px, else "hose".
 *   - two-mixer px (22.0, backlog 34): a pixel 2–24 px off the render photo's thick part and more than 2 px
 *     off the whole render photo, wall in the 3D input (capture = behind), off the design's lines by 1 px,
 *     where the picture is more than L* 10 off its wall around.
 *   - for 34's cause, the picture's drawing apart from the render (more than L* 10 off its wall, off the
 *     render photo by 2 px, off the design's lines by 1 px) in 8-connected pieces: the pieces holding
 *     two-mixer px, their size, whether they reach past 24 px from the thick part (joined to the model's hose
 *     or other drawing), their least distance to the thick part, and after an opening of radius 1 and 2
 *     (erode, then grow, by a (2r+1)² square) the pieces 0.3–3 × the nearest thick part's area that touch
 *     the 2–24 px zone (what `photo-tap-d1` would take).
 *   - the photo hose's shown share (20.1): the thin part's core (its 1 px rim off, render contrast ≥ 2) where
 *     the picture keeps half the render's contrast to its wall, the same way.
 *   - with --cand: the same for the candidate, its changed pixels and new blotches (20.1: a changed pixel
 *     within 1 px of the render photo whose contrast to its wall is more than 6 off the render's; a changed
 *     pixel off it whose L* − design L* is more than 6 off the median of the unchanged wall 2–8 px around).
 *   npx tsx tests/hose-3d/tap-162.ts [--trees 150,155155,156156,159,160] [--app refined-s161default]
 *     [--cand <dir>] [--tag app] [--pictures a,b] [--outdir docs/plans/pictures/hose-3d/14/causes]
 * Output: test-results/hose-3d-20261208/tap-162-<tag>.json, pictures
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { projectCapture, rgbToLab, type Pixels } from '../../src/lib/ai-export/color';
import { fluxInputLayout } from '../../src/lib/ai-export/contract';
import { HOSE_FINISH, isPhotoShower, thinPart } from '../../src/lib/ai-export/hose-finish';
import type { FluxFixture } from '../../src/lib/ai-export/scene-contract';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const CAND = arg('cand', '');
const TAG = arg('tag', 'app');
const PICTURES = arg('pictures', '').split(',').filter(Boolean);
const OUTDIR = arg('outdir', 'docs/plans/pictures/hose-3d/14/causes');
type Tree = { name: string; root: string; app: string };
// The app (main 416f89f, 'photo-dark') per tree: step 161's refines.
const ALL: Tree[] = [
  { name: '150', root: 'test-results/hose-3d-20261209/app', app: 'refined-s161default' },
  { name: '153', root: 'test-results/hose-3d-20261210/app', app: 'refined-s161default' },
  { name: '155155', root: 'test-results/hose-3d-20261211/app', app: 'refined-s161default' },
  { name: '156156', root: 'test-results/hose-3d-20261212/app', app: 'refined-s161default' },
  { name: '158158', root: 'test-results/hose-3d-20261213/app', app: 'refined-s161default' },
  { name: '159', root: 'test-results/hose-3d-20261214/app', app: 'refined-s161default' },
  { name: '160', root: 'test-results/hose-3d-20261215/app', app: 'refined-s161default-a' },
  { name: '162', root: 'test-results/hose-3d-20261216/app', app: 'refined-s162default' },
  { name: '166', root: 'test-results/hose-3d-20261218/app', app: 'refined-s166default' },
];
const TREES = ALL.filter((t) => arg('trees', '150,155155,156156,159,160').split(',').includes(t.name)).map(
  (t) => ({ ...t, app: arg('app', t.app) }),
);
// The tuning set (22.0): light-wall photo showers of every tree, dark-wall ones of 159159 and 160160 only.
const DARK_FROM = arg('darkFrom', '159,160,162').split(',');

const rgba = async (f: string): Promise<Pixels> => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
type Count = Record<string, number>;
const add = (c: Count, k: string, v = 1) => (c[k] = (c[k] ?? 0) + v);

/** Chebyshev distance (capped at `cap`) from every pixel to the nearest set pixel, by two passes. */
const distanceTo = (set: Uint8Array, bw: number, bh: number, cap = 255) => {
  const d = new Uint8Array(bw * bh).fill(cap);
  for (let k = 0; k < set.length; k++) if (set[k]) d[k] = 0;
  for (let y = 0; y < bh; y++)
    for (let x = 0; x < bw; x++) {
      const k = y * bw + x;
      let v = d[k];
      for (const [ax, ay] of [
        [-1, 0],
        [-1, -1],
        [0, -1],
        [1, -1],
      ]) {
        const nx = x + ax,
          ny = y + ay;
        if (nx >= 0 && ny >= 0 && nx < bw) v = Math.min(v, d[ny * bw + nx] + 1);
      }
      d[k] = v;
    }
  for (let y = bh - 1; y >= 0; y--)
    for (let x = bw - 1; x >= 0; x--) {
      const k = y * bw + x;
      let v = d[k];
      for (const [ax, ay] of [
        [1, 0],
        [1, 1],
        [0, 1],
        [-1, 1],
      ]) {
        const nx = x + ax,
          ny = y + ay;
        if (nx >= 0 && ny < bh && nx < bw) v = Math.min(v, d[ny * bw + nx] + 1);
      }
      d[k] = v;
    }
  return d;
};
const groups = (set: Uint8Array, bw: number, bh: number) => {
  const seen = new Uint8Array(bw * bh);
  const out: number[][] = [];
  for (let s0 = 0; s0 < set.length; s0++) {
    if (!set[s0] || seen[s0]) continue;
    const g = [s0];
    seen[s0] = 1;
    for (let n = 0; n < g.length; n++) {
      const x = g[n] % bw,
        y = (g[n] / bw) | 0;
      for (let ty = Math.max(0, y - 1); ty <= Math.min(bh - 1, y + 1); ty++)
        for (let tx = Math.max(0, x - 1); tx <= Math.min(bw - 1, x + 1); tx++) {
          const q = ty * bw + tx;
          if (set[q] && !seen[q]) {
            seen[q] = 1;
            g.push(q);
          }
        }
    }
    out.push(g);
  }
  return out;
};
const open = (set: Uint8Array, bw: number, bh: number, r: number) => {
  const eroded = new Uint8Array(bw * bh);
  for (let y = 0; y < bh; y++)
    for (let x = 0; x < bw; x++) {
      let all = true;
      for (let ty = y - r; ty <= y + r && all; ty++)
        for (let tx = x - r; tx <= x + r && all; tx++)
          if (tx < 0 || ty < 0 || tx >= bw || ty >= bh || !set[ty * bw + tx]) all = false;
      if (all) eroded[y * bw + x] = 1;
    }
  const out = new Uint8Array(bw * bh);
  for (let k = 0; k < eroded.length; k++) {
    if (!eroded[k]) continue;
    const x = k % bw,
      y = (k / bw) | 0;
    for (let ty = Math.max(0, y - r); ty <= Math.min(bh - 1, y + r); ty++)
      for (let tx = Math.max(0, x - r); tx <= Math.min(bw - 1, x + r); tx++) out[ty * bw + tx] = 1;
  }
  return out;
};

const rows: Record<string, unknown>[] = [];
mkdirSync(OUTDIR, { recursive: true });
for (const t of TREES) {
  const summaryFile = join(t.root, '..', `refine-app-${t.app.replace(/^refined-/, '')}.json`);
  if (!existsSync(summaryFile)) {
    console.error('no summary', summaryFile);
    continue;
  }
  const summary = JSON.parse(readFileSync(summaryFile, 'utf8')) as Record<
    string,
    { refined?: boolean; hoses?: { walls: { wallL: number }[] } }
  >;
  for (const [key, v] of Object.entries(summary)) {
    if (!v.refined || !v.hoses?.walls.length) continue;
    const id = key.split('/').pop() as string;
    const file = `${id}.png`;
    if (!existsSync(join(t.root, t.app, file))) continue;
    const scene = id.replace(/-\d+$/, '');
    const sd = join(t.root, 'scenes', scene);
    const showers = (
      JSON.parse(readFileSync(join(sd, 'grounding.json'), 'utf8')) as { scene: { fixtures: FluxFixture[] } }
    ).scene.fixtures.filter((f) => f.kind === 'shower');
    const photos = showers
      .map((s, n) => ({ s, wallL: v.hoses!.walls[n]?.wallL ?? NaN }))
      .filter(
        ({ s, wallL }) => isPhotoShower(s) && (wallL >= HOSE_FINISH.lightWall || DARK_FROM.includes(t.name)),
      );
    if (!photos.length) continue;
    const [app, raw, cap, beh, cand] = await Promise.all([
      rgba(join(t.root, t.app, file)),
      rgba(join(t.root, 'original', file)),
      rgba(join(sd, 'capture.png')),
      rgba(join(sd, 'behind.png')),
      CAND && existsSync(join(t.root, CAND, file))
        ? rgba(join(t.root, CAND, file))
        : Promise.resolve(undefined),
    ]);
    const { dx, dy } = (
      JSON.parse(readFileSync(join(t.root, `${t.app}-faces`, `${id}.json`), 'utf8')) as {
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
    for (const { s, wallL } of photos) {
      const light = wallL >= HOSE_FINISH.lightWall;
      const row: Record<string, unknown> & { counts: Count } = {
        id: `${t.name}/${id}`,
        wall: light ? 'light' : 'dark',
        wallL,
        counts: {},
      };
      const c = row.counts;
      const x0 = Math.max(0, Math.floor(s.box[0] * w + dx) - 8),
        y0 = Math.max(0, Math.floor(s.box[1] * h + dy) - 8),
        x1 = Math.min(w - 1, Math.ceil(s.box[2] * w + dx) + 8),
        y1 = Math.min(h - 1, Math.ceil(s.box[3] * h + dy) + 8);
      // A margin for the 15 px ring and the pieces reaching out of the box.
      const M = 40;
      const X0 = Math.max(0, x0 - M),
        Y0 = Math.max(0, y0 - M),
        X1 = Math.min(w - 1, x1 + M),
        Y1 = Math.min(h - 1, y1 + M);
      const BW = X1 - X0 + 1,
        BH = Y1 - Y0 + 1;
      const g = (k: number) => (Y0 + ((k / BW) | 0)) * w + X0 + (k % BW);
      const inBox = (k: number) => {
        const x = X0 + (k % BW),
          y = Y0 + ((k / BW) | 0);
        return x >= x0 && x <= x1 && y >= y0 && y <= y1;
      };
      const Lof = (p: Pixels) => {
        const L = new Float32Array(BW * BH);
        for (let k = 0; k < L.length; k++) {
          const i = g(k);
          L[k] = rgbToLab(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2])[0];
        }
        return L;
      };
      const Lrend = new Float32Array(BW * BH).fill(NaN),
        Ldes = new Float32Array(BW * BH).fill(NaN);
      const local = new Uint8Array(BW * BH),
        part = new Uint8Array(BW * BH);
      for (let k = 0; k < local.length; k++) {
        const u = under(g(k));
        if (u < 0) continue;
        Lrend[k] = rgbToLab(render.data[u * 4], render.data[u * 4 + 1], render.data[u * 4 + 2])[0];
        Ldes[k] = rgbToLab(design.data[u * 4], design.data[u * 4 + 1], design.data[u * 4 + 2])[0];
        for (let ch = 0; ch < 3; ch++)
          if (Math.abs(render.data[u * 4 + ch] - design.data[u * 4 + ch]) > HOSE_FINISH.differ) part[k] = 1;
        if (part[k] && inBox(k)) local[k] = 1;
      }
      const thin = thinPart(local, BW, BH);
      const thick = local.map((v2, k) => (v2 && !thin[k] ? 1 : 0));
      const dLocal = distanceTo(local, BW, BH),
        dThick = distanceTo(thick, BW, BH);
      const ringOf = (L: Float32Array) => {
        const cache = new Float32Array(L.length).fill(NaN);
        return (k: number) => {
          if (!Number.isNaN(cache[k])) return cache[k];
          const x = k % BW,
            y = (k / BW) | 0;
          const vals: number[] = [];
          for (let ddy = -15; ddy <= 15; ddy += 3)
            for (let ddx = -15; ddx <= 15; ddx += 3) {
              if (Math.max(Math.abs(ddx), Math.abs(ddy)) < 7) continue;
              const nx = x + ddx,
                ny = y + ddy;
              if (nx >= 0 && ny >= 0 && nx < BW && ny < BH && !Number.isNaN(L[ny * BW + nx]))
                vals.push(L[ny * BW + nx]);
            }
          return (cache[k] = median(vals));
        };
      };
      const ringRend = ringOf(Lrend);
      const contrast = (k: number) => Lrend[k] - ringRend(k);
      const ringDes = ringOf(Ldes);
      const lineAt = (k: number) => Math.abs(Ldes[k] - ringDes(k)) > HOSE_FINISH.line;
      const lineNear = new Uint8Array(BW * BH);
      for (let k = 0; k < lineNear.length; k++) {
        if (Number.isNaN(Ldes[k]) || !lineAt(k)) continue;
        const x = k % BW,
          y = (k / BW) | 0;
        for (let ty = Math.max(0, y - 1); ty <= Math.min(BH - 1, y + 1); ty++)
          for (let tx = Math.max(0, x - 1); tx <= Math.min(BW - 1, x + 1); tx++) lineNear[ty * BW + tx] = 1;
      }
      const rim = new Uint8Array(BW * BH);
      for (let k = 0; k < local.length; k++) {
        if (!local[k]) continue;
        const x = k % BW,
          y = (k / BW) | 0;
        for (const [ax, ay] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ])
          if (!local[(y + ay) * BW + x + ax]) rim[k] = 1;
      }
      const Lapp = Lof(app),
        ringApp = ringOf(Lapp);
      const Lcand = cand && Lof(cand),
        ringCand = Lcand && ringOf(Lcand);
      const pics: [string, Float32Array, (k: number) => number][] = [['app', Lapp, ringApp]];
      if (Lcand && ringCand) pics.push(['cand', Lcand, ringCand]);
      const marks: Record<string, Uint8Array> = {};
      for (const [name, L, ring] of pics) {
        const shows = (k: number) =>
          Math.sign(contrast(k)) * (L[k] - ring(k)) >= HOSE_FINISH.photoKeep * Math.abs(contrast(k));
        const off = (k: number) => Math.abs(L[k] - ring(k)) > HOSE_FINISH.drawn;
        const m = new Uint8Array(BW * BH); // 1 rim thick, 2 rim hose, 3 two-mixer, 4 other drawing apart, 5 over
        const apart = new Uint8Array(BW * BH);
        for (let k = 0; k < local.length; k++) {
          if (local[k]) {
            if (thin[k] && !rim[k] && Math.abs(contrast(k)) >= HOSE_FINISH.photoFlat) {
              add(c, 'core');
              if (shows(k)) add(c, `core.${name}`);
            }
            // Drawn over (22.0): on the render photo (its rim off), the picture's contrast to its wall the
            // render's way but more than L* 10 stronger, or the other way by more than L* 10.
            if (!rim[k] && inBox(k)) {
              const pc = L[k] - ring(k),
                rc = contrast(k);
              const over =
                Math.sign(pc) === Math.sign(rc)
                  ? Math.abs(pc) - Math.abs(rc) > HOSE_FINISH.drawn
                  : Math.abs(pc) > HOSE_FINISH.drawn;
              if (over) {
                add(c, `over.${thin[k] ? 'hose' : 'thick'}.${name}`);
                m[k] = 5;
              }
            }
            continue;
          }
          if (lineNear[k] || !off(k)) continue;
          if (dLocal[k] > 2) apart[k] = 1;
          if (!inBox(k)) continue;
          if (dLocal[k] <= 3) {
            const kind = dThick[k] <= 3 ? 'thick' : 'hose';
            add(c, `rim.${kind}.${name}`);
            m[k] = kind === 'thick' ? 1 : 2;
          } else if (dLocal[k] > 2 && dThick[k] <= 24 && !part[k]) {
            add(c, `two.${name}`);
            m[k] = 3;
          } else if (dLocal[k] > 2) m[k] = 4;
        }
        marks[name] = m;
        // 34's cause: the pieces of drawing apart holding two-mixer px.
        if (name === 'app') {
          const thickParts = groups(thick, BW, BH);
          const partOf = new Int32Array(BW * BH).fill(-1);
          thickParts.forEach((p, n) => p.forEach((k) => (partOf[k] = n)));
          const pieces = groups(apart, BW, BH).filter((p) => p.some((k) => m[k] === 3));
          const info = pieces.map((p) => ({
            px: p.length,
            two: p.filter((k) => m[k] === 3).length,
            far: p.some((k) => dThick[k] > 24),
            near: Math.min(...p.map((k) => dThick[k])),
          }));
          row.pieces = info;
          add(c, 'pieces', info.length);
          add(
            c,
            'two.joined',
            info.filter((p) => p.far).reduce((s2, p) => s2 + p.two, 0),
          );
          for (const r of [1, 2]) {
            const opened = open(apart, BW, BH, r);
            for (const p of groups(opened, BW, BH)) {
              if (!p.some((k) => inBox(k) && dThick[k] >= 2 && dThick[k] <= 24)) continue;
              // The nearest thick part's area.
              let best = Infinity,
                area = 0;
              for (const k of p) {
                const x = k % BW,
                  y = (k / BW) | 0;
                for (let ty = Math.max(0, y - 24); ty <= Math.min(BH - 1, y + 24); ty++)
                  for (let tx = Math.max(0, x - 24); tx <= Math.min(BW - 1, x + 24); tx++) {
                    const q = ty * BW + tx;
                    if (partOf[q] < 0) continue;
                    const d = Math.max(Math.abs(tx - x), Math.abs(ty - y));
                    if (d < best) {
                      best = d;
                      area = thickParts[partOf[q]].length;
                    }
                  }
              }
              const ratio = p.length / area;
              if (ratio >= 0.3 && ratio <= 3) {
                add(c, `open${r}.blobs`);
                add(c, `open${r}.two`, p.filter((k) => m[k] === 3).length);
                add(c, `open${r}.px`, p.length);
              }
            }
          }
          row.thickParts = thickParts.map((p) => p.length);
        }
      }
      if (cand && Lcand) {
        for (let k = 0; k < local.length; k++) {
          if (!inBox(k)) continue;
          const i = g(k);
          if (
            cand.data[i * 4] === app.data[i * 4] &&
            cand.data[i * 4 + 1] === app.data[i * 4 + 1] &&
            cand.data[i * 4 + 2] === app.data[i * 4 + 2]
          )
            continue;
          add(c, 'changed');
          if (dLocal[k] > 1) {
            const x = k % BW,
              y = (k / BW) | 0;
            const offs: number[] = [];
            for (let ty = Math.max(0, y - 8); ty <= Math.min(BH - 1, y + 8); ty++)
              for (let tx = Math.max(0, x - 8); tx <= Math.min(BW - 1, x + 8); tx++) {
                const q = ty * BW + tx;
                if (Math.max(Math.abs(tx - x), Math.abs(ty - y)) < 2 || local[q] || lineAt(q)) continue;
                const j = g(q);
                if (
                  cand.data[j * 4] !== app.data[j * 4] ||
                  cand.data[j * 4 + 1] !== app.data[j * 4 + 1] ||
                  cand.data[j * 4 + 2] !== app.data[j * 4 + 2]
                )
                  continue;
                if (Math.abs(Lapp[q] - ringApp(q)) > HOSE_FINISH.drawn) continue;
                offs.push(Lcand[q] - Ldes[q]);
              }
            if (offs.length >= 8 && Math.abs(Lcand[k] - Ldes[k] - median(offs)) > 6) add(c, 'blotch.off');
            add(c, 'toWall');
          } else if (Math.abs(Lcand[k] - ringCand!(k) - contrast(k)) > 6) add(c, 'blotch.tone');
        }
      }
      if (PICTURES.some((p) => id.includes(p))) {
        const S = 3;
        const bx = x0 - X0,
          by = y0 - Y0,
          bw = x1 - x0 + 1,
          bh = y1 - y0 + 1;
        const crop = (src: (k: number) => [number, number, number]) => {
          const data = Buffer.alloc(bw * bh * 3);
          for (let yy = 0; yy < bh; yy++)
            for (let xx = 0; xx < bw; xx++) data.set(src((by + yy) * BW + bx + xx), (yy * bw + xx) * 3);
          return sharp(data, { raw: { width: bw, height: bh, channels: 3 } })
            .resize(bw * S, bh * S, { kernel: 'nearest' })
            .png()
            .toBuffer();
        };
        const px = (p: Pixels, i: number) =>
          [p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]] as [number, number, number];
        const colourOf = (pic: Pixels, m: Uint8Array) => (k: number) => {
          const [r, gg, b] = px(pic, g(k));
          const faded: [number, number, number] = [(r + 255) / 2, (gg + 255) / 2, (b + 255) / 2];
          if (m[k] === 1) return [255, 40, 40] as [number, number, number];
          if (m[k] === 2) return [255, 150, 0] as [number, number, number];
          if (m[k] === 3) return [220, 40, 220] as [number, number, number];
          if (m[k] === 4) return [40, 90, 255] as [number, number, number];
          if (m[k] === 5) return [0, 0, 0] as [number, number, number];
          if (local[k])
            return thin[k]
              ? ([40, 200, 60] as [number, number, number])
              : ([0, 130, 40] as [number, number, number]);
          return faded;
        };
        const cols = [
          crop((k) => {
            const u = under(g(k));
            return u < 0 ? [255, 255, 255] : px(render, u);
          }),
          crop((k) => px(raw, g(k))),
          crop((k) => px(app, g(k))),
          crop(colourOf(app, marks.app)),
          ...(cand ? [crop((k) => px(cand, g(k))), crop(colourOf(cand, marks.cand))] : []),
        ];
        const tiles = await Promise.all(cols);
        const W = Math.max(bw * S * tiles.length + 10 * (tiles.length - 1), 900);
        const caption = `${t.name}/${id} — 3D 입력 | AI 원본 | 지금 앱 | 표시${cand ? ` | ${TAG} | 표시` : ''} — 빨강 수전 둘레 테두리 · 주황 호스 둘레 테두리 · 보라 두 겹 수전 · 파랑 다른 AI 그림 · 검정 사진 위 덧그림 · 초록 렌더 사진`;
        const label = Buffer.from(
          `<svg width="${W}" height="30" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><text x="6" y="20" font-size="14" font-family="Malgun Gothic, sans-serif">${caption}</text></svg>`,
        );
        await sharp({ create: { width: W, height: bh * S + 36, channels: 3, background: '#ffffff' } })
          .composite([
            { input: label, left: 0, top: 0 },
            ...tiles.map((tile, n) => ({ input: tile, left: n * (bw * S + 10), top: 34 })),
          ])
          .png()
          .toFile(join(OUTDIR, `${t.name}-${id}-${TAG}.png`));
      }
      rows.push(row);
      console.log(JSON.stringify(row));
    }
  }
}
const total: Record<string, Count> = { light: {}, dark: {} };
for (const r of rows)
  for (const [k, n] of Object.entries(r.counts as Count)) add(total[r.wall as string], k, n);
console.log(JSON.stringify({ showers: rows.length, total }));
writeFileSync(`test-results/hose-3d-20261208/tap-162-${TAG}.json`, JSON.stringify({ rows, total }, null, 1));
