/**
 * Step 181 (docs/shower-body-20261223.md 1.1): the shared reading of a saved answer with a standard shower: its
 * render shower (thick part, hose), and a picture's difference to its own wall (Lab).
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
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
  HOSE_FINISH,
  isPhotoShower,
  otherFixtures,
  thickPart,
  type Rect,
} from '../../src/lib/ai-export/hose-finish';
import type { FluxFixture } from '../../src/lib/ai-export/scene-contract';

export const TREES: [string, string][] = (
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
    ['176176', '20261224/app'],
    ['177177', '20261225/app'],
    ['177178', '20261226/app'],
    ['181181', '20261228/app'],
  ] as const
).map(([label, tree]) => [label, `test-results/hose-3d-${tree}`]);

export const rgba = async (f: string): Promise<Pixels> => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
export const gray = async (f: string) => new Uint8Array(await sharp(f).extractChannel(0).raw().toBuffer());
export const json = <T>(f: string) => JSON.parse(readFileSync(f, 'utf8')) as T;
export const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);

const DIFFER = 6;
const CLEAR = 10;
const KEEP = 0.5;

/** The answers of the trees with one standard shower. */
export function* answers(labels: readonly string[]) {
  for (const [label, root] of TREES) {
    if (labels.length && !labels.includes(label)) continue;
    if (!existsSync(join(root, 'original'))) continue;
    for (const file of readdirSync(join(root, 'original')))
      if (/^(rail|set|spray|wall)-.*\.png$/.test(file)) yield { label, root, file, id: file.slice(0, -4) };
  }
}

