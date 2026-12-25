/**
 * Trial (step 189, backlog 63, docs/band-wall-20261224.md 7절; off in the app): a toilet or basin the model
 * drew in nearly the design's shape but 20–46 px beside its place. Its cut-out then overlaps the render's
 * outline too little to be used (fixture-outline.ts MIN_IOU), so the render's outline cut the model's fixture
 * straight and kept a piece of the model's wall behind it. Before any finishing step:
 *
 * - M1: the model's fixture (and its cut-out) goes back to the design's place, and what it leaves is filled
 *   with the render without its fixtures, moved to the model's own colour of that face;
 * - M1s: M1, its size fitted too (one ratio, about the middle of its foot);
 * - M2: the model's picture stays, and the render's fixture (picture, regions and box) goes to the model's place.
 */
import {
  FIXTURE_REGION,
  projectCapture,
  projectMask,
  shiftMask,
  type Pixels,
  type RegionMask,
} from './color';
import type { FluxInputLayout } from './contract';
import type { Cut } from './fixture-outline';
import type { FluxFixture } from './scene-contract';

export type MovedMode = 'M1' | 'M1s' | 'M2';
export type MovedProducts = { mode: MovedMode; overlap?: number };
/** Only these kinds; the scan of 559 saved answers found no moved bath. */
export const MOVED_KINDS: readonly FluxFixture['kind'][] = ['toilet', 'basin'];
/** Today's overlap under this (MIN_IOU), at least that once moved, and the areas' ratio within these. */
export const MOVED_BELOW = 0.6;
export const MOVED_OVERLAP = 0.8;
export const MOVED_RATIO = [0.8, 1.3] as const;
/** A neighbour whose box meets the fixture's goes along when the same move betters its own overlap by this. */
const ALONG_GAIN = 0.05;
/** The search's reach in result pixels, and M1s's sizes. */
const REACH = { x: 60, y: 32 };
const SIZES = [0.85, 0.875, 0.9, 0.925, 0.95, 0.975, 1, 1.025, 1.05, 1.075, 1.1, 1.125, 1.15];
/** Result pixels at a cut-out's border that hold some of the model's own background. */
const RIM = 2;
/** Over so many pixels the wall put back around a moved fixture turns into the model's. */
const FADE = 16;
/** A piece of the cut-out apart from the fixture and under this share of it does not move along. */
const LOOSE_SHARE = 0.02;
/** joints.ts MIN_SHARE and color.ts MIN_REGION_SHARE. */
const FACE_SHARE = 0.01;

export type MovedGroup = {
  fixtures: number[];
  /** Result pixels from the design's place to where the model drew it. */
  dx: number;
  dy: number;
  /** The design's size over the model's (M1s; 1 otherwise). */
  size: number;
  /** The leading fixture's overlap now, moved, and moved and sized. */
  before: number;
  after: number;
  sized: number;
  ratio: number;
};
type Box = [number, number, number, number];
/** A fixture's silhouettes in the result, on a window both lie in. */
type Pair = {
  fixture: number;
  box: Box;
  x: number;
  y: number;
  width: number;
  height: number;
  cut: Uint8Array;
  render: Uint8Array;
  cutArea: number;
  renderArea: number;
};
type Shift = { dx: number; dy: number };

function pairs(input: {
  cuts: readonly Cut[];
  renderMask: RegionMask;
  fixtures: readonly FluxFixture[];
  shift: Shift;
}): Pair[] {
  const { cuts, renderMask, fixtures, shift } = input;
  const { width: W, height: H } = renderMask;
  const out: Pair[] = [];
  for (const c of cuts) {
    const f = fixtures[c.fixture];
    if (!f?.box || !MOVED_KINDS.includes(f.kind)) continue;
    const box: Box = [
      Math.max(0, Math.floor(f.box[0] * W) + shift.dx - 1),
      Math.max(0, Math.floor(f.box[1] * H) + shift.dy - 1),
      Math.min(W, Math.ceil(f.box[2] * W) + shift.dx + 1),
      Math.min(H, Math.ceil(f.box[3] * H) + shift.dy + 1),
    ];
    const x = Math.min(c.left, box[0]),
      y = Math.min(c.top, box[1]);
    const width = Math.max(c.left + c.width, box[2]) - x,
      height = Math.max(c.top + c.height, box[3]) - y;
    const cut = new Uint8Array(width * height),
      render = new Uint8Array(width * height);
    let cutArea = 0,
      renderArea = 0;
    for (let v = 0; v < c.height; v++)
      for (let u = 0; u < c.width; u++)
        if (c.alpha[v * c.width + u] >= 128) {
          cut[(c.top - y + v) * width + c.left - x + u] = 1;
          cutArea++;
        }
    for (let v = box[1]; v < box[3]; v++)
      for (let u = box[0]; u < box[2]; u++)
        if (renderMask.data[v * W + u] === FIXTURE_REGION) {
          render[(v - y) * width + u - x] = 1;
          renderArea++;
        }
    if (cutArea < 200 || renderArea < 800) continue;
    out.push({ fixture: c.fixture, box, x, y, width, height, cut, render, cutArea, renderArea });
  }
  return out;
}

