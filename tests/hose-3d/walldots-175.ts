/**
 * Step 175 (backlog 43, docs/hose-3d-20261208.md 32.1), no AI call: the wall dots (30.0, `wall-def.ts`) left on
 * the app ('paste3', the hose step re-run from the picture before it, refined-s175off, and checked against the
 * saved app picture refined-s174default) beside light-wall photo showers, front (back wall) and side (left /
 * right wall) apart, on check-174's trees.
 *   for each dark wall dot pixel left on the app, why w3 did not fill it (in this order; w3 re-done here on
 *   'paste2' = the picture before w3, checked against the app's w3 writes):
 *     notWall   w3 does not take it as a wall pixel (the render's shower shown, or within 1 px of a design line by
 *               the hose step's own 7–15 px ring) — "30.0 밖"
 *     few       fewer than 4 of w3's wall pixels within 2 px, to find it (`spotMin`) — "벽 픽셀 4개 못 됨"
 *     notDark   w3 finds it under 15 darker than its wall pixels on the picture before w3 — "그 밖"
 *     big       in a dark piece of more than 6 px (`wallDotMax`) — "점이 6 px 넘음"
 *     fewFill   found, but fewer than 4 wall pixels within 2 px off the dots, to fill it — "벽 픽셀 4개 못 됨"
 *     other     the rest — "그 밖"
 *   real        the render is more than 15 darker there than its own wall pixels around (a real pattern)
 *   npx tsx tests/hose-3d/walldots-175.ts [--cand refined-…] [--tag app] [--pictures id,...] [--outdir …]
 * Output: test-results/hose-3d-20261208/walldots-175-<tag>.json
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { projectCapture, rgbToLab, type Pixels, type RegionMask } from '../../src/lib/ai-export/color';
import type { FluxInputLayout } from '../../src/lib/ai-export/contract';
import { finishHoses, HOSE_FINISH, isPhotoShower, type HoseMode } from '../../src/lib/ai-export/hose-finish';
import type { FluxFixture } from '../../src/lib/ai-export/scene-contract';
import { groups, wallRule } from './wall-def';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const CAND = arg('cand', '');
const MODE = arg('mode', '') as Exclude<HoseMode, 'off'> | '';
const TAG = arg('tag', CAND || MODE || 'app');
const PICTURES = arg('pictures', '').split(',').filter(Boolean);
const OUTDIR = arg('outdir', 'docs/plans/pictures/hose-3d/21/causes');
const S = Number(arg('scale', '4'));
const OFF = arg('off', 'refined-s175off');
const APP = arg('app', 'refined-s174default');
const H = 'test-results';
const TREES = [
  ['155', 'hose-3d-20261208/app'],
  ['155cf', 'hose-3d-20261208/cf'],
  ['150', 'hose-3d-20261209/app'],
  ['153', 'hose-3d-20261210/app'],
  ['155155', 'hose-3d-20261211/app'],
  ['156156', 'hose-3d-20261212/app'],
  ['158158', 'hose-3d-20261213/app'],
  ['159159', 'hose-3d-20261214/app'],
  ['160160', 'hose-3d-20261215/app'],
  ['162162', 'hose-3d-20261216/app'],
  ['164164', 'hose-3d-20261217/app'],
  ['166166', 'hose-3d-20261218/app'],
  ['168168', 'hose-3d-20261219/app'],
  ['170170', 'hose-3d-20261220/app'],
  ['171171', 'hose-3d-20261221/app'],
  ['173173', 'hose-3d-20261222/app'],
  ['175175', 'hose-3d-20261223/app'],
].filter(([name]) => (arg('trees', '') ? arg('trees', '').split(',').includes(name) : true));

const rgba = async (f: string): Promise<Pixels> => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const gray = async (f: string) => {
  const { data } = await sharp(f).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  return new Uint8Array(data);
};
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const samePx = (a: ArrayLike<number>, b: ArrayLike<number>, i: number) =>
  a[i * 4] === b[i * 4] && a[i * 4 + 1] === b[i * 4 + 1] && a[i * 4 + 2] === b[i * 4 + 2];
const same = (a: Pixels, b: Pixels) => {
  for (let i = 0; i < a.width * a.height; i++) if (!samePx(a.data, b.data, i)) return false;
  return true;
};

type Count = Record<string, number>;
const add = (c: Count, k: string, v = 1) => (c[k] = (c[k] ?? 0) + v);
const rows: { id: string; side: boolean; counts: Count }[] = [];
const total: Record<'front' | 'side', Count> = { front: {}, side: {} };
let appSame = 0,
  appAll = 0,
  w3Same = 0,
  w3All = 0;
const sheets: { id: string; px: number; draw: () => Promise<void> }[] = [];
for (const [name, tree] of TREES) {
  const root = join(H, ...tree.split('/'));
  if (!existsSync(join(root, OFF))) continue;
  for (const file of readdirSync(join(root, OFF)).filter((f) => f.endsWith('.png'))) {
    const id = file.slice(0, -4);
    const dir = join(root, 'scenes', id.replace(/-\d+$/, ''));
    const facesFile = join(root, `${APP}-faces`, `${id}.json`);
    if (!existsSync(join(dir, 'grounding.json')) || !existsSync(facesFile)) continue;
    const fixtures = (
      JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')) as { scene: { fixtures: FluxFixture[] } }
    ).scene.fixtures;
    const showers = fixtures.filter((f) => f.kind === 'shower');
    if (!showers.some(isPhotoShower)) continue;
    const regions = JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8')) as Omit<RegionMask, 'data'>;
    const layout = (JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as { layout: FluxInputLayout })
      .layout;
    const input = {
      raw: await rgba(join(root, 'original', file)),
      shown: await rgba(join(root, OFF, file)),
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
    const app = finishHoses({ ...input, mode: 'paste3', trace: true });
    const pre = finishHoses({ ...input, mode: 'paste2' }).image;
    if (existsSync(join(root, APP, file))) {
      appAll++;
      if (same(app.image, await rgba(join(root, APP, file)))) appSame++;
      else console.error(`app differs from saved: ${name} ${id}`);
    }
    const cand = CAND
      ? existsSync(join(root, CAND, file))
        ? await rgba(join(root, CAND, file))
        : undefined
      : MODE
        ? finishHoses({ ...input, mode: MODE }).image
        : undefined;
    const pic = app.image;
    const { width: w, height: h } = pic;
    const { dx, dy } = input.frame;
    const render = projectCapture(input.capture, layout, pic).data;
    const design = projectCapture(input.behind, layout, pic).data;
    const under = (i: number) => {
      const x = (i % w) - dx,
        y = ((i / w) | 0) - dy;
      return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1;
    };
    const Lpx = (p: ArrayLike<number>, i: number) => rgbToLab(p[i * 4], p[i * 4 + 1], p[i * 4 + 2])[0];
    // The hose step's design line: the design more than `line` off its 7–15 px ring (sampled every 3 px).
    const Ldesign = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const u = under(i);
      Ldesign[i] = u < 0 ? NaN : Lpx(design, u);
    }
    const ring = (i: number) => {
      const x = i % w,
        y = (i / w) | 0;
      const v: number[] = [];
      for (let ty = -15; ty <= 15; ty += 3)
        for (let tx = -15; tx <= 15; tx += 3) {
          if (Math.max(Math.abs(tx), Math.abs(ty)) < 7) continue;
          const nx = x + tx,
            ny = y + ty;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h && !Number.isNaN(Ldesign[ny * w + nx]))
            v.push(Ldesign[ny * w + nx]);
        }
      return median(v);
    };
    const pasted = new Set(app.pastedAt ?? []);
    const G = HOSE_FINISH.grow;
    for (const [n, s] of showers.entries()) {
      if (!isPhotoShower(s)) continue;
      const wallL = app.walls[n]?.wallL ?? NaN;
      if (!(wallL >= HOSE_FINISH.lightWall)) continue;
      const side = s.face !== 'back';
      const x0 = Math.max(0, Math.floor(s.box[0] * w + dx) - G),
        y0 = Math.max(0, Math.floor(s.box[1] * h + dy) - G),
        x1 = Math.min(w - 1, Math.ceil(s.box[2] * w + dx) + G),
        y1 = Math.min(h - 1, Math.ceil(s.box[3] * h + dy) + G);
      const bw = x1 - x0 + 1,
        bh = y1 - y0 + 1;
      const g = (k: number) => (y0 + ((k / bw) | 0)) * w + x0 + (k % bw);
      const N = bw * bh;
      const Lr = new Float32Array(N).fill(NaN),
        Ld = new Float32Array(N).fill(NaN),
        La = new Float32Array(N),
        Lp = new Float32Array(N),
        Lc = new Float32Array(N),
        P = new Uint8Array(N),
        strong = new Uint8Array(N),
        lineHose = new Uint8Array(N);
      for (let k = 0; k < N; k++) {
        const i = g(k);
        La[k] = Lpx(pic.data, i);
        Lp[k] = Lpx(pre.data, i);
        Lc[k] = cand ? Lpx(cand.data, i) : La[k];
        if (pasted.has(i)) P[k] = 1;
        const u = under(i);
        if (u >= 0) {
          Lr[k] = Lpx(render, u);
          Ld[k] = Lpx(design, u);
          let local = false;
          for (let c = 0; c < 3; c++)
            if (Math.abs(render[u * 4 + c] - design[u * 4 + c]) > HOSE_FINISH.differ) local = true;
          if (local && Math.abs(Lr[k] - Ld[k]) > HOSE_FINISH.drawn) strong[k] = 1;
        }
        if (!Number.isNaN(Ldesign[i]) && Math.abs(Ldesign[i] - ring(i)) > HOSE_FINISH.line) lineHose[k] = 1;
      }
      // 30.0's design line: the design more than `line` off the median of its 5 × 5 around.
      const line = new Uint8Array(N);
      for (let k = 0; k < N; k++) {
        if (Number.isNaN(Ld[k])) continue;
        const x = k % bw,
          y = (k / bw) | 0;
        const v: number[] = [];
        for (let ty = Math.max(0, y - 2); ty <= Math.min(bh - 1, y + 2); ty++)
          for (let tx = Math.max(0, x - 2); tx <= Math.min(bw - 1, x + 2); tx++) {
            const q = ty * bw + tx;
            if (q !== k && !Number.isNaN(Ld[q])) v.push(Ld[q]);
          }
        if (v.length && Math.abs(Ld[k] - median(v)) > HOSE_FINISH.line) line[k] = 1;
      }
      const rule = wallRule(bw, bh);
      const wall = rule.wallOf(P, strong, line);
      const dots = rule.dotsOf(La, wall).dot;
      const dotsC = cand ? rule.dotsOf(Lc, rule.wallOf(P, strong, line)).dot : undefined;
      // w3 again on the picture before it: its wall pixels, found dark pixels, pieces and fills.
      const w3wall = rule.wallOf(P, strong, lineHose);
      const R = HOSE_FINISH.spotReach;
      const near = (k: number, skip?: Uint8Array) => {
        const x = k % bw,
          y = (k / bw) | 0;
        const v: number[] = [];
        for (let ty = Math.max(0, y - R); ty <= Math.min(bh - 1, y + R); ty++)
          for (let tx = Math.max(0, x - R); tx <= Math.min(bw - 1, x + R); tx++) {
            const q = ty * bw + tx;
            if (q !== k && w3wall[q] && !skip?.[q]) v.push(q);
          }
        return v;
      };
      const dark = new Uint8Array(N);
      for (let k = 0; k < N; k++) {
        if (!w3wall[k]) continue;
        const v = near(k);
        if (v.length >= HOSE_FINISH.spotMin && Lp[k] < median(v.map((q) => Lp[q])) - HOSE_FINISH.spotL)
          dark[k] = 1;
      }
      const pieceOf = new Int32Array(N);
      const found = new Uint8Array(N);
      for (const piece of groups(dark, bw, bh)) {
        for (const k of piece) pieceOf[k] = piece.length;
        if (piece.length <= HOSE_FINISH.wallDotMax) for (const k of piece) found[k] = 1;
      }
      const writes = new Uint8Array(N);
      for (let k = 0; k < N; k++) if (found[k] && near(k, found).length >= HOSE_FINISH.spotMin) writes[k] = 1;
      // The replica against the app's own w3 writes (paste3 ≠ paste2).
      let agree = true;
      for (let k = 0; k < N; k++) if (writes[k] !== (samePx(pic.data, pre.data, g(k)) ? 0 : 1)) agree = false;
      w3All++;
      if (agree) w3Same++;
      const c: Count = { pictures: 1 };
      const marks = new Uint8Array(N);
      let left = 0;
      for (let k = 0; k < N; k++) {
        if (dots[k] !== 1) continue;
        left++;
        marks[k] = 1;
        const why = !w3wall[k]
          ? 'notWall'
          : near(k).length < HOSE_FINISH.spotMin
            ? 'few'
            : !dark[k]
              ? 'notDark'
              : pieceOf[k] > HOSE_FINISH.wallDotMax
                ? 'big'
                : !writes[k]
                  ? 'fewFill'
                  : 'other';
        add(c, `why.${why}`);
        const mr = rule.wallMedian(Lr, wall, k);
        if (!Number.isNaN(mr) && Lr[k] < mr - 15) {
          add(c, 'real');
          marks[k] = 3;
        }
      }
      c.dotPx = left;
      c.dots = groups(
        dots.map((v) => (v === 1 ? 1 : 0)),
        bw,
        bh,
      ).length;
      c.brightPx = dots.reduce((a, v) => a + (v === 2 ? 1 : 0), 0);
      if (cand && dotsC) {
        c.candDotPx = dotsC.reduce((a, v) => a + (v === 1 ? 1 : 0), 0);
        let changed = 0;
        for (let k = 0; k < N; k++) if (!samePx(cand.data, pic.data, g(k))) changed++;
        c.changed = changed;
      }
      rows.push({ id: `${name}/${id}#${n}`, side, counts: c });
      for (const [k, v] of Object.entries(c)) add(total[side ? 'side' : 'front'], k, v);
      if (side || PICTURES.some((p) => id.includes(p)))
        sheets.push({
          id: `${name}-${id}`,
          px: side ? left : -1,
          draw: async () => {
            const px = (p: ArrayLike<number>, i: number) => [p[i * 4], p[i * 4 + 1], p[i * 4 + 2]];
            const crop = (src: (k: number) => number[]) => {
              const data = Buffer.alloc(N * 3);
              for (let k = 0; k < N; k++) data.set(src(k), k * 3);
              return sharp(data, { raw: { width: bw, height: bh, channels: 3 } })
                .resize(bw * S, bh * S, { kernel: 'nearest' })
                .png()
                .toBuffer();
            };
            const tiles = await Promise.all([
              crop((k) => px(pic.data, g(k))),
              crop((k) => {
                const u = under(g(k));
                return u < 0 ? [255, 255, 255] : px(render, u);
              }),
              crop((k) => {
                if (marks[k] === 1) return [255, 30, 30];
                if (marks[k] === 3) return [170, 0, 220];
                const [r, gg, b] = px(pic.data, g(k));
                return w3wall[k] ? [(r + 255) / 2, (gg + 255) / 2, (b + 255) / 2] : [150, 190, 150];
              }),
            ]);
            const W = Math.max(bw * S * 3 + 20, 900);
            const caption = `${name}/${id} ×${S} — 앱 | 3D 입력 | 점 표시 (빨강 남은 검은 벽 점 · 보라 렌더에도 있는 점 · 초록 w3 벽 아님) · 남은 점 ${left} px`;
            const label = Buffer.from(
              `<svg width="${W}" height="30" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><text x="6" y="20" font-size="14" font-family="Malgun Gothic, sans-serif">${caption}</text></svg>`,
            );
            mkdirSync(OUTDIR, { recursive: true });
            await sharp({ create: { width: W, height: bh * S + 36, channels: 3, background: '#ffffff' } })
              .composite([
                { input: label, left: 0, top: 0 },
                ...tiles.map((tile, nn) => ({ input: tile, left: nn * (bw * S + 10), top: 34 })),
              ])
              .png()
              .toFile(join(OUTDIR, `${name}-${id}-${TAG}.png`));
          },
        });
    }
  }
}
// The three side-wall pictures with the most dot px left (and --pictures).
const pick = [
  ...sheets
    .filter((s) => s.px > 0)
    .sort((a, b) => b.px - a.px)
    .slice(0, 3),
  ...sheets.filter((s) => PICTURES.some((p) => s.id.includes(p))),
];
if (!CAND && !MODE) for (const s of pick) await s.draw();
const out = `test-results/hose-3d-20261208/walldots-175-${TAG}.json`;
writeFileSync(
  out,
  JSON.stringify({ appSame: `${appSame}/${appAll}`, w3Replica: `${w3Same}/${w3All}`, total, rows }, null, 1),
);
console.log(
  JSON.stringify({
    appSame: `${appSame}/${appAll}`,
    w3Replica: `${w3Same}/${w3All}`,
    total,
    drawn: pick.map((s) => s.id),
    out,
  }),
);