export async function readScene(root: string, id: string, appDir: string) {
  const dir = join(root, 'scenes', id.replace(/-\d+$/, ''));
  const faces = join(root, `${appDir}-faces`, `${id}.json`);
  if (!existsSync(faces)) return;
  const { frame } = json<{ frame: { dx: number; dy: number; aligned: boolean } }>(faces);
  if (!frame.aligned) return;
  const { fixtures } = json<{ scene: { fixtures: FluxFixture[] } }>(join(dir, 'grounding.json')).scene;
  const shower = fixtures.find((f) => f.kind === 'shower');
  if (!shower || isPhotoShower(shower)) return;
  const { layout } = json<{ layout: FluxInputLayout }>(join(dir, 'layout.json'));
  const mask = {
    ...json<Omit<RegionMask, 'data'>>(join(dir, 'regions.json')),
    data: await gray(join(dir, 'mask.png')),
    outside: await gray(join(dir, 'mask-outside.png')),
  } as RegionMask;
  const capture = await rgba(join(dir, 'capture.png')),
    behind = await rgba(join(dir, 'behind.png')),
    raw = await rgba(join(root, 'original', `${id}.png`));
  const { width: w, height: h } = raw;
  const n = w * h,
    size = { width: w, height: h };
  const move = (from: Uint8ClampedArray | Uint8Array) => {
    const to = new Uint8ClampedArray(n * 4);
    for (let i = 0; i < n; i++) {
      const x = (i % w) - frame.dx,
        y = ((i / w) | 0) - frame.dy;
      if (x < 0 || y < 0 || x >= w || y >= h) continue;
      const u = (y * w + x) * 4;
      for (let c = 0; c < 3; c++) to[i * 4 + c] = from[u + c];
      to[i * 4 + 3] = 255;
    }
    return to;
  };
  const render = move(projectCapture(capture, layout, size).data),
    design = move(projectCapture(behind, layout, size).data);
  const region = shiftMask(projectMask(mask, layout, size), frame.dx, frame.dy);
  const apart = (a: ArrayLike<number>, b: ArrayLike<number>, i: number, j = i) =>
    Math.max(
      Math.abs(a[i * 4] - b[j * 4]),
      Math.abs(a[i * 4 + 1] - b[j * 4 + 1]),
      Math.abs(a[i * 4 + 2] - b[j * 4 + 2]),
    );
  const rect = (f: FluxFixture): Rect => [
    Math.floor(f.box[0] * w + frame.dx),
    Math.floor(f.box[1] * h + frame.dy),
    Math.ceil(f.box[2] * w + frame.dx),
    Math.ceil(f.box[3] * h + frame.dy),
  ];
  const drawn = new Uint8Array(n);
  for (let i = 0; i < n; i++)
    drawn[i] =
      render[i * 4 + 3] && (region.data[i] === FIXTURE_REGION || apart(render, design, i) > DIFFER) ? 1 : 0;
  const other = otherFixtures(
    drawn,
    w,
    h,
    [rect(shower)],
    fixtures.filter((f) => f.kind !== 'shower').map(rect),
    (a, b) => apart(render, render, a, b),
  );
  const box = rect(shower);
  const inBox = (i: number, grow = 0) => {
    const x = i % w,
      y = (i / w) | 0;
    return x >= box[0] - grow && y >= box[1] - grow && x <= box[2] + grow && y <= box[3] + grow;
  };
  const body = new Uint8Array(n);
  for (let i = 0; i < n; i++)
    if (
      inBox(i, 1) &&
      render[i * 4 + 3] &&
      !other[i] &&
      region.data[i] === FIXTURE_REGION &&
      apart(render, design, i) > DIFFER
    )
      body[i] = 1;
  const thick = thickPart(body, w, h);
  const labOf = (d: ArrayLike<number>) => {
    const out = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      if (!inBox(i, 80)) continue;
      const v = rgbToLab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
      for (let c = 0; c < 3; c++) out[i * 3 + c] = v[c];
    }
    return out;
  };
  const Ldesign = labOf(design);
  // Design lines: more than HOSE_FINISH.line off the median L* 7–15 px around.
  const line = new Uint8Array(n);
  const around = (i: number, from: number, to: number, step: number, visit: (j: number) => void) => {
    const x = i % w,
      y = (i / w) | 0;
    for (let dy = -to; dy <= to; dy += step)
      for (let dx = -to; dx <= to; dx += step) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) < from) continue;
        const nx = x + dx,
          ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h) visit(ny * w + nx);
      }
  };
  for (let i = 0; i < n; i++) {
    if (!inBox(i, 60)) continue;
    const v: number[] = [];
    around(i, 7, 15, 3, (j) => v.push(Ldesign[j * 3]));
    if (Math.abs(Ldesign[i * 3] - median(v)) > HOSE_FINISH.line) line[i] = 1;
  }
  const grown = (set: Uint8Array, by: number) => {
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) if (set[i]) around(i, 0, by, 1, (j) => (out[j] = 1));
    return out;
  };
  const nearLine = grown(line, 1),
    nearDrawn = grown(drawn, 2),
    within = grown(body, 24);
  const wall = new Uint8Array(n);
  for (let i = 0; i < n; i++)
    if (
      inBox(i, 55) &&
      design[i * 4 + 3] &&
      !nearLine[i] &&
      !nearDrawn[i] &&
      region.regions[region.data[i] - 1]?.kind === 'wall'
    )
      wall[i] = 1;
  /** The picture's difference to its wall at `at` (Lab), by 1.1. */
  const wallOff = (picture: ArrayLike<number>) => {
    const lab = labOf(picture);
    const memo = new Map<number, [number, number, number]>();
    const shift = (i: number) => {
      // One offset per 3 × 3 cell.
      const cell = (((i / w) | 0) - (((i / w) | 0) % 3)) * w + ((i % w) - ((i % w) % 3));
      const was = memo.get(cell);
      if (was) return was;
      let v: number[][] = [[], [], []];
      for (const reach of [24, 48]) {
        v = [[], [], []];
        around(cell, 0, reach, 3, (j) => {
          if (wall[j]) for (let c = 0; c < 3; c++) v[c].push(lab[j * 3 + c] - Ldesign[j * 3 + c]);
        });
        if (v[0].length >= 8) break;
      }
      const m = v.map((x) => (x.length ? median(x) : 0)) as [number, number, number];
      memo.set(cell, m);
      return m;
    };
    return (i: number): [number, number, number] => {
      const s = shift(i);
      return [0, 1, 2].map((c) => lab[i * 3 + c] - Ldesign[i * 3 + c] - s[c]) as [number, number, number];
    };
  };
  const size3 = (v: [number, number, number]) => Math.hypot(...v);
  const offRender = wallOff(render);
  const contrast = new Float32Array(n);
  for (let i = 0; i < n; i++) if (body[i]) contrast[i] = size3(offRender(i));
  const judged = (i: number) => contrast[i] >= CLEAR;
  /** Shown shares, leftovers and white dots of a picture. */
  const measure = (picture: ArrayLike<number>, off?: ArrayLike<number>) => {
    const at = wallOff(picture);
    let thickPx = 0,
      thickLost = 0,
      hosePx = 0,
      hoseLost = 0,
      outside = 0,
      onOther = 0;
    const lost: number[] = [];
    const bright = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      if (body[i] && judged(i)) {
        const gone = size3(at(i)) < KEEP * contrast[i];
        if (thick[i]) {
          thickPx++;
          if (gone) {
            thickLost++;
            lost.push(i);
          }
        } else {
          hosePx++;
          if (gone) hoseLost++;
        }
      }
      if (off && other[i] && apart(picture, off, i) > DIFFER) onOther++;
      if (!within[i] || nearLine[i]) continue;
      if (!nearDrawn[i] && region.regions[region.data[i] - 1]?.kind === 'wall' && size3(at(i)) >= CLEAR)
        outside++;
      if (inBox(i, 8) && !other[i]) {
        const L = at(i)[0];
        if (L >= 15 && L >= offRender(i)[0] + 10) bright[i] = 1;
      }
    }
    let dots = 0;
    const seen = new Uint8Array(n);
    for (let s = 0; s < n; s++) {
      if (!bright[s] || seen[s]) continue;
      const group = [s];
      seen[s] = 1;
      for (let k = 0; k < group.length; k++)
        around(group[k], 1, 1, 1, (j) => {
          if (bright[j] && !seen[j]) {
            seen[j] = 1;
            group.push(j);
          }
        });
      if (group.length <= 9) dots += group.length;
    }
    return {
      thickPx,
      share: thickPx ? 1 - thickLost / thickPx : NaN,
      hosePx,
      hose: hosePx ? 1 - hoseLost / hosePx : NaN,
      outside,
      dots,
      onOther,
      lost,
    };
  };
  /** 5.1: line px (design lines + 1 px) off the shower and the app's leftovers that `picture` changed. */
  const lineChanged = (app: ArrayLike<number>, picture: ArrayLike<number>) => {
    const at = wallOff(app);
    const isWall = (i: number) => region.regions[region.data[i] - 1]?.kind === 'wall';
    const left = new Uint8Array(n);
    for (let i = 0; i < n; i++)
      if (within[i] && !nearLine[i] && !nearDrawn[i] && isWall(i) && size3(at(i)) >= CLEAR) left[i] = 1;
    const nearLeft = grown(left, 2);
    const px: number[] = [];
    for (let i = 0; i < n; i++)
      if (
        within[i] &&
        nearLine[i] &&
        !nearDrawn[i] &&
        !nearLeft[i] &&
        isWall(i) &&
        apart(app, picture, i) > DIFFER
      )
        px.push(i);
    return px;
  };
  return {
    lineChanged,
    w,
    h,
    n,
    raw,
    capture,
    behind,
    mask,
    layout,
    fixtures,
    shower,
    frame,
    render,
    design,
    box,
    body,
    thick,
    other,
    contrast,
    wallOff,
    size3,
    measure,
  };
}
export type Scene = NonNullable<Awaited<ReturnType<typeof readScene>>>;