/** The overlap of the cut-out moved back by (dx, dy) with the render's fixture, reading every `step` px. */
function overlap(p: Pair, dx: number, dy: number, step = 1): number {
  let both = 0,
    mine = 0,
    other = 0;
  for (let v = 0; v < p.height; v += step)
    for (let u = 0; u < p.width; u += step) {
      const r = p.render[v * p.width + u];
      if (r) other++;
      const su = u + dx,
        sv = v + dy;
      const c = su >= 0 && sv >= 0 && su < p.width && sv < p.height ? p.cut[sv * p.width + su] : 0;
      if (c) mine++;
      if (c && r) both++;
    }
  // What the move takes out of the window still counts as the cut-out's.
  mine = Math.max(mine, p.cutArea / (step * step));
  return both / Math.max(1, mine + other - both);
}

function bestMove(p: Pair): { dx: number; dy: number; iou: number } {
  let best = { dx: 0, dy: 0, iou: -1 };
  const look = (cx: number, cy: number, rx: number, ry: number, by: number, step: number) => {
    let found = { dx: cx, dy: cy, iou: -1 };
    for (let dy = cy - ry; dy <= cy + ry; dy += by)
      for (let dx = cx - rx; dx <= cx + rx; dx += by) {
        if (Math.abs(dx) > REACH.x || Math.abs(dy) > REACH.y) continue;
        const iou = overlap(p, dx, dy, step);
        if (iou > found.iou) found = { dx, dy, iou };
      }
    best = found;
  };
  look(0, 0, REACH.x, REACH.y, 4, 4);
  look(best.dx, best.dy, 4, 4, 2, 2);
  look(best.dx, best.dy, 1, 1, 1, 1);
  return best;
}

/** `p` with its cut-out drawn `size` times as large about (cx, cy) of its window. */
function sizedPair(p: Pair, size: number, cx: number, cy: number): Pair {
  const cut = new Uint8Array(p.cut.length);
  let cutArea = 0;
  for (let v = 0; v < p.height; v++)
    for (let u = 0; u < p.width; u++) {
      const su = Math.round(cx + (u - cx) / size),
        sv = Math.round(cy + (v - cy) / size);
      if (su < 0 || sv < 0 || su >= p.width || sv >= p.height || !p.cut[sv * p.width + su]) continue;
      cut[v * p.width + u] = 1;
      cutArea++;
    }
  return { ...p, cut, cutArea };
}

/** The middle of the cut-out's lowest row, in the result. */
function foot(p: Pair): { x: number; y: number } {
  for (let v = p.height - 1; v >= 0; v--) {
    let from = -1,
      to = -1;
    for (let u = 0; u < p.width; u++)
      if (p.cut[v * p.width + u]) {
        if (from < 0) from = u;
        to = u;
      }
    if (from >= 0) return { x: p.x + (from + to) / 2, y: p.y + v };
  }
  return { x: p.x, y: p.y };
}

