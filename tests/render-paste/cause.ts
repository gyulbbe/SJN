/**
 * Open issue 2-d, step 124 (docs/render-paste-20261205.md), no AI call: where the faults of the C2 render
 * paste (current-refine.ts BASIN_RESHAPE → fixture-shape.ts pasteRenderFixtures) come from, on the saved
 * answers whose basin C2 puts back (step 122: 19 of 103) and on the 9-b dark-wall answers.
 *
 * The finished picture before the paste equals the final outside the render outline (the paste writes
 * only own[i] === k), so from the final (`refined-<suffix>`) and the capture this replays:
 * - the gain the paste used (its ring 2–8 px outside the outline: final ÷ capture, composite.ts lightGain),
 *   and the pasted basin's mean colour against the capture's (b*: + yellow, − blue);
 * - the foot: in the bottom 15% of the render basin, the pixels 1–3 px outside the outline that are more
 *   than 20 L* darker than the capture there (a dark notch), and the pixels 1–3 px inside it (pasted);
 * - the top edge: the same 1–3 px band along the outline's top 15%.
 *
 *   npx tsx tests/render-paste/cause.ts [suffix] [faces suffix]   (default r122; faces: the REFINE_STAGES=1
 *   run whose `refined-<faces>-faces/` holds the model's shift, by default the suffix's own)
 * Output: test-results/render-paste/cause-<suffix>.json and a table on stdout.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  projectCapture,
  projectMask,
  shiftMask,
  type Pixels,
  type RegionMask,
} from '../../src/lib/ai-export/color';
import { lightGain } from '../../src/lib/ai-export/composite';
import type { FluxInputLayout } from '../../src/lib/ai-export/contract';
import { CERAMIC_KINDS, fixtureMask } from '../../src/lib/ai-export/fixture-light';
import type { FluxScene } from '../../src/lib/ai-export/scene-contract';
import { ROOT } from '../side-tile-ai/paths.mjs';

const SUFFIX = process.argv[2] ?? 'r122';
const FACES = process.argv[3] ?? SUFFIX;
const TR = join(ROOT as string, 'test-results');
/** The 19 answers C2 put back in step 122 ([tree/rev, answer, basin fixture]) and 9-b's 2. */
export const RESHAPED: [string, string, number][] = [
  ['basin-shape-20261124/app', 'basin-ped-beige-90-777001', 0],
  ['basin-shape-20261124/app', 'basin-ped-olive-0-424242', 0],
  ['basin-shape-20261124/app', 'basin-ped-olive-0-777001', 0],
  ['basin-shape-20261124/app', 'basin-ped-white-0-424242', 0],
  ['basin-shape-20261124/app', 'basin-ped-white-0-777001', 0],
  ['basin-shape-20261124/app', 'basin-thin-olive-0-424242', 0],
  ['basin-shape-20261124/app', 'basin-thin-olive-0-777001', 0],
  ['olive-name-20261124/n2', 'basin-ped-olive-0-424242', 0],
  ['olive-name-20261124/n2', 'basin-ped-olive-0-777001', 0],
  ['olive-name-20261124/n2', 'basin-thin-olive-0-777001', 0],
  ['cutout-held-20261126/app', 'thin-white-0-424242', 0],
  ['basin-photo/app', 'l-beige-90-424242', 1],
  ['basin-photo/app', 'l-white-90-424242', 1],
  ['basin-photo/app', 'z-olive-0-424242', 1],
  ['basin-photo/app', 'z-olive-90-777001', 1],
  ['basin-photo/app', 'z-white-0-424242', 1],
  ['basin-photo/app', 'z-white-0-777001', 1],
  ['basin-photo/app', 'z-white-90-424242', 1],
  ['basin-photo/app', 'z-white-90-777001', 1],
];
export const DARK_WALL: [string, string, number][] = [
  ['charcoal-20261205/app', 'charcoal-0-424242', 1],
  ['charcoal-20261205/app', 'charcoal-0-777001', 1],
];

