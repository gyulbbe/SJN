/**
 * Step 159 (docs/hose-3d-20261208.md 19.0), no AI call: where a dark-wall photo shower's hose and handset
 * go. The render's photo shower (capture ≠ behind in the shower's box grown 8 px, on the answer's grid moved
 * by the shift) is split into its thin part (the hose: thinPart) and thick part (mixer, holder, head,
 * handset head), and each pixel into
 *   (a) the model drew within 2 px (its L* more than 10 off its wall around, off the design's lines by 1 px),
 *   (b) else the model drew 3–24 px aside, off the render's shower by 2 px and off the design's lines
 *       (for the thin part only running the same way within 30°),
 *   (c) else the model did not draw it.
 * A pixel "shows" in a picture when it keeps at least half the render's contrast to the wall around (L* minus
 * the median 7–15 px around, every 3 px, the same sign); a render pixel under 2 L* off its wall is not counted
 * (flat); "lost" when the final picture does not show it. A lost pixel's stage is the first
 * picture that shows wall there: the model (raw), joints (the refine's wall restore), colour, the rest of the
 * refine (light, edges, rims: `off`, the refine without hoses); for (a) a pixel the model drew itself that ①
 * left only for its L* threshold (render hose median + darkPhotoL) is counted as "① 밝기 문턱".
 * Also the render's soft rim: the shower's 1 px border (a pixel with a 4-neighbour off the shower), its
 * contrast to the wall over the core's, and the lost thin pixels that are rim pixels beside a kept core pixel
 * (what F4 joined).
 * With --cand <dir> the same counts for a candidate's picture.
 *   npx tsx tests/hose-3d/photo-159.ts [--trees 150,153,155155,158] [--cand <dir>] [--tag app]
 *     [--pictures a,b] [--outdir docs/plans/pictures/hose-3d/13/causes]
 * Output: test-results/hose-3d-20261208/photo-159-<tag>.json, pictures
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
const OUTDIR = arg('outdir', 'docs/plans/pictures/hose-3d/13/causes');
type Tree = { name: string; root: string; off: string; app: string; summary: string };
const ALL: Tree[] = [
  {
    name: '150',
    root: 'test-results/hose-3d-20261209/app',
    off: 'refined-app',
    app: 'refined-s157default',
    summary: 'refine-app-s157default.json',
  },
  {
    name: '153',
    root: 'test-results/hose-3d-20261210/app',
    off: 'refined-s152off',
    app: 'refined-s157default',
    summary: 'refine-app-s157default.json',
  },
  {
    name: '155155',
    root: 'test-results/hose-3d-20261211/app',
    off: 'refined-s155off',
    app: 'refined-s157default',
    summary: 'refine-app-s157default.json',
  },
  {
    name: '158',
    root: 'test-results/hose-3d-20261213/app',
    off: 'refined-s158off',
    app: 'refined-s158default',
    summary: 'refine-app-s158default.json',
  },
  {
    name: '159',
    root: 'test-results/hose-3d-20261214/app',
    off: 'refined-s159off',
    app: 'refined-s159default',
    summary: 'refine-app-s159default.json',
  },
  {
    name: '160',
    root: 'test-results/hose-3d-20261215/app',
    off: 'refined-s160off',
    app: 'refined-s160default',
    summary: 'refine-app-s160default.json',
  },
];
const TREES = ALL.filter((t) => arg('trees', '150,153,155155,158').split(',').includes(t.name));

const rgba = async (f: string): Promise<Pixels> => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const way = (pts: [number, number][]) => {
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

type Count = Record<string, number>;
const add = (c: Count, k: string, v = 1) => (c[k] = (c[k] ?? 0) + v);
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
    if (!existsSync(join(t.root, t.app, file))) continue;
    const scene = id.replace(/-\d+$/, '');
    const sd = join(t.root, 'scenes', scene);
    const showers = (
      JSON.parse(readFileSync(join(sd, 'grounding.json'), 'utf8')) as { scene: { fixtures: FluxFixture[] } }
    ).scene.fixtures.filter((f) => f.kind === 'shower');
    const dark = showers.filter(
      (s, n) => isPhotoShower(s) && v.hoses!.walls[n]?.wallL < HOSE_FINISH.lightWall,
    );
    if (!dark.length) continue;
    const stageFile = (s: string) => join(t.root, `${t.off}-${s}`, file);
    const [app, off, raw, cap, beh, joints, colour, cand] = await Promise.all([
      rgba(join(t.root, t.app, file)),
      rgba(join(t.root, t.off, file)),
      rgba(join(t.root, 'original', file)),
      rgba(join(sd, 'capture.png')),
      rgba(join(sd, 'behind.png')),
      existsSync(stageFile('joints')) ? rgba(stageFile('joints')) : Promise.resolve(undefined),
      existsSync(stageFile('colour')) ? rgba(stageFile('colour')) : Promise.resolve(undefined),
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
    const row: Record<string, unknown> & { counts: Count } = {
      id: `${t.name}/${id}`,
      wallL: v.hoses.walls.map((x) => x.wallL),
      counts: {},
    };
    for (const s of dark) {
      const x0 = Math.max(0, Math.floor(s.box[0] * w + dx) - 8),
        y0 = Math.max(0, Math.floor(s.box[1] * h + dy) - 8),
        x1 = Math.min(w - 1, Math.ceil(s.box[2] * w + dx) + 8),
        y1 = Math.min(h - 1, Math.ceil(s.box[3] * h + dy) + 8);
      // A margin for the 24 px search and the 15 px ring.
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
      const local = new Uint8Array(BW * BH);
      for (let k = 0; k < local.length; k++) {
        const u = under(g(k));
        if (u < 0) continue;
        Lrend[k] = rgbToLab(render.data[u * 4], render.data[u * 4 + 1], render.data[u * 4 + 2])[0];
        Ldes[k] = rgbToLab(design.data[u * 4], design.data[u * 4 + 1], design.data[u * 4 + 2])[0];
        if (!inBox(k)) continue;
        for (let c = 0; c < 3; c++)
          if (Math.abs(render.data[u * 4 + c] - design.data[u * 4 + c]) > HOSE_FINISH.differ) local[k] = 1;
      }
      const thin = thinPart(local, BW, BH);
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
      // A picture keeps a render pixel when it shows at least half the render's contrast to its wall, the
      // same way (dark or light); the render's contrast is under 10 on a grey wall (19.0).
      const ringRendEarly = ringOf(Lrend);
      const contrast = (k: number) => Lrend[k] - ringRendEarly(k);
      const shows = (L: Float32Array, ring: (k: number) => number) => (k: number) =>
        Math.sign(contrast(k)) * (L[k] - ring(k)) >= 0.5 * Math.abs(contrast(k));
      const Lraw = Lof(raw),
        Lapp = Lof(app),
        Loff = Lof(off);
      const ringRaw = ringOf(Lraw),
        ringApp = ringOf(Lapp);
      const showRaw = shows(Lraw, ringRaw),
        showApp = shows(Lapp, ringApp),
        showOff = shows(Loff, ringOf(Loff));
      const LJ = joints && Lof(joints),
        LC = colour && Lof(colour);
      const showJ = LJ && shows(LJ, ringOf(LJ)),
        showC = LC && shows(LC, ringOf(LC));
      const Lcand = cand && Lof(cand);
      const showCand = Lcand && shows(Lcand, ringOf(Lcand));
      const ringDes = ringOf(Ldes);
      const lineAt = (k: number) => Math.abs(Ldes[k] - ringDes(k)) > HOSE_FINISH.line;
      const nearSet = (test: (k: number) => boolean | number, k: number, r: number) => {
        const x = k % BW,
          y = (k / BW) | 0;
        for (let ty = Math.max(0, y - r); ty <= Math.min(BH - 1, y + r); ty++)
          for (let tx = Math.max(0, x - r); tx <= Math.min(BW - 1, x + r); tx++)
            if (test(ty * BW + tx)) return true;
        return false;
      };
      // The model's drawing: off the design's lines by 1 px.
      const aiDrawn = new Uint8Array(BW * BH);
      for (let k = 0; k < aiDrawn.length; k++)
        if (Math.abs(Lraw[k] - ringRaw(k)) > HOSE_FINISH.drawn && !nearSet(lineAt, k, 1)) aiDrawn[k] = 1;
      // The model's own hose apart from the render's shower (off it by 2 px).
      const apart = new Uint8Array(BW * BH);
      for (let k = 0; k < apart.length; k++) if (aiDrawn[k] && !nearSet((q) => local[q], k, 2)) apart[k] = 1;
      const localWay = (set: Uint8Array, k: number) => {
        const x = k % BW,
          y = (k / BW) | 0;
        const pts: [number, number][] = [];
        for (let ty = Math.max(0, y - 5); ty <= Math.min(BH - 1, y + 5); ty++)
          for (let tx = Math.max(0, x - 5); tx <= Math.min(BW - 1, x + 5); tx++)
            if (set[ty * BW + tx]) pts.push([tx, ty]);
        return way(pts);
      };
      const renderMid = median([...thin.keys()].filter((k) => thin[k]).map((k) => Lrend[k]));
      // Rim: a shower pixel with a 4-neighbour off the shower.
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
      const cls = new Uint8Array(BW * BH); // 1 a, 2 b, 3 c
      const lostMap = new Uint8Array(BW * BH);
      const c = row.counts;
      const contrastCore: number[] = [],
        contrastRim: number[] = [];
      for (let k = 0; k < local.length; k++) {
        if (!local[k]) continue;
        const part = thin[k] ? 'thin' : 'thick';
        (rim[k] ? contrastRim : contrastCore).push(Math.abs(contrast(k)));
        // F4's break bar: a pixel within `wall` (5) of its wall shows wall, the render's own pixel included.
        if (Math.abs(contrast(k)) < HOSE_FINISH.wall) add(c, `${part}.${rim[k] ? 'rim' : 'core'}Under5`);
        if (Math.abs(contrast(k)) < 2) {
          add(c, `${part}.flat`);
          continue;
        }
        let kind: 'a' | 'b' | 'c' = 'c';
        if (nearSet((q) => aiDrawn[q], k, 2)) kind = 'a';
        else {
          const x = k % BW,
            y = (k / BW) | 0;
          const myWay = thin[k] ? localWay(thin, k) : NaN;
          search: for (let ty = Math.max(0, y - 24); ty <= Math.min(BH - 1, y + 24); ty++)
            for (let tx = Math.max(0, x - 24); tx <= Math.min(BW - 1, x + 24); tx++) {
              const q = ty * BW + tx;
              if (!apart[q] || Math.max(Math.abs(tx - x), Math.abs(ty - y)) < 3) continue;
              if (thin[k] && !Number.isNaN(myWay)) {
                const theirs = localWay(apart, q);
                if (Number.isNaN(theirs) || angleOff(myWay, theirs) > HOSE_FINISH.sameWay) continue;
              }
              kind = 'b';
              break search;
            }
        }
        cls[k] = kind === 'a' ? 1 : kind === 'b' ? 2 : 3;
        add(c, `${part}`);
        add(c, `${part}.${kind}`);
        if (rim[k]) add(c, `${part}.rim`);
        const lost = !showApp(k);
        if (!lost) {
          add(c, `${part}.${kind}.kept`);
          continue;
        }
        lostMap[k] = 1;
        add(c, `${part}.lost`);
        add(c, `${part}.${kind}.lost`);
        // Its stage: the first picture showing wall there.
        let stage: string;
        if (!showRaw(k)) stage = 'ai';
        else if (showJ && !showJ(k)) stage = 'joints';
        else if (showC && !showC(k)) stage = 'colour';
        else if (!showOff(k)) stage = 'rest';
        else stage = 'hose';
        // ①'s threshold: the model drew this very pixel, the refine shows wall, but its L* is over the bar.
        if (stage !== 'ai' && aiDrawn[k] && !(Lraw[k] <= renderMid + HOSE_FINISH.darkPhotoL))
          stage += '+thresh';
        add(c, `${part}.stage.${stage}`);
        if (rim[k]) {
          add(c, `${part}.rimLost`);
          // A rim pixel lost beside a kept core pixel: what F4 took for a break.
          if (nearSet((q) => local[q] && !rim[q] && showApp(q), k, 1)) add(c, `${part}.rimOnly`);
        }
        if (showCand && showCand(k)) add(c, `${part}.cand.back`);
      }
      if (showCand)
        for (let k = 0; k < local.length; k++)
          if (local[k] && !lostMap[k] && !showCand(k)) add(c, `${thin[k] ? 'thin' : 'thick'}.cand.newLost`);
      // 19.1: the photo hose's kept share and pieces (thin core: rim off, judged), app and candidate; the
      // candidate's changed pixels and new blotches (off the render photo by more than 1 px, or a contrast to
      // the wall more than 6 off the render's).
      const pieces = (keep: (k: number) => boolean) => {
        const set = new Uint8Array(BW * BH);
        for (let k = 0; k < set.length; k++)
          if (thin[k] && !rim[k] && Math.abs(contrast(k)) >= 2 && keep(k)) set[k] = 1;
        const seen = new Uint8Array(BW * BH);
        let count = 0;
        for (let s0 = 0; s0 < set.length; s0++) {
          if (!set[s0] || seen[s0]) continue;
          const stack = [s0];
          seen[s0] = 1;
          let size = 0;
          while (stack.length) {
            const q = stack.pop()!;
            size++;
            const qx = q % BW,
              qy = (q / BW) | 0;
            for (let ty = Math.max(0, qy - 1); ty <= Math.min(BH - 1, qy + 1); ty++)
              for (let tx = Math.max(0, qx - 1); tx <= Math.min(BW - 1, qx + 1); tx++) {
                const t = ty * BW + tx;
                if (set[t] && !seen[t]) {
                  seen[t] = 1;
                  stack.push(t);
                }
              }
          }
          if (size >= 3) count++;
        }
        return count;
      };
      for (let k = 0; k < local.length; k++) {
        if (!thin[k] || rim[k] || Math.abs(contrast(k)) < 2) continue;
        add(c, 'core');
        if (showApp(k)) add(c, 'core.app');
        if (showCand && showCand(k)) add(c, 'core.cand');
      }
      add(c, 'pieces.app', pieces(showApp));
      if (showCand && Lcand) {
        add(c, 'pieces.cand', pieces(showCand));
        const ringCand = ringOf(Lcand);
        for (let k = 0; k < local.length; k++) {
          if (!inBox(k)) continue;
          const i = g(k);
          if (
            cand!.data[i * 4] === app.data[i * 4] &&
            cand!.data[i * 4 + 1] === app.data[i * 4 + 1] &&
            cand!.data[i * 4 + 2] === app.data[i * 4 + 2]
          )
            continue;
          add(c, 'changed');
          if (!nearSet((q) => local[q], k, 1)) {
            // step 160 (20.1): a pixel turned to wall off the render (P4) is a blotch by 18.1: (L* − design L*)
            // more than 6 off the median of the unchanged wall 2–8 px around (off the render, design lines).
            const x = k % BW,
              y = (k / BW) | 0;
            const offs: number[] = [];
            for (let ty = Math.max(0, y - 8); ty <= Math.min(BH - 1, y + 8); ty++)
              for (let tx = Math.max(0, x - 8); tx <= Math.min(BW - 1, x + 8); tx++) {
                const q = ty * BW + tx;
                if (Math.max(Math.abs(tx - x), Math.abs(ty - y)) < 2 || local[q] || lineAt(q)) continue;
                const j = g(q);
                if (cand!.data[j * 4] !== app.data[j * 4] || cand!.data[j * 4 + 1] !== app.data[j * 4 + 1])
                  continue;
                if (Math.abs(Lapp[q] - ringApp(q)) > HOSE_FINISH.drawn) continue;
                offs.push(Lcand[q] - Ldes[q]);
              }
            if (offs.length >= 8 && Math.abs(Lcand[k] - Ldes[k] - median(offs)) > 6) add(c, 'blotch.off');
            add(c, 'toWall');
          } else if (Math.abs(Lcand[k] - ringCand(k) - contrast(k)) > 6) add(c, 'blotch.tone');
        }
        // step 160 (20.1): two-layer hose px, the model's traces in the final picture (L* more than 10 off its
        // wall, off the render by 2 px and the design's lines by 1 px) 2–16 px beside a pasted pixel (changed
        // on the render photo by 1 px), running its way within 30° with the offset at least 45° off it.
        const pasted = new Uint8Array(BW * BH),
          traceSet = new Uint8Array(BW * BH);
        for (let k = 0; k < local.length; k++) {
          if (!inBox(k)) continue;
          const i = g(k);
          const differs =
            cand!.data[i * 4] !== app.data[i * 4] ||
            cand!.data[i * 4 + 1] !== app.data[i * 4 + 1] ||
            cand!.data[i * 4 + 2] !== app.data[i * 4 + 2];
          if (differs && nearSet((q) => local[q], k, 1)) pasted[k] = 1;
          if (
            Math.abs(Lcand[k] - ringCand(k)) > HOSE_FINISH.drawn &&
            !nearSet((q) => local[q], k, 2) &&
            !nearSet(lineAt, k, 1)
          )
            traceSet[k] = 1;
        }
        const pasteWay = new Map<number, number>();
        for (let k = 0; k < traceSet.length; k++) {
          if (!traceSet[k] || !inBox(k)) continue;
          const x = k % BW,
            y = (k / BW) | 0;
          const tw = localWay(traceSet, k);
          let two = false;
          for (let ty = Math.max(0, y - 16); ty <= Math.min(BH - 1, y + 16) && !two; ty++)
            for (let tx = Math.max(0, x - 16); tx <= Math.min(BW - 1, x + 16) && !two; tx++) {
              const q = ty * BW + tx;
              if (!pasted[q] || Math.max(Math.abs(tx - x), Math.abs(ty - y)) < 2) continue;
              let pw = pasteWay.get(q);
              if (pw === undefined) pasteWay.set(q, (pw = localWay(pasted, q)));
              if (!Number.isNaN(pw) && !Number.isNaN(tw) && angleOff(pw, tw) > HOSE_FINISH.sameWay) continue;
              const off = Math.atan2(y - ty, x - tx);
              if (!Number.isNaN(pw) && angleOff(pw, off < 0 ? off + Math.PI : off) < HOSE_FINISH.besideAngle)
                continue;
              two = true;
            }
          if (two) add(c, 'twoLayer');
        }
      }
      // The model's own hose shown apart (off the render by 2 px) in the final picture, in the box.
      let apartShown = 0;
      for (let k = 0; k < apart.length; k++)
        if (apart[k] && inBox(k) && Math.abs(Lapp[k] - ringApp(k)) > HOSE_FINISH.drawn) apartShown++;
      add(c, 'apartShown', apartShown);
      row.renderMid = Math.round(renderMid * 10) / 10;
      row.rimContrast = {
        core: Math.round(median(contrastCore) * 10) / 10,
        rim: Math.round(median(contrastRim) * 10) / 10,
      };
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
        const marks = (k: number): [number, number, number] => {
          if (local[k] && !lostMap[k]) return [40, 200, 60];
          if (lostMap[k]) return cls[k] === 1 ? [255, 40, 40] : cls[k] === 2 ? [255, 150, 0] : [220, 40, 220];
          if (apart[k] && Math.abs(Lapp[k] - ringApp(k)) > HOSE_FINISH.drawn) return [40, 90, 255];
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
        const W = Math.max(bw * S * tiles.length + 10 * (tiles.length - 1), 900);
        const caption = `${t.name}/${id} — 3D 입력 | AI 원본 | 지금 앱 | ${cand ? `${TAG} | ` : ''}초록 남은 사진 · 빨강 (a) AI 같은 자리 · 주황 (b) AI 옆 · 보라 (c) AI 없음 — 사라짐 · 파랑 AI가 따로 그린 호스`;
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
    }
    rows.push(row);
    console.log(JSON.stringify(row));
  }
}
const total: Count = {};
for (const r of rows) for (const [k, n] of Object.entries(r.counts as Count)) add(total, k, n);
console.log(JSON.stringify({ scenes: rows.length, total }));
writeFileSync(
  `test-results/hose-3d-20261208/photo-159-${TAG}.json`,
  JSON.stringify({ rows, total }, null, 1),
);
