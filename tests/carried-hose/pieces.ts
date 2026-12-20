/**
 * Step 173 (backlog 42, docs/carried-hose-20261220.md 1절), no AI call: the "detached pieces" of each saved
 * cut-out, as the app has them just before trimCarried (current-refine.ts: trimBasinTaps → trimProtrusions),
 * from the saved answers (original/), cut-outs (cuts/) and scenes.
 *   detached piece: an 8-connected piece of the cut-out's opaque pixels (alpha ≥ 128) with no pixel within
 *     NEAR px of the render mask of the cut's own fixture (as trimCarried's `mine`).
 *   for each: px, box, thickness (2 × the largest chessboard distance to the piece's edge − 1), mean L* and
 *     chroma of the answer under it, whether it is within NEAR px of any render fixture, its 4-connected
 *     sub-pieces (count, largest), whether today's DETACHED_CARRY takes it off (all / some / none), whether
 *     the cut-out was used (the refine summary's verdicts) and, when a finished picture is given (--final),
 *     its "left" px: the finished picture more than ΔE 6 off the render (the capture, shifted as the refine
 *     shifts it) on the piece's pixels that today's rule keeps.
 *   npx tsx tests/carried-hose/pieces.ts [--trees name,...] [--pictures id,...] [--json out.json]
 * Output: one line per detached piece, then totals; --json writes them all.
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  FIXTURE_REGION,
  framing,
  projectCapture,
  projectMask,
  rgbToLab,
  shiftMask,
  type Pixels,
  type RegionMask,
} from '../../src/lib/ai-export/color';
import type { FluxInputLayout } from '../../src/lib/ai-export/contract';
import { fixtureMask } from '../../src/lib/ai-export/fixture-light';
import { outlineCrops, type Cut } from '../../src/lib/ai-export/fixture-outline';
import {
  DETACHED_CARRY,
  TAP_RISE,
  TAP_THIN,
  trimBasinTaps,
  trimCarried,
  trimProtrusions,
} from '../../src/lib/ai-export/fixture-shape';
import { FLUX_FIXTURE_KINDS, type FluxFixture, type FluxScene } from '../../src/lib/ai-export/scene-contract';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const NEAR = DETACHED_CARRY.near;
const H = 'test-results';
/** [name, tree, finished picture folder (today's app) or '', refine summary json or ''] */
export const TREES: [string, string, string, string][] = [
  ['155', 'hose-3d-20261208/app', 'refined-s172default', 'hose-3d-20261208/refine-app-s172default.json'],
  ['155cf', 'hose-3d-20261208/cf', 'refined-s172default', 'hose-3d-20261208/refine-cf-s172default.json'],
  ['150', 'hose-3d-20261209/app', 'refined-s172default', 'hose-3d-20261209/refine-app-s172default.json'],
  ['153', 'hose-3d-20261210/app', 'refined-s172default', 'hose-3d-20261210/refine-app-s172default.json'],
  ['155155', 'hose-3d-20261211/app', 'refined-s172default', 'hose-3d-20261211/refine-app-s172default.json'],
  ['156156', 'hose-3d-20261212/app', 'refined-s172default', 'hose-3d-20261212/refine-app-s172default.json'],
  ['158158', 'hose-3d-20261213/app', 'refined-s172default', 'hose-3d-20261213/refine-app-s172default.json'],
  ['159159', 'hose-3d-20261214/app', 'refined-s172default', 'hose-3d-20261214/refine-app-s172default.json'],
  ['160160', 'hose-3d-20261215/app', 'refined-s172default', 'hose-3d-20261215/refine-app-s172default.json'],
  ['162162', 'hose-3d-20261216/app', 'refined-s172default', 'hose-3d-20261216/refine-app-s172default.json'],
  ['164164', 'hose-3d-20261217/app', 'refined-s172default', 'hose-3d-20261217/refine-app-s172default.json'],
  ['166166', 'hose-3d-20261218/app', 'refined-s172default', 'hose-3d-20261218/refine-app-s172default.json'],
  ['168168', 'hose-3d-20261219/app', 'refined-s172default', 'hose-3d-20261219/refine-app-s172default.json'],
  ['170170', 'hose-3d-20261220/app', 'refined-s172default', 'hose-3d-20261220/refine-app-s172default.json'],
  ['171171', 'hose-3d-20261221/app', 'refined-s172default', 'hose-3d-20261221/refine-app-s172default.json'],
  // Step 173's new tree (seed 173173, SIDE_TILE_SPECS=hose15), opened after 1–2절 were committed.
  ['173173', 'hose-3d-20261222/app', 'refined-s173app', 'hose-3d-20261222/refine-app-s173app.json'],
  // The trees tests/extra-objects used (11-26): cut-outs and scenes only, no picture of today's app.
  ['eo-local', 'extra-objects-20261126/local/app', '', ''],
  ['eo-big', 'big-fixture-20261124/app', '', ''],
  ['eo-basin', 'basin-shape-20261124/app', '', ''],
  ['eo-side', 'side-tile-ai-20261121/after', '', ''],
  ['eo-colour', 'photo-colour-20261126/cur', '', ''],
  ['eo-olive-cf', 'olive-dark-cf-20261125/cur', '', ''],
  ['eo-depth-cf', 'room-depth-20261123/cf/app', '', ''],
  ['eo-big-cf', 'big-fixture-20261124/cf/app', '', ''],
  ['eo-held-cf', 'cutout-held-20261126/app', '', ''],
];