async function rgba(file: string): Promise<Pixels> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return {
    width: info.width,
    height: info.height,
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
  };
}
const gray = async (file: string) => new Uint8Array(await sharp(file).extractChannel(0).raw().toBuffer());
const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const f = (t: number) => (t > 216 / 24389 ? Math.cbrt(t) : ((24389 / 27) * t + 16) / 116);
export const lab = (r: number, g: number, b: number) => {
  const [R, G, B] = [lin(r), lin(g), lin(b)];
  const X = (0.4124 * R + 0.3576 * G + 0.1805 * B) / 0.95047,
    Y = 0.2126 * R + 0.7152 * G + 0.0722 * B,
    Z = (0.0193 * R + 0.1192 * G + 0.9505 * B) / 1.08883;
  return [116 * f(Y) - 16, 500 * (f(X) - f(Y)), 200 * (f(Y) - f(Z))];
};

/** The scene's inputs and the render outline of `fixture` on the answer's grid, shifted as refine shifts. */
export async function sceneOf(tree: string, id: string, suffix: string, facesSuffix = suffix) {
  const root = join(TR, tree);
  const dir = join(root, 'scenes', id.replace(/-\d+$/, ''));
  const regions = JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8')) as Omit<RegionMask, 'data'>;
  const mask: RegionMask = { ...regions, data: await gray(join(dir, 'mask.png')) };
  const { layout } = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as {
    layout: FluxInputLayout;
  };
  const { scene } = JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')) as { scene: FluxScene };
  const final = await rgba(join(root, `refined-${suffix}`, `${id}.png`));
  const faces = JSON.parse(
    readFileSync(join(root, `refined-${facesSuffix}-faces`, `${id}.json`), 'utf8'),
  ) as {
    frame: { dx: number; dy: number };
  };
  const { dx, dy } = faces.frame;
  const size = { width: final.width, height: final.height };
  const render = shiftMask(projectMask(mask, layout, size), dx, dy);
  const capture = projectCapture(await rgba(join(dir, 'capture.png')), layout, size);
  return { root, dir, final, capture, render, layout, fixtures: scene.fixtures ?? [], dx, dy, size };
}