/** The fixtures the model drew beside their place, with those that moved along. */
export function findMoved(input: {
  cuts: readonly Cut[];
  /** The render's regions at the result's size, moved by the model's shift of the whole picture. */
  renderMask: RegionMask;
  fixtures: readonly FluxFixture[];
  shift: Shift;
  overlap?: number;
  size?: boolean;
}): { groups: MovedGroup[]; feet: { x: number; y: number }[] } {
  const all = pairs(input);
  const now = new Map(all.map((p) => [p.fixture, overlap(p, 0, 0)]));
  const taken = new Set<number>();
  const groups: MovedGroup[] = [],
    feet: { x: number; y: number }[] = [];
  const found = all
    .filter((p) => now.get(p.fixture)! < MOVED_BELOW)
    .map((p) => ({ p, best: bestMove(p), ratio: p.cutArea / p.renderArea }))
    .filter(
      ({ best, ratio }) =>
        best.iou >= (input.overlap ?? MOVED_OVERLAP) && ratio >= MOVED_RATIO[0] && ratio <= MOVED_RATIO[1],
    )
    .sort((a, b) => b.p.renderArea - a.p.renderArea);
  for (const { p, best, ratio } of found) {
    if (taken.has(p.fixture)) continue;
    const fixtures = [p.fixture];
    for (const q of all) {
      if (q === p || taken.has(q.fixture)) continue;
      const meets = q.box[0] < p.box[2] && p.box[0] < q.box[2] && q.box[1] < p.box[3] && p.box[1] < q.box[3];
      if (meets && overlap(q, best.dx, best.dy) >= now.get(q.fixture)! + ALONG_GAIN) fixtures.push(q.fixture);
    }
    for (const k of fixtures) taken.add(k);
    let { dx, dy } = best;
    let size = 1,
      sized = best.iou;
    const at = foot(p);
    if (input.size)
      for (const s of SIZES) {
        if (s === 1) continue;
        const q = sizedPair(p, s, at.x - p.x, at.y - p.y);
        for (let ey = -6; ey <= 6; ey += 2)
          for (let ex = -16; ex <= 16; ex += 2) {
            const iou = overlap(q, best.dx + ex, best.dy + ey, 2);
            if (iou > sized + 0.002) {
              sized = iou;
              size = s;
              dx = best.dx + ex;
              dy = best.dy + ey;
            }
          }
      }
    groups.push({ fixtures, dx, dy, size, before: now.get(p.fixture)!, after: best.iou, sized, ratio });
    feet.push(at);
  }
  return { groups, feet };
}

/** One channel or alpha at (x, y) between its pixels; 0 outside. */
function sample(data: ArrayLike<number>, w: number, h: number, x: number, y: number, n = 1, c = 0) {
  const x0 = Math.floor(x),
    y0 = Math.floor(y),
    fx = x - x0,
    fy = y - y0;
  const at = (u: number, v: number) => (u < 0 || v < 0 || u >= w || v >= h ? 0 : data[(v * w + u) * n + c]);
  if (!fx && !fy) return at(x0, y0);
  return (
    (at(x0, y0) * (1 - fx) + at(x0 + 1, y0) * fx) * (1 - fy) +
    (at(x0, y0 + 1) * (1 - fx) + at(x0 + 1, y0 + 1) * fx) * fy
  );
}

type Scene = {
  raw: Pixels;
  capture: Pixels;
  mask: RegionMask;
  layout: FluxInputLayout;
  fixtures: readonly FluxFixture[];
  behind?: { image: Pixels; mask: RegionMask };
  cuts?: readonly Cut[];
};

/** `input` with its moved fixtures put right; the same object when there is none. */
export function placeMoved<T extends Scene>(
  input: T,
  frame: { aligned: boolean; dx: number; dy: number },
  moved: MovedProducts,
): { input: T; groups: MovedGroup[] } {
  const { cuts, behind, raw, layout } = input;
  if (!frame.aligned || !cuts?.length || !behind) return { input, groups: [] };
  const shift = { dx: frame.dx, dy: frame.dy };
  const size = { width: raw.width, height: raw.height };
  const renderMask = shiftMask(projectMask(input.mask, layout, size), shift.dx, shift.dy);
  const { groups, feet } = findMoved({
    cuts,
    renderMask,
    fixtures: input.fixtures,
    shift,
    ...(moved.overlap !== undefined ? { overlap: moved.overlap } : {}),
    size: moved.mode === 'M1s',
  });
  if (!groups.length) return { input, groups };
  if (moved.mode === 'M2') return { input: renderToModel(input, groups, behind), groups };
  return { input: modelToRender(input, groups, feet, behind, renderMask, shift), groups };
}

