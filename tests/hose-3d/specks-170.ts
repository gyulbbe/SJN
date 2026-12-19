/**
 * Step 170 (docs/hose-3d-20261208.md 29절): specks-168.ts with the app 'paste2' (d51350d, refined-s169default) on
 * the tuning set of 27.0 (25.0's 59 + 166166's 16 = 75), writing the pasted pixels of the app (no --mode:
 * <app>-pasted/) and of a candidate (--write <dir>: <dir>-pasted/) as JSON lists of picture indices for
 * tap-162.ts (27.0's spots and blotches).
 * Step 166 (docs/hose-3d-20261208.md 25절), no AI call: the render photo pasted over a photo shower — its
 * grain (35) and colour (36) — measured on the hose step re-run from the saved inputs (as time-158.ts: the
 * refine without hoses, the model's picture, the scene, the saved frame), the app ('photo-tap') checked against
 * the saved app picture. Per photo shower of the tuning set (22.0's 43 + 162162's 16), on the pasted pixels P
 * (`finishHoses({ trace })`). Definitions (25.0, written before the candidates' results):
 *   grain        mean |ΔL*| of 4-neighbour pairs with both pixels in P; split into core pairs (neither on the
 *                render photo's 1 px rim) and rim pairs; the same pairs on the render (its own grain, L*
 *                moved as pasted) and on the model's picture
 *   edge         mean |ΔL*| of 4-neighbour pairs with one pixel in P and the other not (in the box): the step
 *                from the pasted piece to what is left around it
 *   dark spot    a pixel of P more than L* 15 darker than the median of the P pixels within 2 px (at least 4),
 *                in 8-connected pieces of 1–4 px; `own` when the render is that dark there too against the same
 *                pixels (the spot is in the 3D input), else `made` (by the pasting)
 *   colour       median a*, b* of P's core pixels; ΔC = its distance to the reference: the app's front-wall
 *                ('back') pastes of the same wall colour (median over those showers), or the shower's
 *                registered colour (`color`) when there is none
 *   lightShift   median of the L* added to P (refined wall around − render wall around)
 *   wallTint     a*, b* of the render's wall around the box (3–10 px out, median) and of the refined picture's
 *   npx tsx tests/hose-3d/specks-170.ts [--mode paste-c1] [--write refined-s166c1] [--tag app]
 *     [--trees 150,155155,156156,159159,160160,162162] [--pictures id,...] [--outdir <dir>] [--ref <json>]
 * Output: test-results/hose-3d-20261208/paste-166-<tag>.json
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { projectCapture, rgbToLab, type Pixels, type RegionMask } from '../../src/lib/ai-export/color';
import type { FluxInputLayout } from '../../src/lib/ai-export/contract';
import { finishHoses, HOSE_FINISH, isPhotoShower, type HoseMode } from '../../src/lib/ai-export/hose-finish';
import type { FluxFixture } from '../../src/lib/ai-export/scene-contract';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const MODE = arg('mode', '') as Exclude<HoseMode, 'off'> | '';
const WRITE = arg('write', '');
const TAG = arg('tag', MODE || 'app');
const PICTURES = arg('pictures', '').split(',').filter(Boolean);
const OUTDIR = arg('outdir', 'docs/plans/pictures/hose-3d/18/causes');
const H = 'test-results';
type Tree = { name: string; root: string; off: string; app: string; dark: boolean };
const ALL: Tree[] = [
  {
    name: '150',
    root: `${H}/hose-3d-20261209/app`,
    off: 'refined-app',
    app: 'refined-s169default',
    dark: false,
  },
  {
    name: '155155',
    root: `${H}/hose-3d-20261211/app`,
    off: 'refined-s155off',
    app: 'refined-s169default',
    dark: false,
  },
  {
    name: '156156',
    root: `${H}/hose-3d-20261212/app`,
    off: 'refined-s156off',
    app: 'refined-s169default',
    dark: false,
  },
  {
    name: '159159',
    root: `${H}/hose-3d-20261214/app`,
    off: 'refined-s159off',
    app: 'refined-s169default',
    dark: true,
  },
  {
    name: '160160',
    root: `${H}/hose-3d-20261215/app`,
    off: 'refined-s160off',
    app: 'refined-s169default',
    dark: true,
  },
  {
    name: '162162',
    root: `${H}/hose-3d-20261216/app`,
    off: 'refined-s162off',
    app: 'refined-s169default',
    dark: true,
  },
  {
    name: '166166',
    root: `${H}/hose-3d-20261218/app`,
    off: 'refined-s166off',
    app: 'refined-s169default',
    dark: true,
  },
  // Not in the tuning set: 168168 for 29.0's pictures, 170170 (the new scenes, 29.2).
  {
    name: '168168',
    root: `${H}/hose-3d-20261219/app`,
    off: 'refined-s168off',
    app: 'refined-s169default',
    dark: true,
  },
  {
    name: '170170',
    root: `${H}/hose-3d-20261220/app`,
    off: 'refined-s170off',
    app: 'refined-s170default',
    dark: true,
  },
];
const TREES = ALL.filter((t) =>
  arg('trees', '150,155155,156156,159159,160160,162162,166166').split(',').includes(t.name),
);

const rgba = async (f: string): Promise<Pixels> => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const gray = async (f: string) => {
  const { data } = await sharp(f).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  return new Uint8Array(data);
};
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const lab = (p: Uint8ClampedArray | Uint8Array, i: number) => rgbToLab(p[i * 4], p[i * 4 + 1], p[i * 4 + 2]);
const hexLab = (hex: string) =>
  rgbToLab(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16));
const same = (a: Pixels, b: Pixels) => {
  for (let i = 0; i < a.data.length; i += 4)
    if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2])
      return false;
  return true;
};
const r1 = (v: number) => Math.round(v * 10) / 10;

type Row = {
  id: string;
  tree: string;
  wall: string;
  face: string;
  light: boolean;
  wallL: number;
  pasted: number;
  [k: string]: unknown;
};
const rows: Row[] = [];
let appSame = 0,
  appAll = 0;
mkdirSync(OUTDIR, { recursive: true });
for (const t of TREES) {
  for (const file of readdirSync(join(t.root, t.app)).filter((f) => f.endsWith('.png'))) {
    const id = file.slice(0, -4);
    const dir = join(t.root, 'scenes', id.replace(/-\d+$/, ''));
    const facesFile = join(t.root, `${t.app}-faces`, `${id}.json`);
    if (!existsSync(join(t.root, t.off, file)) || !existsSync(facesFile)) continue;
    const fixtures = (
      JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')) as { scene: { fixtures: FluxFixture[] } }
    ).scene.fixtures;
    const showers = fixtures.filter((f) => f.kind === 'shower');
    if (!showers.some(isPhotoShower)) continue;
    const regions = JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8')) as Omit<RegionMask, 'data'>;
    const layout = (JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as { layout: FluxInputLayout })
      .layout;
    const input = {
      raw: await rgba(join(t.root, 'original', file)),
      shown: await rgba(join(t.root, t.off, file)),
      capture: await rgba(join(dir, 'capture.png')),
      behind: await rgba(join(dir, 'behind.png')),
      mask: {
        ...regions,
        data: await gray(join(dir, 'mask.png')),
        outside: await gray(join(dir, 'mask-outside.png')),
      } as RegionMask,
      layout,
      fixtures,
      frame: (JSON.parse(readFileSync(facesFile, 'utf8')) as { frame: { dx: number; dy: number } }).frame,
    };
    const app = finishHoses({ ...input, mode: 'paste2', trace: true });
    const saved = await rgba(join(t.root, t.app, file));
    appAll++;
    if (same(app.image, saved)) appSame++;
    else console.error(`app differs from saved: ${t.name} ${id}`);
    const cand = MODE ? finishHoses({ ...input, mode: MODE, trace: true }) : undefined;
    if (cand && WRITE) {
      mkdirSync(join(t.root, WRITE), { recursive: true });
      mkdirSync(join(t.root, `${WRITE}-faces`), { recursive: true });
      const { width, height, data } = cand.image;
      await sharp(Buffer.from(data), { raw: { width, height, channels: 4 } })
        .removeAlpha()
        .png()
        .toFile(join(t.root, WRITE, file));
      copyFileSync(facesFile, join(t.root, `${WRITE}-faces`, `${id}.json`));
    }
    const keep = (dir: string, list: number[] | undefined) => {
      mkdirSync(join(t.root, `${dir}-pasted`), { recursive: true });
      writeFileSync(join(t.root, `${dir}-pasted`, `${id}.json`), JSON.stringify(list ?? []));
    };
    if (!MODE) keep(t.app, app.pastedAt);
    if (cand && WRITE) keep(WRITE, cand.pastedAt);
    const pic = (cand ?? app).image;
    const { width: w, height: h } = pic;
    const { dx, dy } = input.frame;
    const render = projectCapture(input.capture, layout, pic).data;
    const design = projectCapture(input.behind, layout, pic).data;
    const under = (i: number) => {
      const x = (i % w) - dx,
        y = ((i / w) | 0) - dy;
      return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1;
    };
    const pastedSet = new Set(app.pastedAt ?? []);
    const G = HOSE_FINISH.grow;
    showers.forEach((s, n) => {
      if (!isPhotoShower(s)) return;
      const wallL = app.walls[n]?.wallL ?? NaN;
      const light = wallL >= HOSE_FINISH.lightWall;
      // The tuning set (22.0): light-wall photo showers of every tree, dark ones of 159159 on.
      if (!light && !t.dark) return;
      const x0 = Math.max(0, Math.floor(s.box[0] * w + dx) - G),
        y0 = Math.max(0, Math.floor(s.box[1] * h + dy) - G),
        x1 = Math.min(w - 1, Math.ceil(s.box[2] * w + dx) + G),
        y1 = Math.min(h - 1, Math.ceil(s.box[3] * h + dy) + G);
      const bw = x1 - x0 + 1,
        bh = y1 - y0 + 1;
      const at = (k: number) => (y0 + ((k / bw) | 0)) * w + x0 + (k % bw);
      const local = new Uint8Array(bw * bh);
      for (let k = 0; k < local.length; k++) {
        const u = under(at(k));
        if (u < 0) continue;
        for (let c = 0; c < 3; c++)
          if (Math.abs(render[u * 4 + c] - design[u * 4 + c]) > HOSE_FINISH.differ) local[k] = 1;
      }
      const isLocal = (lx: number, ly: number) =>
        lx >= 0 && ly >= 0 && lx < bw && ly < bh && local[ly * bw + lx] === 1;
      const rim = new Uint8Array(bw * bh);
      for (let k = 0; k < local.length; k++) {
        if (!local[k]) continue;
        const lx = k % bw,
          ly = (k / bw) | 0;
        if (!isLocal(lx + 1, ly) || !isLocal(lx - 1, ly) || !isLocal(lx, ly + 1) || !isLocal(lx, ly - 1))
          rim[k] = 1;
      }
      const P = new Uint8Array(bw * bh);
      for (let k = 0; k < P.length; k++) if (pastedSet.has(at(k))) P[k] = 1;
      const pasted = P.reduce((a, v) => a + v, 0);
      const m = /photo-([a-z]+)-(back|left|right)-/.exec(id);
      const row: Row = {
        id: `${t.name}/${id}${showers.filter(isPhotoShower).length > 1 ? `#${n}` : ''}`,
        tree: t.name,
        wall: m?.[1] ?? '?',
        face: s.face ?? m?.[2] ?? '?',
        light,
        wallL,
        pasted,
      };
      if (pasted) {
        const Lp = new Float32Array(bw * bh),
          Lr = new Float32Array(bw * bh).fill(NaN),
          La = new Float32Array(bw * bh);
        for (let k = 0; k < P.length; k++) {
          const i = at(k);
          Lp[k] = lab(pic.data, i)[0];
          La[k] = lab(input.raw.data, i)[0];
          const u = under(i);
          if (u >= 0) Lr[k] = lab(render, u)[0];
        }
        // grain and edge
        const g = { core: [0, 0], rim: [0, 0], render: [0, 0], raw: [0, 0], edge: [0, 0] };
        for (let k = 0; k < P.length; k++) {
          const lx = k % bw,
            ly = (k / bw) | 0;
          for (const q of [lx + 1 < bw ? k + 1 : -1, ly + 1 < bh ? k + bw : -1]) {
            if (q < 0) continue;
            if (P[k] && P[q]) {
              const d = Math.abs(Lp[k] - Lp[q]);
              const key = rim[k] || rim[q] ? 'rim' : 'core';
              g[key][0] += d;
              g[key][1]++;
              if (!Number.isNaN(Lr[k]) && !Number.isNaN(Lr[q])) {
                g.render[0] += Math.abs(Lr[k] - Lr[q]);
                g.render[1]++;
              }
              g.raw[0] += Math.abs(La[k] - La[q]);
              g.raw[1]++;
            } else if (P[k] !== P[q]) {
              g.edge[0] += Math.abs(Lp[k] - Lp[q]);
              g.edge[1]++;
            }
          }
        }
        const mean = (v: number[]) => (v[1] ? r1(v[0] / v[1]) : null);
        const all = [g.core[0] + g.rim[0], g.core[1] + g.rim[1]];
        Object.assign(row, {
          grain: mean(all),
          grainPairs: all[1],
          grainCore: mean(g.core),
          grainRim: mean(g.rim),
          grainRender: mean(g.render),
          grainRaw: mean(g.raw),
          edge: mean(g.edge),
          edgePairs: g.edge[1],
          rimShare: r1((100 * P.reduce((a, v, k) => a + (v && rim[k] ? 1 : 0), 0)) / pasted) / 100,
        });
        // dark spots
        const spot = new Uint8Array(bw * bh),
          own = new Uint8Array(bw * bh);
        for (let k = 0; k < P.length; k++) {
          if (!P[k]) continue;
          const lx = k % bw,
            ly = (k / bw) | 0;
          const vp: number[] = [],
            vr: number[] = [];
          for (let ty = Math.max(0, ly - 2); ty <= Math.min(bh - 1, ly + 2); ty++)
            for (let tx = Math.max(0, lx - 2); tx <= Math.min(bw - 1, lx + 2); tx++) {
              const q = ty * bw + tx;
              if (q === k || !P[q]) continue;
              vp.push(Lp[q]);
              if (!Number.isNaN(Lr[q])) vr.push(Lr[q]);
            }
          if (vp.length < 4) continue;
          if (Lp[k] < median(vp) - 15) {
            spot[k] = 1;
            if (vr.length >= 4 && Lr[k] < median(vr) - 15) own[k] = 1;
          }
        }
        let spotPx = 0,
          spotOwn = 0,
          spotPieces = 0;
        const seen = new Uint8Array(bw * bh);
        for (let s0 = 0; s0 < spot.length; s0++) {
          if (!spot[s0] || seen[s0]) continue;
          const piece = [s0];
          seen[s0] = 1;
          for (let j = 0; j < piece.length; j++) {
            const px = piece[j] % bw,
              py = (piece[j] / bw) | 0;
            for (let ty = Math.max(0, py - 1); ty <= Math.min(bh - 1, py + 1); ty++)
              for (let tx = Math.max(0, px - 1); tx <= Math.min(bw - 1, px + 1); tx++) {
                const q = ty * bw + tx;
                if (spot[q] && !seen[q]) {
                  seen[q] = 1;
                  piece.push(q);
                }
              }
          }
          if (piece.length > 4) continue;
          spotPieces++;
          spotPx += piece.length;
          spotOwn += piece.filter((q) => own[q]).length;
          for (const q of piece) spot[q] = 2;
        }
        Object.assign(row, { spotPx, spotOwn, spotPieces });
        // colour
        const as: number[] = [],
          bs: number[] = [],
          shifts: number[] = [];
        for (let k = 0; k < P.length; k++) {
          if (!P[k] || rim[k]) continue;
          const [L, a, b] = lab(pic.data, at(k));
          as.push(a);
          bs.push(b);
          if (!Number.isNaN(Lr[k])) shifts.push(L - Lr[k]);
        }
        // the wall around the box, 3–10 px out: render and refined (off-hose) a*, b*
        const ra: number[] = [],
          rb: number[] = [],
          fa: number[] = [],
          fb: number[] = [];
        for (let y = Math.max(0, y0 - 10); y <= Math.min(h - 1, y1 + 10); y++)
          for (let x = Math.max(0, x0 - 10); x <= Math.min(w - 1, x1 + 10); x++) {
            if (Math.max(x0 - x, x - x1, y0 - y, y - y1) < 3) continue;
            const i = y * w + x;
            const u = under(i);
            if (u < 0) continue;
            const [, a1, b1] = lab(render, u);
            const [, a2, b2] = lab(pic.data, i);
            ra.push(a1);
            rb.push(b1);
            fa.push(a2);
            fb.push(b2);
          }
        // the model's colour where it drew over the pasted core: raw L* more than 10 off the raw wall around
        // the box (3–10 px out, median)
        const rawWall: number[] = [];
        for (let y = Math.max(0, y0 - 10); y <= Math.min(h - 1, y1 + 10); y++)
          for (let x = Math.max(0, x0 - 10); x <= Math.min(w - 1, x1 + 10); x++)
            if (Math.max(x0 - x, x - x1, y0 - y, y - y1) >= 3)
              rawWall.push(lab(input.raw.data, y * w + x)[0]);
        const rawWallL = median(rawWall);
        const aiA: number[] = [],
          aiB: number[] = [],
          pa: number[] = [],
          pb: number[] = [];
        for (let k = 0; k < P.length; k++) {
          if (!P[k] || rim[k] || Math.abs(La[k] - rawWallL) <= 10) continue;
          const [, a1, b1] = lab(input.raw.data, at(k));
          const [, a2, b2] = lab(pic.data, at(k));
          aiA.push(a1);
          aiB.push(b1);
          pa.push(a2);
          pb.push(b2);
        }
        const reg = hexLab(s.color ?? '#808080');
        if (aiA.length >= 8)
          Object.assign(row, {
            ai: [r1(median(aiA)), r1(median(aiB))],
            aiN: aiA.length,
            dCai: r1(Math.hypot(median(pa) - median(aiA), median(pb) - median(aiB))),
          });
        Object.assign(row, {
          a: r1(median(as)),
          b: r1(median(bs)),
          lightShift: r1(median(shifts)),
          renderWall: [r1(median(ra)), r1(median(rb))],
          refinedWall: [r1(median(fa)), r1(median(fb))],
          registered: [r1(reg[1]), r1(reg[2])],
        });
        if (PICTURES.includes(id) || PICTURES.includes('all'))
          void picture(t, id, n, input, app, pic, P, rim, spot, x0, y0, bw, bh);
      }
      rows.push(row);
    });
  }
}
// ΔC against the app's front-wall pastes of the same wall colour (fixed from --ref, made from the app run).
const REF = arg('ref', 'test-results/hose-3d-20261208/specks-170-ref.json');
let ref: Record<string, [number, number]>;
if (!MODE) {
  const byWall: Record<string, { a: number[]; b: number[] }> = {};
  for (const r of rows)
    if (r.face === 'back' && r.pasted && typeof r.a === 'number') {
      const e = (byWall[r.wall] ??= { a: [], b: [] });
      e.a.push(r.a);
      e.b.push(r.b as number);
    }
  ref = Object.fromEntries(Object.entries(byWall).map(([k, v]) => [k, [median(v.a), median(v.b)]]));
  writeFileSync(REF, JSON.stringify(ref, null, 1));
} else ref = JSON.parse(readFileSync(REF, 'utf8')) as Record<string, [number, number]>;
for (const r of rows) {
  if (typeof r.a !== 'number') continue;
  const [ra, rb] = ref[r.wall] ?? (r.registered as [number, number]);
  r.refFrom = ref[r.wall] ? 'front' : 'registered';
  r.dC = r1(Math.hypot(r.a - ra, (r.b as number) - rb));
}
const out = `test-results/hose-3d-20261208/specks-170-${TAG}.json`;
writeFileSync(out, JSON.stringify({ appSame: `${appSame}/${appAll}`, rows }, null, 1));
console.log(JSON.stringify({ appSame: `${appSame}/${appAll}`, showers: rows.length, out }));

async function picture(
  t: Tree,
  id: string,
  n: number,
  input: { raw: Pixels; capture: Pixels; layout: FluxInputLayout },
  app: { image: Pixels },
  pic: Pixels,
  P: Uint8Array,
  rim: Uint8Array,
  spot: Uint8Array,
  x0: number,
  y0: number,
  bw: number,
  bh: number,
) {
  const Z = 4;
  const cap = projectCapture(input.capture, input.layout, pic);
  const panels = [cap, input.raw, app.image, ...(MODE ? [pic] : [])];
  const cols = panels.length + 1;
  const W = bw * Z,
    Hh = bh * Z;
  const buf = Buffer.alloc(cols * (W + 6) * Hh * 3, 255);
  const put = (col: number, x: number, y: number, r: number, g: number, b: number) => {
    for (let a = 0; a < Z; a++)
      for (let c = 0; c < Z; c++) {
        const o = ((y * Z + a) * cols * (W + 6) + col * (W + 6) + x * Z + c) * 3;
        buf[o] = r;
        buf[o + 1] = g;
        buf[o + 2] = b;
      }
  };
  const w = pic.width;
  for (let y = 0; y < bh; y++)
    for (let x = 0; x < bw; x++) {
      const i = (y0 + y) * w + x0 + x,
        k = y * bw + x;
      panels.forEach((p, c) => put(c, x, y, p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]));
      const base = pic.data;
      const g = Math.round((base[i * 4] + base[i * 4 + 1] + base[i * 4 + 2]) / 6);
      // marks: pasted green (rim blue), dark spot red
      if (spot[k] === 2) put(cols - 1, x, y, 230, 30, 30);
      else if (P[k] && rim[k]) put(cols - 1, x, y, 40, 90, 230);
      else if (P[k]) put(cols - 1, x, y, 40, 180, 60);
      else put(cols - 1, x, y, g, g, g);
    }
  await sharp(buf, { raw: { width: cols * (W + 6), height: Hh, channels: 3 } })
    .png()
    .toFile(join(OUTDIR, `${t.name}-${id}${n ? `-${n}` : ''}${MODE ? `-${MODE}` : ''}.png`));
}
