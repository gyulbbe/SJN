/* eslint-disable @typescript-eslint/ban-ts-comment */
// @ts-nocheck: its switches (paste3-light / -dark / -g1 / -g2) are not in this branch's app code.
/**
 * task/grey-rule 205b3fc에서만 돎(시트 21 불통과 스위치가 이 가지에는 없음).
 * Step 176 (backlog 32, docs/hose-3d-20261208.md 33.1), no AI call: the showers whose wall around (the hose
 * step's `wallL`, the design's lit wall 3–10 px around the box + 8) lies in `greyFrom`–`greyTo` (45–65), on the
 * hose step re-run from the picture before it (refined-s175off; 176176: refined-s176off) for the app ('paste3',
 * checked against the saved app picture) and the switches `paste3-light`, `-dark`, `-g1`, `-g2`; g3 (for the
 * comparison) takes per shower the forced rule with the larger shown share.
 * Per shower (written before the candidates' results, 33.1):
 *   rule      light / dark wall rule taken (wallL ≥ 55; g1 the median of every wall pixel of the picture when all
 *             walls are one colour; g2 the wall colour's own L* ≥ 55)
 *   share     the render shower's thin part core (photo and standard: capture ≠ behind in the box + 8, thinPart,
 *             its 1 px rim off, render contrast ≥ photoFlat to its 7–15 px ring) the picture keeps at least
 *             photoKeep of, the same way (20.1)
 *   dots      wall dots px, dark and bright (30.0, wall-def.ts, on the pasted pixels of that mode)
 *   rim       two-rim px (15.0): 1–3 px off the render shower, off the design's lines by 1 px, more than
 *             L* 10 off its ring
 *   blotch    against the app: a changed pixel more than 1 px off the render shower whose L* − design L* is
 *             more than 6 off the median of the unchanged wall pixels 2–8 px around (at least 8), or within
 *             1 px whose contrast to its ring is more than 6 off the render's (20.1); less the fixed render
 *             defects on the pasted pixels (38, spot-def.ts fixedDefect)
 *   changed   px changed against the app; outside every shower box + 8 (must be 0)
 *   npx tsx tests/hose-3d/grey-176.ts [--trees …] [--pictures id,...] [--outdir …] [--tag app]
 * Output: test-results/hose-3d-20261208/grey-176-<tag>.json
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { projectCapture, rgbToLab, type Pixels, type RegionMask } from '../../src/lib/ai-export/color';
import type { FluxInputLayout } from '../../src/lib/ai-export/contract';
import { finishHoses, HOSE_FINISH, isPhotoShower, thinPart } from '../../src/lib/ai-export/hose-finish';
import type { FluxFixture, FluxSurface } from '../../src/lib/ai-export/scene-contract';
import { spotRule } from './spot-def';
import { wallRule } from './wall-def';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const TAG = arg('tag', 'app');
const PICTURES = arg('pictures', '').split(',').filter(Boolean);
const OUTDIR = arg('outdir', 'docs/plans/pictures/hose-3d/21/causes');
const S = Number(arg('scale', '4'));
const H = 'test-results';
// [name, tree, before the hose step, the saved app, its frames]
const TREES: [string, string, string, string, string][] = [
  ...[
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
  ].map(
    ([name, tree]) =>
      [name, tree, 'refined-s175off', 'refined-s174default', 'refined-s174default-faces'] as [
        string,
        string,
        string,
        string,
        string,
      ],
  ),
  ['176176', 'hose-3d-20261224/app', 'refined-s176off', 'refined-s176app', 'refined-s176app-faces'],
];
const ONLY = arg('trees', '').split(',').filter(Boolean);
const MODES = ['paste3-light', 'paste3-dark', 'paste3-g1', 'paste3-g2'] as const;
type Mode = 'app' | (typeof MODES)[number];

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
const Lpx = (p: ArrayLike<number>, i: number) => rgbToLab(p[i * 4], p[i * 4 + 1], p[i * 4 + 2])[0];
const hexL = (hex: string) =>
  rgbToLab(parseInt(hex.slice(1, 3), 16), parseInt(hex.slice(3, 5), 16), parseInt(hex.slice(5, 7), 16))[0];

type Row = {
  id: string;
  shower: number;
  photo: boolean;
  face: string;
  u?: number;
  wallL: number;
  surface?: string;
  baseL?: number;
  oneColour: boolean;
  rule: Record<string, 'light' | 'dark'>;
  m: Record<
    string,
    { share: number; core: number; dots: number; rim: number; blotch?: number; changed?: number }
  >;
};
const rows: Row[] = [];
const totals = {
  appSame: 0,
  appAll: 0,
  outsideBox: {} as Record<string, number>,
  nonZoneChanged: {} as Record<string, number>,
};
const draws: (() => Promise<void>)[] = [];
for (const [name, tree, off, appDir, faces] of TREES) {
  if (ONLY.length && !ONLY.includes(name)) continue;
  const root = join(H, ...tree.split('/'));
  if (!existsSync(join(root, off))) continue;
  for (const file of readdirSync(join(root, off)).filter((f) => f.endsWith('.png'))) {
    const id = file.slice(0, -4);
    const sceneName = id.replace(/-\d+$/, '');
    const dir = join(root, 'scenes', sceneName);
    const facesFile = join(root, faces, `${id}.json`);
    if (!existsSync(join(dir, 'grounding.json')) || !existsSync(facesFile)) continue;
    const scene = (
      JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')) as {
        scene: { fixtures: FluxFixture[]; surfaces: FluxSurface[] };
      }
    ).scene;
    const fixtures = scene.fixtures;
    const showers = fixtures.filter((f) => f.kind === 'shower');
    if (!showers.length) continue;
    const spec = existsSync(join(dir, 'spec.json'))
      ? (JSON.parse(readFileSync(join(dir, 'spec.json'), 'utf8')) as {
          products?: { face: string; u: number }[];
          standard?: { kind: string; face: string; u: number }[];
        })
      : {};
    const regions = JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8')) as Omit<RegionMask, 'data'>;
    const layout = (JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as { layout: FluxInputLayout })
      .layout;
    const input = {
      raw: await rgba(join(root, 'original', file)),
      shown: await rgba(join(root, off, file)),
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
      surfaces: scene.surfaces,
    };
    const runs: Partial<Record<Mode, ReturnType<typeof finishHoses>>> = {
      app: finishHoses({ ...input, mode: 'paste3', trace: true }),
    };
    const app = runs.app!;
    if (existsSync(join(root, appDir, file))) {
      totals.appAll++;
      const saved = await rgba(join(root, appDir, file));
      let same = true;
      for (let i = 0; i < saved.width * saved.height && same; i++)
        if (!samePx(saved.data, app.image.data, i)) same = false;
      if (same) totals.appSame++;
      else console.error(`app differs from saved: ${name} ${id}`);
    }
    for (const mode of MODES) runs[mode] = finishHoses({ ...input, mode, trace: true });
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
    // The picture's wall material read as the hose step reads it (g1, g2).
    const walls = scene.surfaces.filter((s) =>
      s.faces.some((f) => f === 'back' || f === 'left' || f === 'right'),
    );
    const G = HOSE_FINISH.grow;
    const inAnyBox = new Uint8Array(w * h);
    const zoneBox = new Uint8Array(w * h);
    for (const [n, s] of showers.entries()) {
      const x0 = Math.max(0, Math.floor(s.box[0] * w + dx) - G),
        y0 = Math.max(0, Math.floor(s.box[1] * h + dy) - G),
        x1 = Math.min(w - 1, Math.ceil(s.box[2] * w + dx) + G),
        y1 = Math.min(h - 1, Math.ceil(s.box[3] * h + dy) + G);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) inAnyBox[y * w + x] = 1;
      const wallL = app.walls[n]?.wallL ?? NaN;
      if (!(wallL >= HOSE_FINISH.greyFrom && wallL <= HOSE_FINISH.greyTo)) continue;
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) zoneBox[y * w + x] = 1;
      const surface = walls.find((o) => !o.box && o.faces.includes(s.face));
      const baseL = surface ? hexL(surface.color) : NaN;
      const oneColour = surface && !walls.some((o) => o.color.toLowerCase() !== surface.color.toLowerCase());
      const placed = [
        ...(spec.products ?? []),
        ...(spec.standard ?? []).filter((p) => p.kind === 'shower'),
      ].find((p) => p.face === s.face);
      // A margin for the 15 px ring.
      const M = 20;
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
      const Lrend = new Float32Array(BW * BH).fill(NaN),
        Ldes = new Float32Array(BW * BH).fill(NaN);
      const local = new Uint8Array(BW * BH),
        strong = new Uint8Array(BW * BH);
      for (let k = 0; k < local.length; k++) {
        const u = under(g(k));
        if (u < 0) continue;
        Lrend[k] = Lpx(render, u);
        Ldes[k] = Lpx(design, u);
        let part = false;
        for (let c = 0; c < 3; c++)
          if (Math.abs(render[u * 4 + c] - design[u * 4 + c]) > HOSE_FINISH.differ) part = true;
        if (part && inBox(k)) local[k] = 1;
        if (part && Math.abs(Lrend[k] - Ldes[k]) > HOSE_FINISH.drawn) strong[k] = 1;
      }
      const thin = thinPart(local, BW, BH);
      const ringOf = (L: Float32Array) => {
        const cache = new Float32Array(L.length).fill(NaN);
        return (k: number) => {
          if (!Number.isNaN(cache[k])) return cache[k];
          const x = k % BW,
            y = (k / BW) | 0;
          const v: number[] = [];
          for (let ty = -15; ty <= 15; ty += 3)
            for (let tx = -15; tx <= 15; tx += 3) {
              if (Math.max(Math.abs(tx), Math.abs(ty)) < 7) continue;
              const nx = x + tx,
                ny = y + ty;
              if (nx >= 0 && ny >= 0 && nx < BW && ny < BH && !Number.isNaN(L[ny * BW + nx]))
                v.push(L[ny * BW + nx]);
            }
          return (cache[k] = median(v));
        };
      };
      const ringRend = ringOf(Lrend),
        ringDes = ringOf(Ldes);
      const contrast = (k: number) => Lrend[k] - ringRend(k);
      const lineAt = (k: number) =>
        !Number.isNaN(Ldes[k]) && Math.abs(Ldes[k] - ringDes(k)) > HOSE_FINISH.line;
      const lineNear = new Uint8Array(BW * BH);
      for (let k = 0; k < lineNear.length; k++) {
        if (!lineAt(k)) continue;
        const x = k % BW,
          y = (k / BW) | 0;
        for (let ty = Math.max(0, y - 1); ty <= Math.min(BH - 1, y + 1); ty++)
          for (let tx = Math.max(0, x - 1); tx <= Math.min(BW - 1, x + 1); tx++) lineNear[ty * BW + tx] = 1;
      }
      // 30.0's line (5 × 5 median), as wall-def.ts.
      const line5 = new Uint8Array(BW * BH);
      for (let k = 0; k < line5.length; k++) {
        if (Number.isNaN(Ldes[k])) continue;
        const x = k % BW,
          y = (k / BW) | 0;
        const v: number[] = [];
        for (let ty = Math.max(0, y - 2); ty <= Math.min(BH - 1, y + 2); ty++)
          for (let tx = Math.max(0, x - 2); tx <= Math.min(BW - 1, x + 2); tx++) {
            const q = ty * BW + tx;
            if (q !== k && !Number.isNaN(Ldes[q])) v.push(Ldes[q]);
          }
        if (v.length && Math.abs(Ldes[k] - median(v)) > HOSE_FINISH.line) line5[k] = 1;
      }
      const rim1 = new Uint8Array(BW * BH);
      const dist = new Uint8Array(BW * BH).fill(255);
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
          if (!local[(y + ay) * BW + x + ax]) rim1[k] = 1;
        for (let ty = Math.max(0, y - 3); ty <= Math.min(BH - 1, y + 3); ty++)
          for (let tx = Math.max(0, x - 3); tx <= Math.min(BW - 1, x + 3); tx++) {
            const q = ty * BW + tx;
            dist[q] = Math.min(dist[q], Math.max(Math.abs(tx - x), Math.abs(ty - y)));
          }
      }
      const rule = wallRule(BW, BH);
      const spots = spotRule(BW, BH);
      const row: Row = {
        id: `${name}/${id}`,
        shower: n,
        photo: isPhotoShower(s),
        face: s.face,
        ...(placed ? { u: placed.u } : {}),
        wallL,
        ...(surface ? { surface: surface.color, baseL: Math.round(baseL * 10) / 10 } : {}),
        oneColour: !!oneColour,
        rule: {},
        m: {},
      };
      const appL = new Float32Array(BW * BH);
      for (let k = 0; k < appL.length; k++) appL[k] = Lpx(pic.data, g(k));
      for (const mode of ['app', ...MODES] as Mode[]) {
        const run = runs[mode]!;
        const img = run.image.data;
        // The rule taken: the light-wall rule writes ① (revived) or pastes on a light wall; read it back from
        // the switch's own decision as the hose step makes it.
        const L = new Float32Array(BW * BH);
        for (let k = 0; k < L.length; k++) L[k] = Lpx(img, g(k));
        const ring = ringOf(L);
        let core = 0,
          shown = 0,
          rim = 0;
        for (let k = 0; k < L.length; k++) {
          if (local[k]) {
            if (thin[k] && !rim1[k] && Math.abs(contrast(k)) >= HOSE_FINISH.photoFlat) {
              core++;
              if (Math.sign(contrast(k)) * (L[k] - ring(k)) >= HOSE_FINISH.photoKeep * Math.abs(contrast(k)))
                shown++;
            }
            continue;
          }
          if (!inBox(k) || lineNear[k]) continue;
          if (dist[k] >= 1 && dist[k] <= 3 && Math.abs(L[k] - ring(k)) > HOSE_FINISH.drawn) rim++;
        }
        const P = new Uint8Array(BW * BH);
        const pastedSet = new Set(run.pastedAt ?? []);
        for (let k = 0; k < P.length; k++) if (inBox(k) && pastedSet.has(g(k))) P[k] = 1;
        const inner = new Uint8Array(BW * BH);
        for (let k = 0; k < inner.length; k++) if (inBox(k)) inner[k] = 1;
        const wallPx = rule.wallOf(P, strong, line5).map((v, k) => (v && inner[k] ? 1 : 0));
        const dots = rule.dotsOf(L, wallPx).dot.reduce((a, v) => a + (v ? 1 : 0), 0);
        const entry: Row['m'][string] = { share: core ? shown / core : NaN, core, dots, rim };
        if (mode !== 'app') {
          const Pa = new Uint8Array(BW * BH);
          const pa = new Set(app.pastedAt ?? []);
          for (let k = 0; k < Pa.length; k++) if (inBox(k) && (pa.has(g(k)) || P[k])) Pa[k] = 1;
          const ringApp = ringOf(appL);
          let changed = 0,
            blotch = 0;
          for (let k = 0; k < L.length; k++) {
            if (!inBox(k) || samePx(img, pic.data, g(k))) continue;
            changed++;
            if (spots.fixedDefect(Lrend, L, Pa, k)) continue;
            if (dist[k] > 1 && !local[k]) {
              const x = k % BW,
                y = (k / BW) | 0;
              const offs: number[] = [];
              for (let ty = Math.max(0, y - 8); ty <= Math.min(BH - 1, y + 8); ty++)
                for (let tx = Math.max(0, x - 8); tx <= Math.min(BW - 1, x + 8); tx++) {
                  const q = ty * BW + tx;
                  if (Math.max(Math.abs(tx - x), Math.abs(ty - y)) < 2 || local[q] || lineAt(q)) continue;
                  if (!samePx(img, pic.data, g(q))) continue;
                  if (Math.abs(appL[q] - ringApp(q)) > HOSE_FINISH.drawn) continue;
                  offs.push(L[q] - Ldes[q]);
                }
              if (offs.length >= 8 && Math.abs(L[k] - Ldes[k] - median(offs)) > 6) blotch++;
            } else if (Math.abs(L[k] - ring(k) - contrast(k)) > 6) blotch++;
          }
          entry.changed = changed;
          entry.blotch = blotch;
        }
        row.m[mode] = entry;
      }
      // The rule each took (the hose step's own record).
      row.rule.app = wallL >= HOSE_FINISH.lightWall ? 'light' : 'dark';
      for (const mode of MODES) row.rule[mode] = runs[mode]!.walls[n]?.rule ?? row.rule.app;
      // g3 (comparison): the forced rule with the larger shown share.
      const sl = row.m['paste3-light'].share,
        sd = row.m['paste3-dark'].share;
      // g3 only in 52–58 (33.1), else as the app.
      row.rule.g3 =
        wallL >= 52 && wallL <= 58
          ? (Number.isNaN(sd) ? 0 : sd) > (Number.isNaN(sl) ? 0 : sl)
            ? 'dark'
            : 'light'
          : row.rule.app;
      row.m.g3 =
        row.rule.g3 === row.rule.app
          ? { ...row.m.app, blotch: 0, changed: 0 }
          : row.rule.g3 === 'light'
            ? row.m['paste3-light']
            : row.m['paste3-dark'];
      rows.push(row);
      if (PICTURES.some((p) => id.includes(p)))
        draws.push(async () => {
          const bw = x1 - x0 + 1,
            bh = y1 - y0 + 1;
          const px = (p: ArrayLike<number>, i: number) => [p[i * 4], p[i * 4 + 1], p[i * 4 + 2]];
          const crop = (src: (i: number) => number[]) => {
            const data = Buffer.alloc(bw * bh * 3);
            for (let y = 0; y < bh; y++)
              for (let x = 0; x < bw; x++) data.set(src((y0 + y) * w + x0 + x), (y * bw + x) * 3);
            return sharp(data, { raw: { width: bw, height: bh, channels: 3 } })
              .resize(bw * S, bh * S, { kernel: 'nearest' })
              .png()
              .toBuffer();
          };
          const tiles = await Promise.all([
            crop((i) => {
              const u = under(i);
              return u < 0 ? [255, 255, 255] : px(render, u);
            }),
            crop((i) => px(pic.data, i)),
            crop((i) => px(runs['paste3-light']!.image.data, i)),
            crop((i) => px(runs['paste3-dark']!.image.data, i)),
          ]);
          const W = Math.max(bw * S * 4 + 30, 900);
          const caption = `${name}/${id} ×${S} — 3D 입력 | 지금 앱(${row.rule.app === 'light' ? '밝은' : '어두운'} 벽 규칙, 둘레 L* ${wallL}) | 밝은 벽 강제 | 어두운 벽 강제`;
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
            .toFile(join(OUTDIR, `32-${name}-${id}.png`));
        });
    }
    // Byte checks: outside every shower box + 8 and off the zone showers' boxes, the switches change nothing.
    for (const mode of MODES) {
      const img = runs[mode]!.image.data;
      for (let i = 0; i < w * h; i++) {
        if (samePx(img, pic.data, i)) continue;
        if (!inAnyBox[i]) totals.outsideBox[mode] = (totals.outsideBox[mode] ?? 0) + 1;
        else if (!zoneBox[i]) totals.nonZoneChanged[mode] = (totals.nonZoneChanged[mode] ?? 0) + 1;
      }
    }
  }
}
for (const d of draws) await d();
const sum = (mode: string, key: 'share' | 'core' | 'dots' | 'rim' | 'blotch' | 'changed') =>
  rows.reduce(
    (a, r) => a + (key === 'share' ? (r.m[mode].share || 0) * r.m[mode].core : (r.m[mode][key] ?? 0)),
    0,
  );
const summary: Record<string, unknown> = {};
for (const mode of ['app', ...MODES, 'g3']) {
  const changedRows = rows.filter((r) => mode !== 'app' && (r.m[mode].changed ?? 0) > 0).length;
  const core = sum(mode, 'core');
  summary[mode] = {
    showers: rows.length,
    light: rows.filter((r) => r.rule[mode] === 'light').length,
    shownCore: Math.round(sum(mode, 'share')),
    core,
    share: Math.round((sum(mode, 'share') / Math.max(1, core)) * 1000) / 1000,
    dots: sum(mode, 'dots'),
    rim: sum(mode, 'rim'),
    blotch: sum(mode, 'blotch'),
    changed: sum(mode, 'changed'),
    changedShowers: changedRows,
  };
}
const out = `test-results/hose-3d-20261208/grey-176-${TAG}.json`;
writeFileSync(
  out,
  JSON.stringify({ app: `${totals.appSame}/${totals.appAll}`, totals, summary, rows }, null, 1),
);
console.log(JSON.stringify({ app: `${totals.appSame}/${totals.appAll}`, totals, summary, out }, null, 1));