/** M1, M1s. */
function modelToRender<T extends Scene>(
  input: T,
  groups: readonly MovedGroup[],
  feet: readonly { x: number; y: number }[],
  behind: NonNullable<Scene['behind']>,
  renderMask: RegionMask,
  shift: Shift,
): T {
  const { raw, layout, fixtures } = input;
  const cuts = input.cuts!;
  const { width, height } = raw;
  const n = width * height;
  const empty = projectCapture(behind.image, layout, raw);
  const faces = shiftMask(projectMask(behind.mask, layout, raw), shift.dx, shift.dy).data;
  const emptyAt = (i: number, c: number) => {
    const x = Math.max(0, Math.min(width - 1, (i % width) - shift.dx)),
      y = Math.max(0, Math.min(height - 1, Math.floor(i / width) - shift.dy));
    return empty.data[(y * width + x) * 4 + c];
  };
  // Every cut-out's pixels: what is no wall of the model's.
  const drawn = new Uint8Array(n);
  for (const cut of cuts)
    for (let y = 0; y < cut.height; y++)
      for (let x = 0; x < cut.width; x++)
        if (cut.alpha[y * cut.width + x]) drawn[(cut.top + y) * width + cut.left + x] = 1;
  // Each face's own colour in the model's picture against the render's: a median per channel. A face too small
  // for the steps to put back its joints and colour (FACE_SHARE) takes the render's as it is.
  const offsets = new Map<number, [number, number, number]>();
  const offsetOf = (label: number) => {
    const known = offsets.get(label);
    if (known) return known;
    const counts = [0, 1, 2].map(() => new Uint32Array(511));
    let total = 0;
    for (let i = 0; i < n; i++) {
      if (faces[i] !== label || drawn[i] || renderMask.data[i] !== label) continue;
      for (let c = 0; c < 3; c++) counts[c][Math.round(raw.data[i * 4 + c] - emptyAt(i, c)) + 255]++;
      total++;
    }
    const median = counts.map((count) => {
      let sum = 0;
      for (let k = 0; k < 511; k++)
        if ((sum += count[k]) * 2 >= total) return total >= n * FACE_SHARE ? k - 255 : 0;
      return 0;
    }) as [number, number, number];
    offsets.set(label, median);
    return median;
  };
  const data = new Uint8ClampedArray(raw.data);
  let outCuts: Cut[] = [...cuts];
  const pastes: {
    alpha: Uint8Array;
    apart: Uint8Array;
    colour: Uint8ClampedArray;
    group: MovedGroup;
    foot: (typeof feet)[0];
  }[] = [];
  groups.forEach((group, index) => {
    const alpha = new Uint8Array(n);
    const others = new Uint8Array(n);
    for (const cut of cuts) {
      const mine = group.fixtures.includes(cut.fixture);
      const into = mine ? alpha : others;
      if (!mine && !fixtures[cut.fixture]) continue;
      for (let y = 0; y < cut.height; y++)
        for (let x = 0; x < cut.width; x++) {
          const i = (cut.top + y) * width + cut.left + x;
          into[i] = Math.max(into[i], cut.alpha[y * cut.width + x]);
        }
    }
    // The wall and floor around it (its cut-outs' windows, fading out at their border) are the empty render in
    // the model's colour of the face: the place it leaves, and the shadow and reflection it had there.
    const weight = new Float32Array(n);
    for (const cut of cuts) {
      if (!group.fixtures.includes(cut.fixture)) continue;
      const right = cut.left + cut.width,
        bottom = cut.top + cut.height;
      for (let y = cut.top; y < bottom; y++)
        for (let x = cut.left; x < right; x++) {
          // A window that ends at the picture's border does not fade there.
          const inside = Math.min(
            cut.left ? x - cut.left + 1 : FADE,
            right < width ? right - x : FADE,
            cut.top ? y - cut.top + 1 : FADE,
            bottom < height ? bottom - y : FADE,
          );
          const i = y * width + x;
          weight[i] = Math.max(weight[i], Math.min(1, inside / FADE));
        }
    }
    const near = grow(alpha, width, height, RIM + 1);
    const apart = looseParts(alpha, width, height);
    for (let i = 0; i < n; i++) if (apart[i]) alpha[i] = 0;
    const kept = grow(others, width, height, RIM);
    for (let i = 0; i < n; i++) {
      const w = near[i] ? 1 : weight[i];
      if (!w || (kept[i] && alpha[i] < 128)) continue;
      const face = faces[i] && faces[i] !== FIXTURE_REGION;
      // The backdrop is already the render's, but for what the fixture covered itself: the room's last row or
      // column counts as backdrop too, and beside the fixture it keeps the model's line.
      if (!face && !alpha[i]) continue;
      const o = face ? offsetOf(faces[i]) : [0, 0, 0];
      for (let c = 0; c < 3; c++) data[i * 4 + c] = w * (emptyAt(i, c) + o[c]) + (1 - w) * data[i * 4 + c];
    }
    pastes.push({ alpha, apart, colour: withoutRim(raw, alpha), group, foot: feet[index] });
  });
  for (const { alpha, apart, colour, group, foot: at } of pastes) {
    // A result pixel shows the model's pixel at `from`.
    const from = (x: number, y: number) => ({
      x: at.x + (x + group.dx - at.x) / group.size,
      y: at.y + (y + group.dy - at.y) / group.size,
    });
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        const s = from(x, y);
        const a = sample(alpha, width, height, s.x, s.y) / 255;
        if (!a) continue;
        const i = y * width + x;
        for (let c = 0; c < 3; c++)
          data[i * 4 + c] = a * sample(colour, width, height, s.x, s.y, 4, c) + (1 - a) * data[i * 4 + c];
      }
    outCuts = outCuts.map((cut) => {
      if (!group.fixtures.includes(cut.fixture)) return cut;
      const next = new Uint8Array(cut.alpha.length);
      const own = cut.alpha.map((a, k) =>
        apart[(cut.top + Math.floor(k / cut.width)) * width + cut.left + (k % cut.width)] ? 0 : a,
      );
      for (let y = 0; y < cut.height; y++)
        for (let x = 0; x < cut.width; x++) {
          const s = from(cut.left + x, cut.top + y);
          next[y * cut.width + x] = Math.round(
            sample(own, cut.width, cut.height, s.x - cut.left, s.y - cut.top),
          );
        }
      return { ...cut, alpha: next };
    });
  }
  return { ...input, raw: { width, height, data }, cuts: outCuts };
}