export async function measure(
  tree: string,
  id: string,
  fixture: number,
  suffix: string,
  facesSuffix = suffix,
) {
  const s = await sceneOf(tree, id, suffix, facesSuffix);
  const { width, height } = s.size;
  const n = width * height;
  const own = fixtureMask(s.render, s.fixtures).mask.data;
  const chosen = s.fixtures
    .map((x, index) => ({ x, index }))
    .filter(({ x }) => x.box && CERAMIC_KINDS.includes(x.kind));
  const k = chosen.findIndex((c) => c.index === fixture) + 1;
  if (!k) throw new Error(`${tree} ${id}: fixture ${fixture} not a ceramic`);
  // Signed steps from the outline: + outside, − inside (1–8).
  const outside = new Int8Array(n).fill(127),
    inside = new Int8Array(n).fill(127);
  const grow = (seed: (i: number) => boolean, into: Int8Array, allowed: (i: number) => boolean) => {
    let front: number[] = [];
    for (let i = 0; i < n; i++)
      if (seed(i)) {
        into[i] = 0;
        front.push(i);
      }
    for (let step = 1; step <= 8 && front.length; step++) {
      const next: number[] = [];
      for (const i of front)
        for (const j of [i - 1, i + 1, i - width, i + width]) {
          if (j < 0 || j >= n || into[j] !== 127 || !allowed(j)) continue;
          into[j] = step;
          next.push(j);
        }
      front = next;
    }
  };
  grow(
    (i) => own[i] === k,
    outside,
    (i) => own[i] !== k,
  );
  grow(
    (i) => own[i] !== k,
    inside,
    (i) => own[i] === k,
  );
  let top = height,
    bottom = -1;
  for (let i = 0; i < n; i++)
    if (own[i] === k) {
      const y = Math.floor(i / width);
      if (y < top) top = y;
      if (y > bottom) bottom = y;
    }
  const tall = bottom - top + 1;
  const from = (i: number) => {
    const x = (i % width) - s.dx,
      y = Math.floor(i / width) - s.dy;
    return x < 0 || y < 0 || x >= width || y >= height ? -1 : y * width + x;
  };
  const L = (p: Pixels, i: number) => lab(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]);
  const band = (rows: (y: number) => boolean) => {
    const r = { outsideDark: 0, outside: 0, insideDark: 0, inside: 0 };
    for (let i = 0; i < n; i++) {
      if (!rows(Math.floor(i / width))) continue;
      const j = from(i);
      if (j < 0) continue;
      const d = L(s.final, i)[0] - L(s.capture, j)[0];
      if (outside[i] >= 1 && outside[i] <= 3) {
        r.outside++;
        if (d < -20) r.outsideDark++;
      } else if (inside[i] >= 1 && inside[i] <= 3) {
        r.inside++;
        if (d < -20) r.insideDark++;
      }
    }
    return r;
  };
  // The paste's gain, replayed from its ring (2–8 px outside, a face of the render).
  const model = [0, 0, 0],
    ours = [0, 0, 0];
  let count = 0;
  for (let i = 0; i < n; i++) {
    if (outside[i] < 2 || outside[i] > 8 || !s.render.data[i] || s.render.data[i] === 255) continue;
    const j = from(i);
    if (j < 0) continue;
    for (let c = 0; c < 3; c++) {
      model[c] += lin(s.final.data[i * 4 + c]);
      ours[c] += lin(s.capture.data[j * 4 + c]);
    }
    count++;
  }
  const gain = lightGain(model, ours, count);
  // The pasted basin's colour against the capture's (inside 4+ px from the edge).
  const sum = { final: [0, 0, 0], capture: [0, 0, 0] };
  let m = 0;
  for (let i = 0; i < n; i++) {
    if (own[i] !== k || inside[i] < 4) continue;
    const j = from(i);
    if (j < 0) continue;
    const a = L(s.final, i),
      b = L(s.capture, j);
    for (let c = 0; c < 3; c++) {
      sum.final[c] += a[c];
      sum.capture[c] += b[c];
    }
    m++;
  }
  const mean = (v: number[]) => v.map((x) => +(x / Math.max(1, m)).toFixed(1));
  return {
    tree,
    id,
    fixture,
    kind: s.fixtures[fixture].kind,
    gain: gain.map((g) => +g.toFixed(3)),
    ring: count,
    colour: { capture: mean(sum.capture), final: mean(sum.final) },
    foot: band((y) => y > bottom - 0.15 * tall && y <= bottom + 3),
    top: band((y) => y >= top - 3 && y < top + 0.15 * tall),
  };
}

if (import.meta.url.endsWith(process.argv[1]?.replace(/\\/g, '/').split('/').pop() ?? '')) {
  const rows = [];
  for (const [tree, id, fixture] of [...RESHAPED, ...DARK_WALL]) {
    if (
      !existsSync(join(TR, tree, `refined-${FACES}-faces`, `${id}.json`)) ||
      !existsSync(join(TR, tree, `refined-${SUFFIX}`, `${id}.png`))
    ) {
      console.log(`${tree} ${id}: no refined-${SUFFIX} or refined-${FACES}-faces (REFINE_STAGES=1)`);
      continue;
    }
    rows.push(await measure(tree, id, fixture, SUFFIX, FACES));
  }
  mkdirSync(join(TR, 'render-paste'), { recursive: true });
  writeFileSync(join(TR, 'render-paste', `cause-${SUFFIX}.json`), JSON.stringify(rows, null, 1));
  for (const r of rows)
    console.log(
      `${(r.tree.split('/')[0].slice(0, 12) + ' ' + r.id).padEnd(46)} gain ${r.gain.join('/')} b* ${r.colour.capture[2]}→${r.colour.final[2]} L ${r.colour.capture[0]}→${r.colour.final[0]}  foot out ${r.foot.outsideDark}/${r.foot.outside} in ${r.foot.insideDark}/${r.foot.inside}  top out ${r.top.outsideDark}/${r.top.outside} in ${r.top.insideDark}/${r.top.inside}`,
    );
}