export async function rgba(file: string): Promise<Pixels> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
}
async function gray(file: string): Promise<Uint8Array> {
  const { data } = await sharp(file).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  return new Uint8Array(data);
}

/** The inputs the refine has for one answer (as tests/side-tile-ai/refine.ts reads them). */
export async function inputs(root: string, file: string) {
  const id = file.slice(0, -4);
  const dir = join(root, 'scenes', id.replace(/-\d+$/, ''));
  const capture = await rgba(join(dir, 'capture.png'));
  const regions = JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8')) as Omit<RegionMask, 'data'>;
  const mask: RegionMask = {
    ...regions,
    data: await gray(join(dir, 'mask.png')),
    outside: await gray(join(dir, 'mask-outside.png')),
  };
  const { layout } = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as {
    layout: FluxInputLayout;
  };
  const { scene } = JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')) as { scene: FluxScene };
  const fixtures: FluxFixture[] = scene.fixtures ?? [];
  const behindRegions = JSON.parse(readFileSync(join(dir, 'regions-behind.json'), 'utf8')) as Omit<
    RegionMask,
    'data'
  >;
  const behindMask: RegionMask = {
    ...behindRegions,
    data: await gray(join(dir, 'mask-behind.png')),
    outside: await gray(join(dir, 'mask-behind-outside.png')),
  };
  const scenery = {
    joints: await rgba(join(dir, 'joints.png')),
    behind: { image: await rgba(join(dir, 'behind.png')), mask: behindMask },
    soft: await rgba(join(dir, 'soft.png')),
  };
  const raw = await rgba(join(root, 'original', file));
  const cuts: Cut[] = [];
  for (const crop of outlineCrops(fixtures, raw)) {
    const path = join(root, 'cuts', `${id}-${crop.fixture}.png`);
    if (!existsSync(path)) continue;
    const cut = await rgba(path);
    const alpha = new Uint8Array(crop.width * crop.height);
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++) {
        const sx = Math.min(cut.width - 1, Math.floor(((x + 0.5) * cut.width) / crop.width)),
          sy = Math.min(cut.height - 1, Math.floor(((y + 0.5) * cut.height) / crop.height));
        alpha[y * crop.width + x] = cut.data[(sy * cut.width + sx) * 4 + 3];
      }
    cuts.push({ ...crop, alpha });
  }
  const size = { width: raw.width, height: raw.height };
  const frame = framing(projectCapture(capture, layout, size), raw);
  const renderMask = frame.aligned
    ? shiftMask(projectMask(mask, layout, size), frame.dx, frame.dy)
    : undefined;
  return { id, capture, mask, layout, fixtures, raw, cuts, frame, renderMask, size, scenery };
}