/**
 * Small pieces of the cut-out apart from the fixture (a valve on the model's wall, an end of the basin behind
 * a tank): moved without the wall they were on they would hang in the air, so they stay out.
 */
function looseParts(alpha: Uint8Array, width: number, height: number): Uint8Array {
  const label = new Int32Array(alpha.length);
  const sizes = [0];
  const stack: number[] = [];
  for (let s = 0; s < alpha.length; s++) {
    if (alpha[s] < 128 || label[s]) continue;
    const id = sizes.push(0) - 1;
    label[s] = id;
    stack.push(s);
    while (stack.length) {
      const i = stack.pop()!;
      sizes[id]++;
      const x = i % width,
        y = (i - x) / width;
      for (let v = Math.max(0, y - 1); v <= Math.min(height - 1, y + 1); v++)
        for (let u = Math.max(0, x - 1); u <= Math.min(width - 1, x + 1); u++) {
          const j = v * width + u;
          if (alpha[j] >= 128 && !label[j]) {
            label[j] = id;
            stack.push(j);
          }
        }
    }
  }
  const most = sizes.reduce((a, b) => Math.max(a, b), 0);
  // The faint pixels go with the solid ones they border.
  const solid = Uint8Array.from(label, (id) => (id && sizes[id] >= most * LOOSE_SHARE ? 1 : 0));
  const near = grow(solid, width, height, RIM + 1);
  return near.map((v) => (v ? 0 : 1));
}

/** Pixels within `by` px (chessboard) of a pixel `alpha` holds. */
function grow(alpha: Uint8Array, width: number, height: number, by: number): Uint8Array {
  const across = new Uint8Array(alpha.length),
    out = new Uint8Array(alpha.length);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (alpha[y * width + x])
        across.fill(1, y * width + Math.max(0, x - by), y * width + Math.min(width, x + by + 1));
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (across[y * width + x])
        for (let v = Math.max(0, y - by); v <= Math.min(height - 1, y + by); v++) out[v * width + x] = 1;
  return out;
}

