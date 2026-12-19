/**
 * Step 171 (docs/hose-3d-20261208.md 30절), no AI call: the wall dots (`wall-def.ts`) beside a photo shower — on
 * the app ('paste2', the hose step re-run from the saved inputs as specks-170.ts, checked against the saved app
 * picture) and on a candidate's saved pictures (--cand <dir>, written by specks-170.ts --write).
 *   origin of an app wall dot pixel (in this order):
 *     revived  one of ①'s pixels (`revivedAt`) still showing the model's picture
 *     ai       the model's picture otherwise (the app = the model's pixel)
 *     render   the render is that far off its own wall there too (the same wall pixels)
 *     made     the rest (the refine or the pasting made it)
 *   a candidate's changed pixels off P: `back` (set to the picture before the hose step; a blotch when more than
 *   6 off its wall), `fixed` (an app wall dot brought within 6 of its wall), else a blotch. Their list goes to
 *   <cand>-judged/<id>.json, which tap-162.ts --judged leaves out of its blotches.
 *   npx tsx tests/hose-3d/walldots-171.ts [--cand refined-s171w1] [--tag app] [--trees 150,...]
 *     [--pictures id,...] [--outdir docs/plans/pictures/hose-3d/19/causes] [--scale 6]
 * Output: test-results/hose-3d-20261208/walldots-171-<tag>.json
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { projectCapture, rgbToLab, type Pixels, type RegionMask } from '../../src/lib/ai-export/color';
import type { FluxInputLayout } from '../../src/lib/ai-export/contract';
import { finishHoses, HOSE_FINISH, isPhotoShower } from '../../src/lib/ai-export/hose-finish';
import type { FluxFixture } from '../../src/lib/ai-export/scene-contract';
import { wallRule } from './wall-def';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const CAND = arg('cand', '');
const TAG = arg('tag', CAND || 'app');
const PICTURES = arg('pictures', '').split(',').filter(Boolean);
const OUTDIR = arg('outdir', 'docs/plans/pictures/hose-3d/19/causes');
const S = Number(arg('scale', '6'));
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
  {
    name: '171171',
    root: `${H}/hose-3d-20261221/app`,
    off: 'refined-s171off',
    app: 'refined-s171default',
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
const same = (a: Pixels, b: Pixels) => {
  for (let i = 0; i < a.data.length; i += 4)
    if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2])
      return false;
  return true;
};
const samePx = (a: ArrayLike<number>, b: ArrayLike<number>, i: number) =>
  a[i * 4] === b[i * 4] && a[i * 4 + 1] === b[i * 4 + 1] && a[i * 4 + 2] === b[i * 4 + 2];

type Count = Record<string, number>;
const add = (c: Count, k: string, v = 1) => (c[k] = (c[k] ?? 0) + v);
const rows: { id: string; light: boolean; counts: Count }[] = [];
const total: Record<'light' | 'dark', Count> = { light: {}, dark: {} };
let appSame = 0,
  appAll = 0;
mkdirSync(OUTDIR, { recursive: true });
for (const t of TREES) {
  if (!existsSync(join(t.root, t.app))) continue;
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
    const candFile = CAND ? join(t.root, CAND, file) : '';
    const cand = CAND && existsSync(candFile) ? await rgba(candFile) : undefined;
    const candPasted =
      cand && existsSync(join(t.root, `${CAND}-pasted`, `${id}.json`))
        ? (JSON.parse(readFileSync(join(t.root, `${CAND}-pasted`, `${id}.json`), 'utf8')) as number[])
        : app.pastedAt;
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
    const appSet = new Set(app.pastedAt ?? []);
    const candSet = new Set(candPasted ?? []);
    const revSet = new Set(app.revivedAt ?? []);
    const judged: number[] = [];
    const G = HOSE_FINISH.grow;
    const inAnyBox = new Uint8Array(w * h);
    for (const [n, s] of showers.entries()) {
      const x0 = Math.max(0, Math.floor(s.box[0] * w + dx) - G),
        y0 = Math.max(0, Math.floor(s.box[1] * h + dy) - G),
        x1 = Math.min(w - 1, Math.ceil(s.box[2] * w + dx) + G),
        y1 = Math.min(h - 1, Math.ceil(s.box[3] * h + dy) + G);
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) inAnyBox[y * w + x] = 1;
      if (!isPhotoShower(s)) continue;
      const wallL = app.walls[n]?.wallL ?? NaN;
      const light = wallL >= HOSE_FINISH.lightWall;
      if (!light && !t.dark) continue;
      const bw = x1 - x0 + 1,
        bh = y1 - y0 + 1;
      const g = (k: number) => (y0 + ((k / bw) | 0)) * w + x0 + (k % bw);
      const N = bw * bh;
      const Lr = new Float32Array(N).fill(NaN),
        Ld = new Float32Array(N).fill(NaN),
        La = new Float32Array(N),
        Lc = new Float32Array(N),
        local = new Uint8Array(N),
        strong = new Uint8Array(N),
        Pa = new Uint8Array(N),
        Pc = new Uint8Array(N);
      for (let k = 0; k < N; k++) {
        const i = g(k);
        La[k] = Lpx(app.image.data, i);
        Lc[k] = cand ? Lpx(cand.data, i) : La[k];
        if (appSet.has(i)) Pa[k] = 1;
        if (candSet.has(i)) Pc[k] = 1;
        const u = under(i);
        if (u < 0) continue;
        Lr[k] = Lpx(render, u);
        Ld[k] = Lpx(design, u);
        for (let c = 0; c < 3; c++)
          if (Math.abs(render[u * 4 + c] - design[u * 4 + c]) > HOSE_FINISH.differ) local[k] = 1;
        if (local[k] && Math.abs(Lr[k] - Ld[k]) > HOSE_FINISH.drawn) strong[k] = 1;
      }
      // A design line: the design more than `line` L* off the median of its 5 × 5 around.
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
      const wallA = rule.wallOf(Pa, strong, line),
        wallC = rule.wallOf(Pc, strong, line);
      const dotsA = rule.dotsOf(La, wallA),
        dotsC = rule.dotsOf(Lc, wallC);
      const c: Count = {};
      const marks = new Uint8Array(N);
      for (let k = 0; k < N; k++) {
        const i = g(k);
        if (revSet.has(i) && samePx(app.image.data, input.raw.data, i)) {
          add(c, 'revived');
          if (!strong[k] && !Pa[k]) add(c, 'revived.offStrong');
          if (!local[k]) add(c, 'revived.offLocal');
        }
        const kind = dotsA.dot[k];
        if (kind) {
          const name = kind === 1 ? 'dark' : 'bright';
          let from = 'made';
          if (revSet.has(i) && samePx(app.image.data, input.raw.data, i)) from = 'revived';
          else if (samePx(app.image.data, input.raw.data, i)) from = 'ai';
          else {
            const mr = rule.wallMedian(Lr, wallA, k);
            if (!Number.isNaN(mr) && (kind === 1 ? Lr[k] < mr - 15 : Lr[k] > mr + 15)) from = 'render';
          }
          add(c, `wall.${name}.app`);
          add(c, `wall.${name}.app.${from}`);
          marks[k] = kind;
        }
        if (cand && dotsC.dot[k]) add(c, `wall.${dotsC.dot[k] === 1 ? 'dark' : 'bright'}.cand`);
        if (!cand || samePx(cand.data, app.image.data, i)) continue;
        add(c, 'changed');
        if (Pa[k] || Pc[k]) continue;
        judged.push(i);
        add(c, 'changed.offP');
        if (strong[k]) add(c, 'changed.strong');
        if (samePx(cand.data, input.shown.data, i)) {
          add(c, 'back');
          if (rule.backBlotch(Lc, wallC, k)) add(c, 'blotch.back');
        } else if (dotsA.dot[k]) {
          const m = rule.wallMedian(Lc, wallC, k);
          if (!Number.isNaN(m) && Math.abs(Lc[k] - m) <= 6) add(c, 'fixed.wall');
          else add(c, 'blotch.wall');
        } else add(c, 'blotch.wall');
      }
      rows.push({ id: `${t.name}/${id}`, light, counts: c });
      for (const [k, v] of Object.entries(c)) add(total[light ? 'light' : 'dark'], k, v);
      if (PICTURES.some((p) => id.includes(p))) {
        const px = (p: ArrayLike<number>, i: number) => [p[i * 4], p[i * 4 + 1], p[i * 4 + 2]];
        const crop = (src: (k: number) => number[]) => {
          const data = Buffer.alloc(N * 3);
          for (let k = 0; k < N; k++) data.set(src(k), k * 3);
          return sharp(data, { raw: { width: bw, height: bh, channels: 3 } })
            .resize(bw * S, bh * S, { kernel: 'nearest' })
            .png()
            .toBuffer();
        };
        const markOf = (p: ArrayLike<number>, dots: Uint8Array) => (k: number) => {
          const i = g(k);
          if (dots[k] === 1) return [255, 30, 30];
          if (dots[k] === 2) return [0, 200, 255];
          if (revSet.has(i) && samePx(app.image.data, input.raw.data, i)) return [255, 200, 0];
          const [r, gg, b] = px(p, i);
          return strong[k] ? [40, 170, 60] : [(r + 255) / 2, (gg + 255) / 2, (b + 255) / 2];
        };
        const cols = [
          crop((k) => {
            const u = under(g(k));
            return u < 0 ? [255, 255, 255] : px(render, u);
          }),
          crop((k) => px(input.raw.data, g(k))),
          crop((k) => px(input.shown.data, g(k))),
          crop((k) => px(app.image.data, g(k))),
          crop(markOf(app.image.data, marks)),
          ...(cand ? [crop((k) => px(cand.data, g(k))), crop(markOf(cand.data, dotsC.dot))] : []),
        ];
        const tiles = await Promise.all(cols);
        const W = Math.max(bw * S * tiles.length + 10 * (tiles.length - 1), 1100);
        const caption = `${t.name}/${id} ×${S} — 3D 입력 | AI 원본 | 호스 단계 전 | 지금 앱 | 표시${cand ? ` | ${TAG} | 표시` : ''} — 빨강 검은 벽 점 · 하늘 흰 벽 점 · 노랑 ① 되살림 픽셀 · 초록 렌더 사진·호스(강함)`;
        const label = Buffer.from(
          `<svg width="${W}" height="30" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/><text x="6" y="20" font-size="14" font-family="Malgun Gothic, sans-serif">${caption}</text></svg>`,
        );
        await sharp({ create: { width: W, height: bh * S + 36, channels: 3, background: '#ffffff' } })
          .composite([
            { input: label, left: 0, top: 0 },
            ...tiles.map((tile, nn) => ({ input: tile, left: nn * (bw * S + 10), top: 34 })),
          ])
          .png()
          .toFile(join(OUTDIR, `${t.name}-${id}-${TAG}.png`));
      }
    }
    if (cand) {
      // Outside every shower box (+8 px) nothing may change.
      let outside = 0;
      for (let i = 0; i < w * h; i++) if (!inAnyBox[i] && !samePx(cand.data, app.image.data, i)) outside++;
      if (outside) add(total.light, 'changed.outsideBox', outside);
      mkdirSync(join(t.root, `${CAND}-judged`), { recursive: true });
      writeFileSync(join(t.root, `${CAND}-judged`, `${id}.json`), JSON.stringify(judged));
    }
  }
}
const out = `test-results/hose-3d-20261208/walldots-171-${TAG}.json`;
writeFileSync(out, JSON.stringify({ appSame: `${appSame}/${appAll}`, total, rows }, null, 1));
console.log(JSON.stringify({ appSame: `${appSame}/${appAll}`, total, out }));
