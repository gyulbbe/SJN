/**
 * Step 177 (backlog 47, docs/hose-3d-20261208.md 34.0), no AI call: what the hose step changes on ANOTHER
 * fixture (a basin, a toilet) that lies in a shower's box grown 8 px. The hose step is re-run from the picture
 * before it (hose 'off': refined-s175off; 176176: refined-s176off) as 'paste3', checked against the saved app.
 *   other    a pixel whose render pixel is a fixture (mask) and, with the shower taken out of the scene
 *            (capture-bare.png), still differs from the room behind by more than 6 in a channel, and where the
 *            capture itself is as without the shower (6 or less): another fixture is in front
 *            (and in another fixture's box grown 8 px)
 *   over     the same but the capture differs from capture-bare: the shower is drawn over another fixture
 *   changed  the hose step's picture differs from the picture before it by more than 6 in a channel
 *   rule     of a changed `other` pixel, the first that holds: paste (in `pastedAt`), ai (the model's own value:
 *            ①), join (a standard shower), else rest (w3 and the like)
 * With --modes a,b: the same for those modes, and per shower against 'paste3' (off the other fixtures grown
 * 1 px): the shown share of the thin part's core (20.1), wall dots (30.0), two-rim px (15.0), and the pixels
 * changed against 'paste3' on / off the other fixtures.
 *   npx tsx tests/hose-3d/others-177.ts [--trees 155,…] [--modes paste3-o1] [--pictures id,…] [--ids id,…] [--outdir <dir>]
 *     [--tag app]
 * Output: test-results/hose-3d-20261208/others-177-<tag>.json; pictures 3D input | hose off | app (| modes),
 *   1:1 and ×4
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  FIXTURE_REGION,
  projectCapture,
  projectMask,
  rgbToLab,
  shiftMask,
  type Pixels,
  type RegionMask,
} from '../../src/lib/ai-export/color';
import type { FluxInputLayout } from '../../src/lib/ai-export/contract';
import {
  finishHoses,
  HOSE_FINISH,
  isPhotoShower,
  thinPart,
  type HoseMode,
} from '../../src/lib/ai-export/hose-finish';
import type { FluxFixture, FluxSurface } from '../../src/lib/ai-export/scene-contract';
import { wallRule } from './wall-def';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const list = (name: string) => arg(name, '').split(',').filter(Boolean);
const TAG = arg('tag', 'app');
const ONLY = list('trees'),
  MODES = list('modes') as Exclude<HoseMode, 'off'>[],
  PICTURES = list('pictures'),
  IDS = list('ids');
const OUTDIR = arg('outdir', 'docs/plans/pictures/hose-3d/22/causes');
const TREES: [string, string, string, string][] = (
  [
    ['155', '20261208/app'],
    ['155cf', '20261208/cf'],
    ['150', '20261209/app'],
    ['153', '20261210/app'],
    ['155155', '20261211/app'],
    ['156156', '20261212/app'],
    ['158158', '20261213/app'],
    ['159159', '20261214/app'],
    ['160160', '20261215/app'],
    ['162162', '20261216/app'],
    ['164164', '20261217/app'],
    ['166166', '20261218/app'],
    ['168168', '20261219/app'],
    ['170170', '20261220/app'],
    ['171171', '20261221/app'],
    ['173173', '20261222/app'],
  ] as const
).map(([label, tree]) => [label, `hose-3d-${tree}`, 'refined-s175off', 'refined-s174default']);
TREES.push(['176176', 'hose-3d-20261224/app', 'refined-s176off', 'refined-s176app']);
TREES.push(['177177', 'hose-3d-20261225/app', 'refined-s177off', 'refined-s177app']);
TREES.push(['177178', 'hose-3d-20261226/app', 'refined-s177off', 'refined-s177app']);

const rgba = async (f: string): Promise<Pixels> => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const gray = async (f: string) => new Uint8Array(await sharp(f).extractChannel(0).raw().toBuffer());
const json = <T>(f: string) => JSON.parse(readFileSync(f, 'utf8')) as T;
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
type Data = ArrayLike<number>;
const apart = (a: Data, i: number, b: Data, j: number) =>
  Math.max(
    Math.abs(a[i * 4] - b[j * 4]),
    Math.abs(a[i * 4 + 1] - b[j * 4 + 1]),
    Math.abs(a[i * 4 + 2] - b[j * 4 + 2]),
  );
const DIFFER = 6;

type Count = { px: number; paste: number; ai: number; join: number; rest: number; over: number };
/** `blotch` (20.1, 38), of the px off the other fixtures changed against the app: the contrast to its 7–15 px ring
 * is more than 6 off the 3D input's; `appBlotch`: the app's own value is, at the same px. */