/** `raw` with the RIM px at the cut-out's border (and past it) in the colour of the fixture inside. */
function withoutRim(raw: Pixels, alpha: Uint8Array): Uint8ClampedArray {
  const { width, height } = raw;
  const open = new Uint8Array(alpha.length);
  for (let i = 0; i < alpha.length; i++) open[i] = alpha[i] < 250 ? 1 : 0;
  const rim = grow(open, width, height, RIM);
  const out = new Uint8ClampedArray(raw.data);
  const reach = RIM + 3;
  const touched = grow(alpha, width, height, 1);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!touched[i] || !rim[i]) continue;
      let weight = 0;
      const sum = [0, 0, 0];
      for (let v = Math.max(0, y - reach); v <= Math.min(height - 1, y + reach); v++)
        for (let u = Math.max(0, x - reach); u <= Math.min(width - 1, x + reach); u++) {
          const j = v * width + u;
          if (rim[j] || !alpha[j]) continue;
          const w = 1 / ((u - x) ** 2 + (v - y) ** 2) ** 2;
          weight += w;
          for (let c = 0; c < 3; c++) sum[c] += w * raw.data[j * 4 + c];
        }
      // A part thinner than the rim (a tap) keeps its own colour.
      if (weight) for (let c = 0; c < 3; c++) out[i * 4 + c] = sum[c] / weight;
    }
  return out;
}

/** M2. */
function renderToModel<T extends Scene>(
  input: T,
  groups: readonly MovedGroup[],
  behind: NonNullable<Scene['behind']>,
): T {
  const { raw, layout } = input;
  let { fixtures } = input;
  const capture = { ...input.capture, data: new Uint8ClampedArray(input.capture.data) };
  const mask = { ...input.mask, data: new Uint8Array(input.mask.data) };
  const inCapture = {
    x: layout.width / raw.width / layout.scale,
    y: layout.height / raw.height / layout.scale,
  };
  for (const group of groups) {
    // Boxes are shares of the model's input, the capture lies within it.
    const boxes = group.fixtures.map((k) => fixtures[k].box!);
    const held = (px: number, py: number, w: number, h: number) => {
      const x = (layout.x + ((px + 0.5) / w) * layout.contentWidth) / layout.width,
        y = (layout.y + ((py + 0.5) / h) * layout.contentHeight) / layout.height;
      const e = 0.002;
      return boxes.some((b) => x >= b[0] - e && x <= b[2] + e && y >= b[1] - e && y <= b[3] + e);
    };
    const go = (
      w: number,
      h: number,
      n: number,
      out: Uint8Array | Uint8ClampedArray,
      from: ArrayLike<number>,
      back: ArrayLike<number>,
    ) => {
      const kx = w / input.capture.width,
        ky = h / input.capture.height;
      const dx = Math.round(group.dx * inCapture.x * kx),
        dy = Math.round(group.dy * inCapture.y * ky);
      const { width: mw, height: mh } = input.mask;
      const mine = (x: number, y: number) =>
        held(x, y, w, h) &&
        input.mask.data[
          Math.min(mh - 1, Math.floor(((y + 0.5) * mh) / h)) * mw +
            Math.min(mw - 1, Math.floor(((x + 0.5) * mw) / w))
        ] === FIXTURE_REGION;
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++)
          if (mine(x, y)) for (let c = 0; c < n; c++) out[(y * w + x) * n + c] = back[(y * w + x) * n + c];
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const tx = x + dx,
            ty = y + dy;
          if (tx < 0 || ty < 0 || tx >= w || ty >= h || !mine(x, y)) continue;
          for (let c = 0; c < n; c++) out[(ty * w + tx) * n + c] = from[(y * w + x) * n + c];
        }
    };
    go(capture.width, capture.height, 4, capture.data, input.capture.data, behind.image.data);
    go(mask.width, mask.height, 1, mask.data, input.mask.data, behind.mask.data);
    fixtures = fixtures.map((f, k) =>
      f.box && group.fixtures.includes(k)
        ? {
            ...f,
            box: [
              f.box[0] + group.dx / raw.width,
              f.box[1] + group.dy / raw.height,
              f.box[2] + group.dx / raw.width,
              f.box[3] + group.dy / raw.height,
            ] as Box,
          }
        : f,
    );
  }
  return { ...input, capture, mask, fixtures };
}