export type Piece = {
  tree: string;
  id: string;
  fixture: number;
  kind: string;
  used: boolean | null;
  px: number;
  box: [number, number, number, number];
  w: number;
  h: number;
  thick: number;
  L: number;
  C: number;
  nearOther: boolean;
  sub4: number;
  sub4max: number;
  today: 'all' | 'some' | 'none';
  left: number | null;
  pixels: number[];
};

/** The cut-outs as trimCarried gets them, and each detached 8-connected piece (picture indices). */
export function detachedPieces(
  cuts: readonly Cut[],
  renderMask: RegionMask,
  fixtures: readonly FluxFixture[],
) {
  const { width, height } = renderMask;
  const own = fixtureMask(renderMask, fixtures, FLUX_FIXTURE_KINDS).mask.data;
  const chosen = fixtures.filter((f) => f.box && FLUX_FIXTURE_KINDS.includes(f.kind));
  const out: { cut: Cut; pieces: number[][] }[] = [];
  // Any render fixture, grown by NEAR (chessboard).
  const anyNear = grow(
    Uint8Array.from(renderMask.data, (v) => (v === FIXTURE_REGION ? 1 : 0)),
    width,
    height,
    NEAR,
  );
  for (const cut of cuts) {
    const label = chosen.indexOf(fixtures[cut.fixture]) + 1;
    if (!label) continue;
    const mine = grow(
      Uint8Array.from(own, (v, i) => (v === label && renderMask.data[i] === FIXTURE_REGION ? 1 : 0)),
      width,
      height,
      NEAR,
    );
    const seen = new Uint8Array(cut.width * cut.height);
    const pieces: number[][] = [];
    for (let s = 0; s < seen.length; s++) {
      if (seen[s] || cut.alpha[s] < 128) continue;
      const piece: number[] = [];
      const stack = [s];
      seen[s] = 1;
      let touches = false;
      while (stack.length) {
        const k = stack.pop()!;
        const x = k % cut.width,
          y = Math.floor(k / cut.width);
        const i = (cut.top + y) * width + cut.left + x;
        piece.push(i);
        if (mine[i]) touches = true;
        for (let dy = -1; dy <= 1; dy++)
          for (let dx = -1; dx <= 1; dx++) {
            const nx = x + dx,
              ny = y + dy;
            if (nx < 0 || ny < 0 || nx >= cut.width || ny >= cut.height) continue;
            const q = ny * cut.width + nx;
            if (seen[q] || cut.alpha[q] < 128) continue;
            seen[q] = 1;
            stack.push(q);
          }
      }
      if (!touches) pieces.push(piece);
    }
    out.push({ cut, pieces });
  }
  return { out, anyNear };
}

export function grow(m: Uint8Array, width: number, height: number, r: number): Uint8Array {
  let cur = m;
  for (let k = 0; k < r; k++) {
    const next = Uint8Array.from(cur);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        if (cur[y * width + x]) continue;
        let on = 0;
        for (let dy = -1; dy <= 1 && !on; dy++)
          for (let dx = -1; dx <= 1 && !on; dx++) {
            const xx = x + dx,
              yy = y + dy;
            if (xx >= 0 && yy >= 0 && xx < width && yy < height && cur[yy * width + xx]) on = 1;
          }
        next[y * width + x] = on;
      }
    cur = next;
  }
  return cur;
}