type Hose = {
  core: number;
  shown: number;
  dots: number;
  rim: number;
  blotch: number;
  appBlotch: number;
};
/** Rim and dot px a mode has and the app has not: `same` with the pixel itself as in the app (only what is
 * around it changed), `moved` with the pixel changed. */
type Fresh = { rimSame: number; rimMoved: number; dotSame: number; dotMoved: number; at: string[] };
const rows: {
  id: string;
  wall: string;
  others: string[];
  photo: boolean;
  dark: boolean;
  /** `other` pixels inside a shower's box grown 8 px. */
  overlap: number;
  count: Record<string, Count>;
  hose: Record<string, Hose>;
  fresh: Record<string, Fresh>;
  /** Changed against the app: on / off the other fixtures (`shower`: of `off`, the shower in front; `edge`: of
   * the rest, within 1 px of another fixture), outside the boxes. */
  against: Record<string, { on: number; off: number; shower: number; edge: number; outside: number }>;
}[] = [];
let same = 0,
  all = 0;
for (const [label, tree, off, appDir] of TREES) {
  const root = join('test-results', ...tree.split('/'));
  if ((ONLY.length && !ONLY.includes(label)) || !existsSync(join(root, off))) continue;
  for (const file of readdirSync(join(root, off)).filter((f) => f.endsWith('.png'))) {
    const id = file.slice(0, -4);
    if (IDS.length && !IDS.includes(id)) continue;
    const dir = join(root, 'scenes', id.replace(/-\d+$/, ''));
    const faces = join(root, `${appDir}-faces`, `${id}.json`);
    if (!existsSync(faces) || !existsSync(join(dir, 'capture-bare.png'))) continue;
    const { scene } = json<{ scene: { fixtures: FluxFixture[]; surfaces: FluxSurface[] } }>(
      join(dir, 'grounding.json'),
    );
    const showers = scene.fixtures.filter((f) => f.kind === 'shower');
    if (!showers.length) continue;
    const { layout } = json<{ layout: FluxInputLayout }>(join(dir, 'layout.json'));
    const mask = {
      ...json<Omit<RegionMask, 'data'>>(join(dir, 'regions.json')),
      data: await gray(join(dir, 'mask.png')),
      outside: await gray(join(dir, 'mask-outside.png')),
    } as RegionMask;
    const { frame } = json<{ frame: { dx: number; dy: number } }>(faces);
    const input = {
      raw: await rgba(join(root, 'original', file)),
      shown: await rgba(join(root, off, file)),
      capture: await rgba(join(dir, 'capture.png')),
      behind: await rgba(join(dir, 'behind.png')),
      mask,
      layout,
      fixtures: scene.fixtures,
      frame,
    };
    const app = finishHoses({ ...input, mode: 'paste3', trace: true });
    const saved = await rgba(join(root, appDir, file));
    all++;
    if (Buffer.from(saved.data.buffer).equals(Buffer.from(app.image.data.buffer))) same++;
    else console.error('app differs from saved', label, id);
    const runs: [string, ReturnType<typeof finishHoses>][] = [['app', app]];
    for (const mode of MODES) runs.push([mode, finishHoses({ ...input, mode, trace: true })]);

    const { width: w, height: h } = app.image;
    const size = { width: w, height: h };
    const n = w * h;
    const fixtureMask = shiftMask(projectMask(mask, layout, size), frame.dx, frame.dy).data;
    const render = projectCapture(input.capture, layout, size).data,
      design = projectCapture(input.behind, layout, size).data,
      bare = projectCapture(await rgba(join(dir, 'capture-bare.png')), layout, size).data;
    const under = (i: number) => {
      const x = (i % w) - frame.dx,
        y = ((i / w) | 0) - frame.dy;
      return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1;
    };
    // 1 other, 2 the shower over another fixture
    const other = new Uint8Array(n);
    // 34.0, corrected after the first count: only in another fixture's box grown 8 px (a shower's own hose
    // whose pixels are as without it had counted: standard showers, 33 px).
    const besides = scene.fixtures
      .filter((f) => f.kind !== 'shower')
      .map((f) => [
        f.box[0] * w + frame.dx - 8,
        f.box[1] * h + frame.dy - 8,
        f.box[2] * w + frame.dx + 8,
        f.box[3] * h + frame.dy + 8,
      ]);
    for (let i = 0; i < n; i++) {
      const u = under(i);
      const px = i % w,
        py = (i / w) | 0;
      if (!besides.some(([l, t, r, b]) => px >= l && py >= t && px <= r && py <= b)) continue;
      if (u < 0 || fixtureMask[i] !== FIXTURE_REGION || apart(bare, u, design, u) <= DIFFER) continue;
      other[i] = apart(render, u, bare, u) <= DIFFER ? 1 : 2;
    }
    const nearOther = new Uint8Array(n);
    for (let i = 0; i < n; i++)
      if (other[i] === 1)
        for (let ty = -1; ty <= 1; ty++)
          for (let tx = -1; tx <= 1; tx++) {
            const x = (i % w) + tx,
              y = ((i / w) | 0) + ty;
            if (x >= 0 && y >= 0 && x < w && y < h) nearOther[y * w + x] = 1;
          }
    const G = HOSE_FINISH.grow;
    const boxes = showers.map((s) => [
      Math.max(0, Math.floor(s.box[0] * w + frame.dx) - G),
      Math.max(0, Math.floor(s.box[1] * h + frame.dy) - G),
      Math.min(w - 1, Math.ceil(s.box[2] * w + frame.dx) + G),
      Math.min(h - 1, Math.ceil(s.box[3] * h + frame.dy) + G),
    ]);
    const inBox = new Uint8Array(n);
    for (const [x0, y0, x1, y1] of boxes)
      for (let y = y0; y <= y1; y++) inBox.fill(1, y * w + x0, y * w + x1 + 1);
    const photo = showers.some((s) => isPhotoShower(s));
    const row: (typeof rows)[number] = {
      id: `${label}/${id}`,
      wall: id.split('-')[1],
      others: scene.fixtures.filter((f) => f.kind !== 'shower').map((f) => f.kind),
      photo,
      dark: (app.walls[0]?.wallL ?? NaN) < HOSE_FINISH.lightWall,
      overlap: 0,
      count: {},
      hose: {},
      fresh: {},
      against: {},
    };
    for (let i = 0; i < n; i++) if (inBox[i] && other[i] === 1) row.overlap++;
    const Lrend = new Float32Array(n).fill(NaN),
      Ldes = new Float32Array(n).fill(NaN);
    const L = (d: Data, i: number) => rgbToLab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])[0];
    for (let i = 0; i < n; i++) {
      const u = under(i);
      if (u >= 0) {
        Lrend[i] = L(render, u);
        Ldes[i] = L(design, u);
      }
    }
    const appRim = new Set<number>(),
      appDot = new Set<number>();
    for (const [name, run] of runs) {
      const img = run.image.data;
      const fresh: Fresh = { rimSame: 0, rimMoved: 0, dotSame: 0, dotMoved: 0, at: [] };
      const note = (kind: 'rim' | 'dot', i: number) => {
        const seen = kind === 'rim' ? appRim : appDot;
        if (name === 'app') seen.add(i);
        else if (!seen.has(i)) {
          const moved = apart(img, i, app.image.data, i) > 0;
          fresh[`${kind}${moved ? 'Moved' : 'Same'}`]++;
          fresh.at.push(`${kind} ${i % w},${(i / w) | 0} ${moved ? 'moved' : 'same'}`);
        }
      };
      const pasted = new Set(run.pastedAt ?? []);
      const c: Count = { px: 0, paste: 0, ai: 0, join: 0, rest: 0, over: 0 };
      for (let i = 0; i < n; i++) {
        if (!other[i] || apart(img, i, input.shown.data, i) <= DIFFER) continue;
        if (other[i] === 2) {
          c.over++;
          continue;
        }
        c.px++;
        if (pasted.has(i)) c.paste++;
        else if (apart(img, i, input.raw.data, i) === 0) c.ai++;
        else if (!photo) c.join++;
        else c.rest++;
      }
      row.count[name] = c;
      if (name !== 'app') {
        const a = { on: 0, off: 0, shower: 0, edge: 0, outside: 0 };
        for (let i = 0; i < n; i++)
          if (apart(img, i, app.image.data, i)) {
            if (!inBox[i]) a.outside++;
            if (other[i] === 1) a.on++;
            else {
              a.off++;
              const u = under(i);
              if (u >= 0 && apart(render, u, bare, u) > DIFFER) a.shower++;
              else if (nearOther[i]) a.edge++;
            }
          }
        row.against[name] = a;
      }
      // The hose's own numbers, off the other fixtures grown 1 px.
      const m: Hose = { core: 0, shown: 0, dots: 0, rim: 0, blotch: 0, appBlotch: 0 };
      if (MODES.length)
        for (const [bx0, by0, bx1, by1] of boxes) {
          const M = 20;
          const X0 = Math.max(0, bx0 - M),
            Y0 = Math.max(0, by0 - M),
            X1 = Math.min(w - 1, bx1 + M),
            Y1 = Math.min(h - 1, by1 + M);
          const bw = X1 - X0 + 1,
            bh = Y1 - Y0 + 1;
          const at = (k: number) => (Y0 + ((k / bw) | 0)) * w + X0 + (k % bw);
          const N = bw * bh;
          const local = new Uint8Array(N),
            strong = new Uint8Array(N),
            line = new Uint8Array(N),
            P = new Uint8Array(N),
            inner = new Uint8Array(N);
          const Lr = new Float32Array(N),
            Ld = new Float32Array(N),
            Li = new Float32Array(N);
          for (let k = 0; k < N; k++) {
            const i = at(k),
              u = under(i);
            Lr[k] = Lrend[i];
            Ld[k] = Ldes[i];
            Li[k] = L(img, i);
            const x = i % w,
              y = (i / w) | 0;
            if (x >= bx0 && x <= bx1 && y >= by0 && y <= by1) inner[k] = 1;
            if (pasted.has(i)) P[k] = 1;
            if (u < 0 || nearOther[i] || apart(render, u, design, u) <= DIFFER) continue;
            if (inner[k]) local[k] = 1;
            if (Math.abs(Lr[k] - Ld[k]) > HOSE_FINISH.drawn) strong[k] = 1;
          }
          const ringOf = (V: Float32Array) => (k: number) => {
            const v: number[] = [];
            for (let ty = -15; ty <= 15; ty += 3)
              for (let tx = -15; tx <= 15; tx += 3) {
                if (Math.max(Math.abs(tx), Math.abs(ty)) < 7) continue;
                const x = (k % bw) + tx,
                  y = ((k / bw) | 0) + ty;
                if (x >= 0 && y >= 0 && x < bw && y < bh && !Number.isNaN(V[y * bw + x]))
                  v.push(V[y * bw + x]);
              }
            return median(v);
          };
          const around = (k: number, r: number, test: (q: number) => boolean) => {
            for (let ty = -r; ty <= r; ty++)
              for (let tx = -r; tx <= r; tx++) {
                const x = (k % bw) + tx,
                  y = ((k / bw) | 0) + ty;
                if (x >= 0 && y >= 0 && x < bw && y < bh && test(y * bw + x)) return true;
              }
            return false;
          };
          const ringR = ringOf(Lr),
            ringD = ringOf(Ld),
            ringI = ringOf(Li);
          for (let k = 0; k < N; k++) {
            if (Number.isNaN(Ld[k])) continue;
            const v: number[] = [];
            around(k, 2, (q) => {
              if (q !== k && !Number.isNaN(Ld[q])) v.push(Ld[q]);
              return false;
            });
            if (v.length && Math.abs(Ld[k] - median(v)) > HOSE_FINISH.line) line[k] = 1;
          }
          if (name !== 'app') {
            const La = new Float32Array(N);
            for (let k = 0; k < N; k++) La[k] = L(app.image.data, at(k));
            const ringA = ringOf(La);
            for (let k = 0; k < N; k++) {
              const i = at(k);
              if (!inner[k] || other[i] === 1 || !apart(img, i, app.image.data, i)) continue;
              const want = Lr[k] - ringR(k);
              if (Math.abs(Li[k] - ringI(k) - want) > 6) m.blotch++;
              if (Math.abs(La[k] - ringA(k) - want) > 6) m.appBlotch++;
            }
          }
          const thin = thinPart(local, bw, bh);
          const lineAt = (k: number) => !Number.isNaN(Ld[k]) && Math.abs(Ld[k] - ringD(k)) > HOSE_FINISH.line;
          for (let k = 0; k < N; k++) {
            if (!inner[k] || nearOther[at(k)]) continue;
            if (local[k]) {
              const edge = [1, -1, bw, -bw].some((d) => !local[k + d]);
              if (!thin[k] || edge) continue;
              const want = Lr[k] - ringR(k);
              if (Math.abs(want) < HOSE_FINISH.photoFlat) continue;
              m.core++;
              if (Math.sign(want) * (Li[k] - ringI(k)) >= HOSE_FINISH.photoKeep * Math.abs(want)) m.shown++;
            } else if (
              around(k, 3, (q) => local[q] === 1) &&
              Math.abs(Li[k] - ringI(k)) > HOSE_FINISH.drawn &&
              !around(k, 1, lineAt)
            ) {
              m.rim++;
              note('rim', at(k));
            }
          }
          const rule = wallRule(bw, bh);
          const wall = rule
            .wallOf(P, strong, line)
            .map((v, k) => (v && inner[k] && !nearOther[at(k)] ? 1 : 0));
          rule.dotsOf(Li, wall).dot.forEach((v, k) => {
            if (!v) return;
            m.dots++;
            note('dot', at(k));
          });
        }
      row.hose[name] = m;
      row.fresh[name] = fresh;
    }
    rows.push(row);

    if (PICTURES.includes(id)) {
      // The place: the changed `other` pixels of the app (else of the shower's box).
      const hit: number[] = [];
      for (let i = 0; i < n; i++)
        if (other[i] === 1 && apart(app.image.data, i, input.shown.data, i) > DIFFER) hit.push(i);
      const mid = (f: (i: number) => number, d: number) => (hit.length ? median(hit.map(f)) : d);
      const cx = mid((i) => i % w, (boxes[0][0] + boxes[0][2]) >> 1),
        cy = mid((i) => (i / w) | 0, (boxes[0][1] + boxes[0][3]) >> 1);
      const cut = async (src: (i: number) => [Data, number], cw: number, ch: number, z: number) => {
        const x0 = Math.min(Math.max(0, cx - (cw >> 1)), w - cw),
          y0 = Math.min(Math.max(0, cy - (ch >> 1)), h - ch);
        const buf = Buffer.alloc(cw * ch * 3, 255);
        for (let y = 0; y < ch; y++)
          for (let x = 0; x < cw; x++) {
            const [d, i] = src((y0 + y) * w + x0 + x);
            if (i >= 0) for (let c = 0; c < 3; c++) buf[(y * cw + x) * 3 + c] = d[i * 4 + c];
          }
        return sharp(buf, { raw: { width: cw, height: ch, channels: 3 } })
          .resize(cw * z, ch * z, { kernel: 'nearest' })
          .png()
          .toBuffer();
      };
      const srcs: ((i: number) => [Data, number])[] = [
        (i) => [render, under(i)],
        (i) => [input.shown.data, i],
        ...runs.map(
          ([, r]) =>
            (i: number) =>
              [r.image.data, i] as [Data, number],
        ),
      ];
      const W = 320,
        gap = 8;
      const parts = await Promise.all(
        srcs.flatMap((s, k) => [
          cut(s, W, 240, 1).then((b) => ({ input: b, left: k * (W + gap), top: 30 })),
          cut(s, 80, 60, 4).then((b) => ({ input: b, left: k * (W + gap), top: 30 + 240 + gap })),
        ]),
      );
      const width = srcs.length * (W + gap);
      const text = Buffer.from(
        `<svg width="${width}" height="28"><rect width="100%" height="100%" fill="#fff"/><text x="6" y="19" font-size="14" font-family="Malgun Gothic, sans-serif">${label} ${id} — 3D 입력 | 호스 끔 | ${runs.map(([k]) => (k === 'app' ? '지금 앱' : k)).join(' | ')} (위 1:1, 아래 ×4)</text></svg>`,
      );
      mkdirSync(OUTDIR, { recursive: true });
      await sharp({ create: { width, height: 30 + 480 + gap, channels: 3, background: '#fff' } })
        .composite([{ input: text, left: 0, top: 0 }, ...parts])
        .png()
        .toFile(join(OUTDIR, `47-${id}${MODES.length ? `-${TAG}` : ''}.png`));
    }
  }
}
const out = `test-results/hose-3d-20261208/others-177-${TAG}.json`;
writeFileSync(out, JSON.stringify({ same, all, rows }, null, 1));
const sum = (f: (r: (typeof rows)[number]) => number, of = rows) => of.reduce((a, r) => a + f(r), 0);
console.log(`app = saved ${same}/${all}; pictures with overlap ${rows.filter((r) => r.overlap).length}`);
for (const name of ['app', ...MODES]) {
  const hitRows = rows.filter((r) => r.count[name].px);
  console.log(
    name,
    JSON.stringify({
      pictures: hitRows.length,
      px: sum((r) => r.count[name].px),
      paste: sum((r) => r.count[name].paste),
      ai: sum((r) => r.count[name].ai),
      join: sum((r) => r.count[name].join),
      rest: sum((r) => r.count[name].rest),
      over: sum((r) => r.count[name].over),
      core: sum((r) => r.hose[name].core),
      shown: sum((r) => r.hose[name].shown),
      dots: sum((r) => r.hose[name].dots),
      rim: sum((r) => r.hose[name].rim),
      blotch: sum((r) => r.hose[name].blotch),
      appBlotch: sum((r) => r.hose[name].appBlotch),
      ...(name === 'app'
        ? {}
        : {
            on: sum((r) => r.against[name].on),
            off: sum((r) => r.against[name].off),
            shower: sum((r) => r.against[name].shower),
            edge: sum((r) => r.against[name].edge),
            outside: sum((r) => r.against[name].outside),
          }),
    }),
  );
}
for (const [title, key] of [
  ['fixture', (r) => r.others.join('+')],
  ['wall', (r) => r.wall],
  ['shower', (r) => `${r.photo ? 'photo' : 'standard'} ${r.dark ? 'dark' : 'light'}`],
] as [string, (r: (typeof rows)[number]) => string][])
  for (const k of [...new Set(rows.map(key))].sort()) {
    const of = rows.filter((r) => key(r) === k);
    const hits = of.filter((r) => r.count.app.px);
    if (hits.length)
      console.log(
        title,
        k,
        `${hits.length}/${of.length} pictures`,
        sum((r) => r.count.app.px, of),
        'px',
      );
  }
for (const r of rows
  .filter((x) => x.count.app.px || x.count.app.over)
  .sort((a, b) => b.count.app.px - a.count.app.px))
  console.log(r.id, r.overlap, JSON.stringify(r.count.app));