/** Thickness: 2 × the largest chessboard distance to a pixel outside the piece − 1. */
export function thickness(piece: readonly number[], width: number): number {
  const set = new Set(piece);
  const dist = new Map<number, number>();
  let front: number[] = [];
  for (const i of piece) {
    let edge = false;
    for (const j of [
      i - 1,
      i + 1,
      i - width,
      i + width,
      i - width - 1,
      i - width + 1,
      i + width - 1,
      i + width + 1,
    ])
      if (!set.has(j)) edge = true;
    if (edge) {
      dist.set(i, 1);
      front.push(i);
    }
  }
  let d = 1;
  while (front.length) {
    const next: number[] = [];
    for (const i of front)
      for (const j of [
        i - 1,
        i + 1,
        i - width,
        i + width,
        i - width - 1,
        i - width + 1,
        i + width - 1,
        i + width + 1,
      ])
        if (set.has(j) && !dist.has(j)) {
          dist.set(j, d + 1);
          next.push(j);
        }
    if (next.length) d++;
    front = next;
  }
  return 2 * d - 1;
}

function sub4(piece: readonly number[], width: number): number[] {
  const set = new Set(piece);
  const seen = new Set<number>();
  const sizes: number[] = [];
  for (const s of piece) {
    if (seen.has(s)) continue;
    let n = 0;
    const stack = [s];
    seen.add(s);
    while (stack.length) {
      const i = stack.pop()!;
      n++;
      for (const j of [i - 1, i + 1, i - width, i + width])
        if (set.has(j) && !seen.has(j) && Math.abs((j % width) - (i % width)) <= 1) {
          seen.add(j);
          stack.push(j);
        }
    }
    sizes.push(n);
  }
  return sizes.sort((a, b) => b - a);
}

async function main() {
  const only = arg('trees', '').split(',').filter(Boolean);
  const pictures = arg('pictures', '').split(',').filter(Boolean);
  // A candidate: its finished pictures (--final refined-<x>) and its verdicts (--verdicts run-<x>.json, run.ts).
  const finalDir = arg('final', '');
  const candidate = arg('verdicts', '')
    ? (JSON.parse(readFileSync(arg('verdicts', ''), 'utf8')) as Record<
        string,
        { verdicts?: { fixture: number; used: boolean }[] }
      >)
    : undefined;
  const all: Piece[] = [];
  let cutsSeen = 0,
    picturesSeen = 0;
  const cutsWith: string[] = [];
  for (const [name, tree, appFinished, summaryFile] of TREES) {
    const finished = finalDir || appFinished;
    if (only.length && !only.includes(name)) continue;
    const root = join(H, ...tree.split('/'));
    if (!existsSync(join(root, 'cuts')) || !existsSync(join(root, 'original'))) {
      console.log(`${name}: no cuts/original, skipped`);
      continue;
    }
    const summary =
      summaryFile && existsSync(join(H, summaryFile))
        ? (JSON.parse(readFileSync(join(H, summaryFile), 'utf8')) as Record<
            string,
            { verdicts?: { fixture: number; used: boolean }[] }
          >)
        : {};
    for (const file of readdirSync(join(root, 'original')).filter((f) => f.endsWith('.png'))) {
      const id = file.slice(0, -4);
      if (pictures.length && !pictures.includes(id)) continue;
      if (!existsSync(join(root, 'scenes', id.replace(/-\d+$/, '')))) continue;
      const inp = await inputs(root, file);
      if (!inp.renderMask) continue;
      picturesSeen++;
      const { renderMask, fixtures, raw, capture, layout, frame, size } = inp;
      const { width } = size;
      const taps = trimBasinTaps({ cuts: inp.cuts, renderMask, fixtures, rise: TAP_RISE, thin: TAP_THIN });
      const pre = trimProtrusions({ cuts: taps.cuts, renderMask, fixtures }).cuts;
      cutsSeen += pre.length;
      const today = trimCarried({
        cuts: pre,
        renderMask,
        fixtures,
        detached: { ...DETACHED_CARRY },
        side: false,
      });
      const { out, anyNear } = detachedPieces(pre, renderMask, fixtures);
      const verdicts = candidate
        ? candidate[`${name}/${id}`]?.verdicts
        : Object.entries(summary).find(([k]) => k.endsWith(`/${id}`))?.[1]?.verdicts;
      const fin =
        finished && existsSync(join(root, finished, file))
          ? await rgba(join(root, finished, file))
          : undefined;
      const render = projectCapture(capture, layout, size);
      for (const { cut, pieces } of out) {
        if (pieces.length) cutsWith.push(`${name}/${id}-${cut.fixture}`);
        const after = today.cuts.find((c) => c.fixture === cut.fixture)!;
        for (const piece of pieces) {
          let off = 0,
            L = 0,
            C = 0,
            left = 0,
            near = false;
          let minX = 1e9,
            maxX = -1,
            minY = 1e9,
            maxY = -1;
          for (const i of piece) {
            const x = i % width,
              y = Math.floor(i / width);
            minX = Math.min(minX, x);
            maxX = Math.max(maxX, x);
            minY = Math.min(minY, y);
            maxY = Math.max(maxY, y);
            if (anyNear[i]) near = true;
            const a = rgbToLab(raw.data[i * 4], raw.data[i * 4 + 1], raw.data[i * 4 + 2]);
            L += a[0];
            C += Math.hypot(a[1], a[2]);
            const k = (y - cut.top) * cut.width + (x - cut.left);
            const kept = after.alpha[k] >= 128;
            if (!kept) off++;
            if (fin && kept) {
              const sx = x - frame.dx,
                sy = y - frame.dy;
              if (sx < 0 || sy < 0 || sx >= width || sy >= size.height) continue;
              const j = sy * width + sx;
              const f = rgbToLab(fin.data[i * 4], fin.data[i * 4 + 1], fin.data[i * 4 + 2]);
              const r = rgbToLab(render.data[j * 4], render.data[j * 4 + 1], render.data[j * 4 + 2]);
              if (Math.hypot(f[0] - r[0], f[1] - r[1], f[2] - r[2]) > 6) left++;
            }
          }
          const s4 = sub4(piece, width);
          all.push({
            tree: name,
            id,
            fixture: cut.fixture,
            kind: fixtures[cut.fixture]?.kind ?? '?',
            used: verdicts ? (verdicts.find((v) => v.fixture === cut.fixture)?.used ?? null) : null,
            px: piece.length,
            box: [minX, minY, maxX, maxY],
            w: maxX - minX + 1,
            h: maxY - minY + 1,
            thick: thickness(piece, width),
            L: Math.round(L / piece.length),
            C: Math.round(C / piece.length),
            nearOther: near,
            sub4: s4.length,
            sub4max: s4[0],
            today: off === piece.length ? 'all' : off ? 'some' : 'none',
            left: fin ? left : null,
            pixels: piece,
          });
        }
      }
    }
  }
  for (const p of all)
    console.log(
      [
        p.tree,
        p.id,
        `f${p.fixture}:${p.kind}`,
        `used=${p.used}`,
        `px=${p.px}`,
        `${p.w}x${p.h}`,
        `thick=${p.thick}`,
        `L=${p.L}`,
        `C=${p.C}`,
        `nearOther=${p.nearOther}`,
        `sub4=${p.sub4}/${p.sub4max}`,
        `today=${p.today}`,
        `left=${p.left}`,
        `at=${p.box.join(',')}`,
      ].join(' '),
    );
  console.log(
    JSON.stringify({
      pictures: picturesSeen,
      cuts: cutsSeen,
      cutsWithDetached: cutsWith.length,
      pieces: all.length,
    }),
  );
  const out = arg('json', '');
  if (out)
    writeFileSync(
      out,
      JSON.stringify(
        all.map((p) => Object.fromEntries(Object.entries(p).filter(([k]) => k !== 'pixels'))),
        null,
        1,
      ),
    );
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('carried-hose/pieces.ts')) await main();
