/**
 * Putting the design's tile joints back on a FLUX result (no AI call; docs/tile-ai-trials-20261113.md,
 * adopted 2026-11-14). In the 496 px model input a 2 mm joint is about 0.2 px, so the model often
 * re-lays a wall at another tile size, turns a staggered bond into a grid or leaves a printed tile
 * plain. On each wall and floor with joints the result keeps only its broad light and colour (a blur
 * wider than a joint) and the render's fine detail (its luminance over its own blur) is multiplied back
 * in. Until 2026-11-15 only faces whose joints drifted were; now every face with joints is, because a
 * face can keep its grid and still lose the fine lines, veins or waves inside its tiles, which no score
 * tells apart from the model's own texture (docs/tile-pattern-trials-20261115.md).
 *
 * Each face's joint score is still measured against a second capture of the same frame with every
 * joint drawn wide enough to see in the model input (`widenJoints`); a face without joints in the
 * design gets none and stays the model's, as do fixtures and the backdrop.
 *
 * Since 2026-11-15 a restored face also keeps only a quarter of the model's own light shape against
 * the render's (`RESTORE_LIGHT_KEEP`): the model drew sun-like streaks, big shadows and glare the
 * render's one ceiling light does not have, and the reviewer chose the quarter over today's light in
 * 15 of 16 and 8 of 8 unseen pictures (docs/ai-light-20261115.md).
 *
 * Since 2026-11-21 (docs/wall-glare-20261121.md) the light and detail come from the room drawn with
 * less gloss when the capture has it (GLARE_SOFT_ROUGHNESS), so a glossy wall's reflection of the
 * ceiling light is not put back, and a lump of the finished broad light is cut to GLARE_LIGHT_CAP over
 * its surroundings (the glow the model drew there); blind 4 better, 9 the same, 0 worse.
 */
import type { RenderSnapshot } from '../types';
import {
  FIXTURE_REGION,
  projectCapture,
  projectMask,
  rgbToLab,
  shiftMask,
  type Pixels,
  type RegionMask,
} from './color';
import type { FluxInputLayout } from './contract';

/** The widened capture's joints are at least this wide in the model input (pixels). */
export const JOINT_MIN_INPUT_PX = 1.25;
/**
 * A face whose joint score is under this is restored: every face with joints since 2026-11-15 (0.3
 * before, which let faces that kept their grid but lost the pattern inside their tiles go).
 */
export const RESTORE_BELOW = Infinity;
/** The blur that separates broad light from joints, as a share of the picture's width. */
export const LIGHT_BLUR = 0.012;
/**
 * Where a restored face meets something else, how much that counts as the face, so the face is
 * restored up to it (1) instead of fading to the model's own pixels over its last few pixels (0, the
 * default). docs/fixture-shadows-20261118.md: by a fixture the model's pixels there are its contact
 * shadow (a dark outline round the fixture), by the backdrop the white the model left where it drew
 * the room a few pixels short, where two faces meet a white or dark line it drew along the corner.
 * With `backdrop`, a face's pixels within 3 px of the backdrop also give no light (that white would
 * glow into the wall).
 */
export type FaceRims = { fixture: number; backdrop: boolean; faces: boolean };
/** The rims today's method uses on the model's own fixture outline (current-refine.ts). */
export const OUTLINE_RIMS: FaceRims = { fixture: 0.5, backdrop: true, faces: true };

/** How far the model's own detail (aiDetail) may darken or lighten its light; the render's darkens as far. */
export const DETAIL_RANGE = [0.55, 1.5] as const;
/**
 * How far the render's detail may lighten the light (docs/glossy-tile-20261121.md, 2026-11-21): a
 * light grout on a black or charcoal tile is about 5 × the face's broad light, and at 1.5 it went dark
 * (blind 2/6/0, both better on black tiles).
 */
export const DETAIL_MAX = 6;
/**
 * docs/wall-glare-20261121.md (2026-11-21): a restored face's finished broad light (the model's
 * quarter and the render's rest) may stand at most this share over its surroundings, so the glow the
 * model drew where a glossy wall faces the ceiling light (and what is left of the render's) goes. The
 * joints and the render's detail stay.
 */
export const GLARE_LIGHT_CAP = 0.02;
/**
 * The render the faces' light and detail come from is drawn with every non-metal surface at least
 * this rough (RoomViewerRenderer.exportLayers `roughness`): without the glossy tiles' reflection of
 * the ceiling light, which the joints step otherwise put back on the result.
 */
export const GLARE_SOFT_ROUGHNESS = 0.6;

/**
 * How a restored face takes the design's colour (docs/grout-colour-20261223.md; today's method has both on,
 * current-refine.ts `tuning.groutColour`, `tuning.lightTint`; the empty-room composite neither).
 *   groutColour 'g2'  the design's fine colour, which one luminance ratio loses (a grout that differs from its tile
 *                     in colour only ends as the wall's): the lightness of that ratio, a* and b* the light's plus
 *                     the design's own difference to its blur
 *   lightTint 't1'    the broad light's colour, where the model's reflections leave blotches: the design's broad
 *                     a*, b* moved by one value a face (the model's mean, which the colour step takes out and reports)
 */
export type FaceColour = { groutColour?: 'g2'; lightTint?: 't1' };

/**
 * A face the model painted with another tile (a light wall drawn black; backlog 62, docs/band-wall-20261224.md,
 * R2; the app since step 190). Its light is no light of the design's tile: the design's detail times it vanished
 * on a black wall, and the colour step then lifted the plain rest to one flat panel. A face with at least
 * FAR_SHARE of its cells far off (FAR_CELL) is the design's render, small faces too (under MIN_SHARE they are not
 * restored at all). On the faces `keys` names (the walls of a room with a region or walls of different tiles)
 * with at least NEAR_SHARE of cells off by NEAR_CELL, those places give no light: they take the rest of the
 * face's.
 */
export type FarFaces = { keys: readonly string[] };
/** No face of 498 saved answers without such a wall has over 0.32 of its cells this far (|ΔL*|, Δa*b*). */
export const FAR_CELL = { L: 40, ab: 25 };
export const FAR_SHARE = 0.4;
export const NEAR_CELL = { L: 30, ab: 20 };
export const NEAR_SHARE = 0.08;
const FAR_PX = 16;
/** Which faces are the render's whole, and which pixels of the others give no light. */
export function farFaces(
  reference: Pixels,
  result: Pixels,
  mask: RegionMask,
  shift: { dx: number; dy: number },
  far: FarFaces,
): { whole: Set<number>; places?: Uint8Array } {
  const { width, height } = result;
  const gw = Math.ceil(width / FAR_PX),
    gh = Math.ceil(height / FAR_PX);
  const whole = new Set<number>();
  let places: Uint8Array | undefined;
  mask.regions.forEach((region, index) => {
    const label = index + 1;
    const sums = new Float64Array(gw * gh * 7);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++) {
        if (mask.data[y * width + x] !== label) continue;
        const rx = x - shift.dx,
          ry = y - shift.dy;
        if (rx < 0 || ry < 0 || rx >= width || ry >= height) continue;
        const o = (y * width + x) * 4,
          r = (ry * width + rx) * 4;
        const a = rgbToLab(result.data[o], result.data[o + 1], result.data[o + 2]),
          b = rgbToLab(reference.data[r], reference.data[r + 1], reference.data[r + 2]);
        const c = (Math.floor(y / FAR_PX) * gw + Math.floor(x / FAR_PX)) * 7;
        for (let k = 0; k < 3; k++) {
          sums[c + k] += a[k];
          sums[c + 3 + k] += b[k];
        }
        sums[c + 6]++;
      }
    const cells: { at: number; L: number; ab: number }[] = [];
    for (let c = 0; c < gw * gh; c++) {
      const n = sums[c * 7 + 6];
      if (n < (FAR_PX * FAR_PX) / 4) continue;
      const d = [0, 1, 2].map((k) => (sums[c * 7 + k] - sums[c * 7 + 3 + k]) / n);
      cells.push({ at: c, L: Math.abs(d[0]), ab: Math.hypot(d[1], d[2]) });
    }
    if (cells.length < 2) return;
    const over = (bound: typeof FAR_CELL) => cells.filter((c) => c.L > bound.L || c.ab > bound.ab);
    if (over(FAR_CELL).length >= cells.length * FAR_SHARE) return void whole.add(label);
    if (!far.keys.includes(region.key)) return;
    const near = over(NEAR_CELL);
    if (near.length < cells.length * NEAR_SHARE) return;
    // A cell around each: the edge between the two tiles is in neither light.
    const grid = new Uint8Array(gw * gh);
    for (const { at } of near)
      for (let dy = -1; dy <= 1; dy++)
        for (let dx = -1; dx <= 1; dx++) {
          const x = (at % gw) + dx,
            y = Math.floor(at / gw) + dy;
          if (x >= 0 && y >= 0 && x < gw && y < gh) grid[y * gw + x] = 1;
        }
    places ??= new Uint8Array(width * height);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        if (mask.data[y * width + x] === label && grid[Math.floor(y / FAR_PX) * gw + Math.floor(x / FAR_PX)])
          places[y * width + x] = 1;
  });
  return { whole, ...(places ? { places } : {}) };
}

/** sRGB (0–255, fractions too) ↔ Lab by tables: a restored picture asks for millions. */
const TABLE = 4096;
const LINEAR = Float32Array.from({ length: 257 }, (_, i) => {
  const c = Math.min(255, i) / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
});
const linear = (v: number) => {
  if (v <= 0) return 0;
  if (v >= 255) return 1;
  const i = v | 0;
  return LINEAR[i] + (LINEAR[i + 1] - LINEAR[i]) * (v - i);
};
// Over the square root of the value, so the dark end has as many entries as the light one.
const table = (f: (t: number) => number) => {
  const values = Float32Array.from({ length: TABLE + 2 }, (_, i) => f((i / TABLE) ** 2));
  return (t: number) => {
    const u = Math.sqrt(t <= 0 ? 0 : t >= 1 ? 1 : t) * TABLE,
      i = u | 0;
    return values[i] + (values[i + 1] - values[i]) * (u - i);
  };
};
const labRoot = table((t) => (t > 216 / 24389 ? Math.cbrt(t) : (24389 / 27 / 116) * t + 16 / 116));
const toSrgb = table((v) => 255 * (v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055));
const cube = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
/** f(X), f(Y), f(Z) of an sRGB colour into `to`: a* = 500 (x − y), b* = 200 (y − z). */
function labParts(r: number, g: number, b: number, to: Float64Array) {
  const R = linear(r),
    G = linear(g),
    B = linear(b);
  to[0] = labRoot((0.4124564 * R + 0.3575761 * G + 0.1804375 * B) / 0.95047);
  to[1] = labRoot(0.2126729 * R + 0.7151522 * G + 0.072175 * B);
  to[2] = labRoot((0.0193339 * R + 0.119192 * G + 0.9503041 * B) / 1.08883);
}
/** The sRGB colour of f(Y) `y` with `a`, `b` into `to`. */
function fromLab(y: number, a: number, b: number, to: Float64Array) {
  const X = cube(y + a / 500) * 0.95047,
    Y = cube(y),
    Z = cube(y - b / 200) * 1.08883;
  to[0] = toSrgb(3.2404542 * X - 1.5371385 * Y - 0.4985314 * Z);
  to[1] = toSrgb(-0.969266 * X + 1.8760108 * Y + 0.041556 * Z);
  to[2] = toSrgb(0.0556434 * X - 0.2040259 * Y + 1.0572252 * Z);
}

/**
 * A grey opening (the least over a square of `radius`, then the most) of `value` inside `weight`:
 * lines thinner than the square go, lumps wider than it stay.
 */
function openInside(
  value: Float32Array,
  weight: Float32Array,
  width: number,
  height: number,
  radius: number,
) {
  // Sliding least/most over each line (a queue of candidates), pixels outside the weight skipped.
  const pass = (source: Float32Array, horizontal: boolean, least: boolean) => {
    const out = new Float32Array(source.length);
    const lines = horizontal ? height : width,
      length = horizontal ? width : height,
      step = horizontal ? 1 : width;
    const queue = new Int32Array(length);
    const better = (a: number, b: number) => (least ? a <= b : a >= b);
    for (let line = 0; line < lines; line++) {
      const start = horizontal ? line * width : line;
      let head = 0,
        tail = 0,
        next = 0;
      for (let i = 0; i < length; i++) {
        for (; next < length && next <= i + radius; next++) {
          const k = start + next * step;
          if (!weight[k]) continue;
          while (tail > head && better(source[k], source[start + queue[tail - 1] * step])) tail--;
          queue[tail++] = next;
        }
        while (tail > head && queue[head] < i - radius) head++;
        const k = start + i * step;
        out[k] = weight[k] && tail > head ? source[start + queue[head] * step] : source[k];
      }
    }
    return out;
  };
  const eroded = pass(pass(value, true, true), false, true);
  return pass(pass(eroded, true, false), false, false);
}

// ---------- the widened capture ----------
/** The joint width (mm) that is JOINT_MIN_INPUT_PX in a model input of `inputPxPerMm`. */
export function widenedJointMm(inputPxPerMm: number): number {
  return inputPxPerMm > 0 ? Math.ceil(JOINT_MIN_INPUT_PX / inputPxPerMm) : 10;
}
/** A face point (u across, v down, 0–1) in the frame (0–1, y down); null when the face is not shown. */
export type FaceToFrame = (
  face: 'back' | 'left' | 'right',
  u: number,
  v: number,
) => { x: number; y: number } | null;
/**
 * Model-input pixels per millimetre of the wall seen most squarely (the one whose smaller scale,
 * across or up, is the largest): how thin the joints are where they show best. `frame` is the
 * capture's size in pixels and `scale` the model input's (fluxInputLayout). 0 when no wall shows.
 */
export function inputPxPerMm(
  toFrame: FaceToFrame,
  room: { widthMm: number; depthMm: number; heightMm: number },
  frame: { width: number; height: number },
  scale: number,
): number {
  let best = 0;
  for (const face of ['back', 'left', 'right'] as const) {
    const a = toFrame(face, 0, 0.5),
      b = toFrame(face, 1, 0.5),
      c = toFrame(face, 0.5, 0),
      d = toFrame(face, 0.5, 1);
    if (!a || !b || !c || !d) continue;
    const length = (p: { x: number; y: number }, q: { x: number; y: number }) =>
      Math.hypot((q.x - p.x) * frame.width, (q.y - p.y) * frame.height);
    const across = length(a, b) / (face === 'back' ? room.widthMm : room.depthMm),
      up = length(c, d) / room.heightMm;
    best = Math.max(best, Math.min(across, up));
  }
  return best * scale;
}
/**
 * The same snapshot with every After surface's joints at least `mm` wide (a surface without joints
 * keeps none). Only for measuring: the model never sees it.
 */
export function widenJoints(snapshot: RenderSnapshot, mm: number): RenderSnapshot {
  const scene = structuredClone(snapshot.scene);
  for (const surface of scene.surfaces)
    if (surface.tile.groutWidth > 0) surface.tile.groutWidth = Math.max(mm, surface.tile.groutWidth);
  return { ...snapshot, scene };
}

// ---------- the joint score ----------
type Field = { width: number; height: number; data: Float32Array };
const luminance = (data: ArrayLike<number>, o: number) =>
  0.2126 * data[o] + 0.7152 * data[o + 1] + 0.0722 * data[o + 2];
/** Gradient magnitude of luminance at half resolution (a 2 × 2 average first). */
export function edgeField(image: Pixels): Field {
  const width = Math.floor(image.width / 2),
    height = Math.floor(image.height / 2);
  const lum = new Float32Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let j = 0; j < 2; j++)
        for (let i = 0; i < 2; i++) sum += luminance(image.data, ((2 * y + j) * image.width + 2 * x + i) * 4);
      lum[y * width + x] = sum / 4;
    }
  const grad = new Float32Array(width * height);
  for (let y = 1; y < height - 1; y++)
    for (let x = 1; x < width - 1; x++) {
      const i = y * width + x;
      grad[i] = Math.hypot(lum[i + 1] - lum[i - 1], lum[i + width] - lum[i - width]);
    }
  return { width, height, data: grad };
}
export type FaceScore = { key: string; kind: 'wall' | 'floor'; pixels: number; score: number };
/** How far a face's lines may sit from the reference's and still count (half-resolution pixels). */
const REACH = 3;
/** A face's rim left out, wider than REACH so a corner or a fixture's outline never counts. */
const RIM = 6;
/** A face smaller than this share of the picture is not scored. */
const MIN_SHARE = 0.01;
/** A face whose widened capture has edges weaker than this (variance, grey levels²) has no joints. */
const MIN_EDGE_VARIANCE = 1;
/**
 * The joint score of each face: the best correlation of the two pictures' edges inside the face, the
 * result moved by up to REACH pixels around the whole-picture shift (`dx`, `dy`, result pixels). The
 * face's rim and fixtures are left out. `mask` is at the pictures' size.
 */
export function faceScores(reference: Pixels, result: Pixels, mask: RegionMask, dx = 0, dy = 0): FaceScore[] {
  const a = edgeField(reference),
    b = edgeField(result);
  const { width, height } = a;
  // Each half-resolution pixel's face, or 0 at a rim, a fixture or the backdrop.
  const label = new Uint8Array(width * height);
  const at = (x: number, y: number) =>
    mask.data[Math.min(mask.height - 1, 2 * y) * mask.width + Math.min(mask.width - 1, 2 * x)];
  for (let y = RIM; y < height - RIM; y++)
    for (let x = RIM; x < width - RIM; x++) {
      const own = at(x, y);
      if (!own || own === FIXTURE_REGION) continue;
      if (
        [RIM, RIM / 2].every(
          (d) => at(x - d, y) === own && at(x + d, y) === own && at(x, y - d) === own && at(x, y + d) === own,
        )
      )
        label[y * width + x] = own;
    }
  const sx = Math.round(dx / 2),
    sy = Math.round(dy / 2);
  return mask.regions.flatMap((region, index) => {
    const own = index + 1;
    const where: number[] = [];
    for (let i = 0; i < label.length; i++) if (label[i] === own) where.push(i);
    if (where.length < width * height * MIN_SHARE) return [];
    // A face without joints in the design (a seamless surface) has nothing to judge.
    let sum = 0,
      squares = 0;
    for (const i of where) {
      sum += a.data[i];
      squares += a.data[i] * a.data[i];
    }
    if (squares / where.length - (sum / where.length) ** 2 < MIN_EDGE_VARIANCE) return [];
    let best = -1;
    for (let oy = -REACH; oy <= REACH; oy++)
      for (let ox = -REACH; ox <= REACH; ox++) {
        let n = 0,
          sa = 0,
          sb = 0,
          saa = 0,
          sbb = 0,
          sab = 0;
        for (const i of where) {
          const x = (i % width) + sx + ox,
            y = Math.floor(i / width) + sy + oy;
          if (x < 0 || y < 0 || x >= width || y >= height) continue;
          const va = a.data[i],
            vb = b.data[y * width + x];
          n++;
          sa += va;
          sb += vb;
          saa += va * va;
          sbb += vb * vb;
          sab += va * vb;
        }
        if (n < where.length / 2) continue;
        const cov = sab - (sa * sb) / n,
          va = saa - (sa * sa) / n,
          vb = sbb - (sb * sb) / n;
        best = Math.max(best, va > 0 && vb > 0 ? cov / Math.sqrt(va * vb) : 0);
      }
    return [{ key: region.key, kind: region.kind, pixels: where.length, score: +best.toFixed(3) }];
  });
}

// ---------- putting the joints back ----------
/**
 * A box blur (two passes each way) of `value` weighted by `weight` (0 or 1): pixels outside the
 * weight do not bleed in. `cover` is the weighted share of the blur's window (1 deep inside).
 */
export function blurInside(
  value: Float32Array,
  weight: Float32Array,
  width: number,
  height: number,
  radius: number,
  /** The blurred `weight` of an earlier call with the same weight, size and radius (its `bottom`). */
  known?: Float32Array,
) {
  // Only the box of non-zero values, grown by the window at each pass: outside it every sum is 0.
  type Box = [x0: number, y0: number, x1: number, y1: number];
  const rows = (source: Float32Array, [x0, y0, x1, y1]: Box): [Float32Array, Box] => {
    const out = new Float32Array(source.length);
    const from = Math.max(0, x0 - radius),
      to = Math.min(width, x1 + radius);
    for (let y = y0; y < y1; y++) {
      const start = y * width;
      let sum = 0;
      for (let i = from; i < Math.min(width, from + radius + 1); i++) sum += source[start + i];
      for (let i = from; i < to; i++) {
        out[start + i] = sum;
        const enter = i + radius + 1,
          leave = i - radius;
        if (enter < width) sum += source[start + enter];
        if (leave >= from) sum -= source[start + leave];
      }
    }
    return [out, [from, y0, to, y1]];
  };
  // Every column's running sum at once, row by row: the memory is read in order.
  const columns = (source: Float32Array, [x0, y0, x1, y1]: Box): [Float32Array, Box] => {
    const out = new Float32Array(source.length),
      sums = new Float64Array(width);
    const from = Math.max(0, y0 - radius),
      to = Math.min(height, y1 + radius);
    for (let y = from; y < Math.min(height, from + radius + 1); y++)
      for (let x = x0; x < x1; x++) sums[x] += source[y * width + x];
    for (let y = from; y < to; y++) {
      const row = y * width,
        enter = (y + radius + 1) * width,
        leave = (y - radius) * width;
      for (let x = x0; x < x1; x++) out[row + x] = sums[x];
      if (y + radius + 1 < height) for (let x = x0; x < x1; x++) sums[x] += source[enter + x];
      if (y - radius >= from) for (let x = x0; x < x1; x++) sums[x] -= source[leave + x];
    }
    return [out, [x0, from, x1, to]];
  };
  const twice = (source: Float32Array) => {
    let x0 = width,
      y0 = height,
      x1 = 0,
      y1 = 0;
    for (let y = 0; y < height; y++)
      for (let x = 0, i = y * width; x < width; x++, i++)
        if (source[i] !== 0) {
          if (x < x0) x0 = x;
          if (x >= x1) x1 = x + 1;
          if (y < y0) y0 = y;
          y1 = y + 1;
        }
    if (y1 === 0) return new Float32Array(source.length);
    let step: [Float32Array, Box] = [source, [x0, y0, x1, y1]];
    for (const pass of [rows, columns, rows, columns]) step = pass(...step);
    return step[0];
  };
  const weighted = new Float32Array(value.length);
  for (let i = 0; i < value.length; i++) weighted[i] = value[i] * weight[i];
  const top = twice(weighted),
    bottom = known ?? twice(weight);
  const full = (2 * radius + 1) ** 4;
  const mean = new Float32Array(value.length),
    cover = new Float32Array(value.length);
  for (let i = 0; i < value.length; i++) {
    mean[i] = bottom[i] > 0 ? top[i] / bottom[i] : value[i];
    cover[i] = bottom[i] / full;
  }
  return { mean, cover, bottom };
}

/** Cells (pixels) the object search works in. */
const CELL = 4;
/** The median's window, in cells each way (an object up to about half of it is found). */
const MEDIAN_CELLS = 5;
/** A cell this much darker than the face around it (against the render) is an object the model added. */
const OBJECT_DARKER = 0.75;
/** Under this share of its window left, a pixel's light comes from the wider blur. */
const MIN_COVER = 0.25;

/**
 * Where on one face the model drew something dark that the render does not have (a toilet-roll
 * holder, a handle, a glass partition's frame, an invented shadow): per cell, the model's brightness
 * over the render's, against the median of the cells around it. The render's own shadows are in both
 * and cancel; a lighting gradient moves the median with it. Returns 1 per pixel to leave out.
 */
function addedObjects(result: Pixels, refLum: Float32Array, weight: Float32Array) {
  const { width, height } = result;
  const gw = Math.ceil(width / CELL),
    gh = Math.ceil(height / CELL);
  const ai = new Float32Array(gw * gh),
    ref = new Float32Array(gw * gh),
    n = new Float32Array(gw * gh);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (!weight[i]) continue;
      const c = Math.floor(y / CELL) * gw + Math.floor(x / CELL);
      ai[c] += luminance(result.data, i * 4);
      ref[c] += refLum[i];
      n[c]++;
    }
  const q = new Float32Array(gw * gh).fill(NaN);
  for (let c = 0; c < q.length; c++) if (n[c] >= (CELL * CELL) / 2) q[c] = ai[c] / Math.max(1, ref[c]);
  const dark = new Uint8Array(gw * gh);
  for (let cy = 0; cy < gh; cy++)
    for (let cx = 0; cx < gw; cx++) {
      const own = q[cy * gw + cx];
      if (Number.isNaN(own)) continue;
      let k = 0,
        above = 0;
      for (let y = Math.max(0, cy - MEDIAN_CELLS); y <= Math.min(gh - 1, cy + MEDIAN_CELLS); y++)
        for (let x = Math.max(0, cx - MEDIAN_CELLS); x <= Math.min(gw - 1, cx + MEDIAN_CELLS); x++) {
          const value = q[y * gw + x];
          if (value !== value) continue;
          k++;
          if (own < value * OBJECT_DARKER) above++;
        }
      // own < median × OBJECT_DARKER, without sorting the window: the values from the median up are above.
      if (k >= 10 && above >= k - (k >> 1)) dark[cy * gw + cx] = 1;
    }
  // One cell around each, for the object's soft edge and shadow.
  const out = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const cx = Math.floor(x / CELL),
        cy = Math.floor(y / CELL);
      let hit = 0;
      for (let dy = -1; dy <= 1 && !hit; dy++)
        for (let dx = -1; dx <= 1 && !hit; dx++) {
          const nx = cx + dx,
            ny = cy + dy;
          if (nx >= 0 && ny >= 0 && nx < gw && ny < gh) hit = dark[ny * gw + nx];
        }
      out[y * width + x] = hit;
    }
  return out;
}

/**
 * How much of the model's own light shape a restored face keeps (docs/ai-light-20261115.md): its light
 * over the render's, against the face's median, raised to this power. 1 keeps the model's light as it
 * is; 0.5 halves (in log) the streaks, shadows and glare the render does not have; 0 keeps only the
 * model's overall level on the render's light. A shadow the render has too is in both and stays.
 * A quarter since 2026-11-15 (the reviewer's choice; 1 before).
 */
export const RESTORE_LIGHT_KEEP = 0.25;
/** Bounds of the factor one pixel's light may be moved by. */
const LIGHT_FACTOR = [0.25, 4] as const;

/**
 * In place: each pixel's light (three channels) scaled so its ratio to the render's light keeps only
 * `keep` of its distance (log) from the face's median ratio. The colour of the light stays.
 */
function keepLightDifference(
  channels: Float32Array[],
  refLight: Float32Array,
  weight: Float32Array,
  keep: number,
) {
  const ratio = new Float32Array(weight.length);
  const sample: number[] = [];
  for (let i = 0; i < weight.length; i++) {
    if (!weight[i]) continue;
    const lum = 0.2126 * channels[0][i] + 0.7152 * channels[1][i] + 0.0722 * channels[2][i];
    ratio[i] = Math.max(1e-3, lum) / Math.max(1, refLight[i]);
    if (i % 7 === 0) sample.push(ratio[i]);
  }
  if (!sample.length) return;
  sample.sort((x, y) => x - y);
  const median = sample[sample.length >> 1];
  for (let i = 0; i < weight.length; i++) {
    if (!weight[i]) continue;
    const factor = Math.min(
      LIGHT_FACTOR[1],
      Math.max(LIGHT_FACTOR[0], Math.pow(ratio[i] / median, keep - 1)),
    );
    for (const channel of channels) channel[i] *= factor;
  }
}

/**
 * The result with the render's fine detail on the faces `labels` names (mask labels, 1-based).
 * `reference` and `mask` are at the result's size, the mask already moved by the model's shift, and
 * `shift` (result pixels) says where the reference's pixel of a result pixel is. On those faces a dark
 * object the model added is left out of the light, so it goes rather than staying as a smudge.
 */
export function restoreJoints(
  reference: Pixels,
  result: Pixels,
  mask: RegionMask,
  labels: ReadonlySet<number>,
  shift = { dx: 0, dy: 0 },
  lightKeep = RESTORE_LIGHT_KEEP,
  rims?: FaceRims,
  /**
   * How much of the model's own fine detail (its pixel over its broad light) a restored face keeps
   * against the render's, in log: 0 (the default) the render's only, 1 the model's only
   * (docs/refine-level-20261120.md: the model's surface texture back over the design's joints).
   */
  aiDetail = 0,
  /**
   * How much brighter than its surroundings a lump of the face's finished broad light may be, as a
   * share (GLARE_LIGHT_CAP; Infinity: no limit). Only the broad light is touched.
   */
  lightCap = GLARE_LIGHT_CAP,
  /** How far the render's detail may lighten the light, at most (DETAIL_MAX). */
  detailMax: number = DETAIL_MAX,
  /** The design's fine colour and broad colour on the restored faces (FaceColour; absent: neither). */
  colour: FaceColour = {},
  /** The faces that are the reference's whole, and the places that give no light (farFaces). */
  far?: { whole: ReadonlySet<number>; places?: Uint8Array },
): Pixels {
  const { width, height } = result;
  const out = new Uint8ClampedArray(result.data);
  const radius = Math.max(2, Math.round(width * LIGHT_BLUR));
  // The reference's pixel under each result pixel (its own pixel past the edge).
  const refLumAll = new Float32Array(width * height);
  const refAt = (j: number) => {
    const rx = Math.max(0, Math.min(width - 1, (j % width) - shift.dx)),
      ry = Math.max(0, Math.min(height - 1, Math.floor(j / width) - shift.dy));
    return (ry * width + rx) * 4;
  };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const rx = Math.max(0, Math.min(width - 1, x - shift.dx)),
        ry = Math.max(0, Math.min(height - 1, y - shift.dy));
      refLumAll[y * width + x] = luminance(reference.data, (ry * width + rx) * 4);
    }
  // Each face is worked on inside its box grown by the widest blur's reach (two passes of
  // radius × 4 each way), on the object search's cell grid: the same numbers as on the whole
  // picture, at a fraction of the cost when every face is restored.
  const reach = 2 * radius * 4 + 2 * CELL;
  for (const label of labels) {
    if (label === FIXTURE_REGION || label < 1) continue;
    if (far?.whole.has(label)) {
      for (let j = 0; j < width * height; j++)
        if (mask.data[j] === label) {
          const r = refAt(j);
          for (let c = 0; c < 3; c++) out[j * 4 + c] = reference.data[r + c];
        }
      continue;
    }
    let minX = width,
      minY = height,
      maxX = -1,
      maxY = -1;
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        if (mask.data[y * width + x] === label) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
    if (maxX < 0) continue;
    const x0 = Math.max(0, Math.floor((minX - reach) / CELL) * CELL),
      y0 = Math.max(0, Math.floor((minY - reach) / CELL) * CELL),
      x1 = Math.min(width, maxX + reach + 1),
      y1 = Math.min(height, maxY + reach + 1);
    const w = x1 - x0,
      h = y1 - y0,
      count = w * h;
    const at = (i: number) => (y0 + Math.floor(i / w)) * width + x0 + (i % w);
    const weight = new Float32Array(count),
      refLum = new Float32Array(count),
      ones = new Float32Array(count).fill(1);
    const data = new Uint8ClampedArray(count * 4);
    for (let i = 0; i < count; i++) {
      const j = at(i);
      if (mask.data[j] === label) weight[i] = 1;
      refLum[i] = refLumAll[j];
      for (let c = 0; c < 4; c++) data[i * 4 + c] = result.data[j * 4 + c];
    }
    const local: Pixels = { width: w, height: h, data };
    const { mean: refLight, bottom: weightBlur } = blurInside(refLum, weight, w, h, radius);
    // The light comes from the face without the objects the model added.
    const objects = addedObjects(local, refLum, weight);
    const lit = new Float32Array(count);
    for (let i = 0; i < count; i++) lit[i] = weight[i] && !objects[i] ? 1 : 0;
    const off = far?.places && new Uint8Array(count).map((_, i) => weight[i] && far.places![at(i)]);
    if (off) for (let i = 0; i < count; i++) if (off[i]) lit[i] = 0;
    if (rims?.backdrop) {
      const outside = new Float32Array(count);
      for (let i = 0; i < count; i++) if (mask.data[at(i)] === 0) outside[i] = 1;
      const near = blurInside(outside, ones, w, h, 3).mean;
      for (let i = 0; i < count; i++) if (near[i] > 0.001) lit[i] = 0;
    }
    // Near the face's rim the detail fades in over a few pixels (`rims`: not where it meets those).
    let rimWeight = weight;
    if (rims) {
      rimWeight = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const other = mask.data[at(i)];
        rimWeight[i] = weight[i]
          ? 1
          : other === FIXTURE_REGION
            ? rims.fixture
            : other === 0
              ? rims.backdrop
                ? 1
                : 0
              : rims.faces
                ? 1
                : 0;
      }
    }
    const inside = blurInside(rimWeight, ones, w, h, 2).mean;
    let nearBlur: Float32Array | undefined, farBlur: Float32Array | undefined;
    const channels = [0, 1, 2].map((c) => {
      const plane = new Float32Array(count);
      for (let i = 0; i < count; i++) plane[i] = data[i * 4 + c];
      const near = blurInside(plane, lit, w, h, radius, nearBlur),
        far = blurInside(plane, lit, w, h, radius * 4, farBlur);
      nearBlur = near.bottom;
      farBlur = far.bottom;
      // Inside a large object the near window is empty: the wider one fills it.
      const light = new Float32Array(count);
      for (let i = 0; i < count; i++) {
        const t = Math.min(1, near.cover[i] / MIN_COVER);
        light[i] = far.cover[i] > 0 ? near.mean[i] * t + far.mean[i] * (1 - t) : plane[i];
      }
      return light;
    });
    if (off)
      for (const channel of channels) {
        // The rest of the face's level, on the design's light.
        const ratios: number[] = [];
        for (let i = 0; i < count; i += 7) if (lit[i]) ratios.push(channel[i] / Math.max(1, refLight[i]));
        if (!ratios.length) continue;
        const level = ratios.sort((x, y) => x - y)[ratios.length >> 1];
        for (let i = 0; i < count; i++) if (off[i]) channel[i] = level * refLight[i];
      }
    // The model's own fine detail, against its broad light before that light is changed.
    const own = aiDetail > 0 ? new Float32Array(count) : undefined;
    if (own)
      for (let i = 0; i < count; i++) {
        if (!weight[i]) continue;
        const lit = 0.2126 * channels[0][i] + 0.7152 * channels[1][i] + 0.0722 * channels[2][i];
        own[i] = Math.max(
          DETAIL_RANGE[0],
          Math.min(DETAIL_RANGE[1], luminance(data, i * 4) / Math.max(1, lit)),
        );
      }
    if (lightKeep !== 1) keepLightDifference(channels, refLight, weight, lightKeep);
    if (Number.isFinite(lightCap)) {
      // The light smoothed past the joints (it still dips a little at each joint, which the opening
      // below would take for the level), and its surroundings: opened over a square wider than a
      // glow (lumps go), then smoothed.
      const lit = new Float32Array(count);
      for (let i = 0; i < count; i++)
        lit[i] = 0.2126 * channels[0][i] + 0.7152 * channels[1][i] + 0.0722 * channels[2][i];
      const { mean: smooth, bottom } = blurInside(lit, weight, w, h, radius * 2);
      const wide = blurInside(
        openInside(smooth, weight, w, h, radius * 6),
        weight,
        w,
        h,
        radius * 2,
        bottom,
      ).mean;
      for (let i = 0; i < count; i++) {
        if (!weight[i] || smooth[i] <= wide[i] * (1 + lightCap)) continue;
        const factor = (wide[i] * (1 + lightCap)) / smooth[i];
        for (const channel of channels) channel[i] *= factor;
      }
    }
    const paint = faceColour(colour, {
      count,
      w,
      h,
      radius,
      weight,
      weightBlur,
      channels,
      reference: reference.data,
      refAt: (i) => refAt(at(i)),
    });
    for (let i = 0; i < count; i++) {
      if (!weight[i]) continue;
      const designed = Math.max(DETAIL_RANGE[0], Math.min(detailMax, refLum[i] / Math.max(1, refLight[i])));
      const detail = own ? designed ** (1 - aiDetail) * own[i] ** aiDetail : designed;
      const alpha = Math.max(0, Math.min(1, (inside[i] - 0.5) * 2));
      const j = at(i);
      if (paint) {
        const painted = paint(i, detail);
        for (let c = 0; c < 3; c++)
          out[j * 4 + c] = Math.round(data[i * 4 + c] * (1 - alpha) + painted[c] * alpha);
        continue;
      }
      for (let c = 0; c < 3; c++)
        out[j * 4 + c] = Math.round(data[i * 4 + c] * (1 - alpha) + channels[c][i] * detail * alpha);
    }
  }
  return { width, height, data: out };
}

/**
 * A pixel's finished colour on one face with FaceColour (undefined with neither): `channels` is the face's
 * finished broad light, `detail` the design's lightness over its blur.
 */
function faceColour(
  { groutColour, lightTint }: FaceColour,
  face: {
    count: number;
    w: number;
    h: number;
    radius: number;
    weight: Float32Array;
    /** `weight` blurred at `radius` (blurInside `bottom`). */
    weightBlur: Float32Array;
    channels: Float32Array[];
    reference: ArrayLike<number>;
    refAt: (i: number) => number;
  },
): ((i: number, detail: number) => Float64Array) | undefined {
  if (!groutColour && !lightTint) return undefined;
  const { count, w, h, radius, weight, weightBlur, channels, reference, refAt } = face;
  const parts = new Float64Array(3),
    rgb = new Float64Array(3);
  // The design's a*, b* and their blur.
  const fine = [new Float32Array(count), new Float32Array(count)];
  for (let i = 0; i < count; i++) {
    if (!weight[i]) continue;
    const o = refAt(i);
    labParts(reference[o], reference[o + 1], reference[o + 2], parts);
    fine[0][i] = 500 * (parts[0] - parts[1]);
    fine[1][i] = 200 * (parts[1] - parts[2]);
  }
  const broad = fine.map((plane) => blurInside(plane, weight, w, h, radius, weightBlur).mean);
  // The light's a*, b* (with lightTint: the design's broad ones, moved by the face's mean difference).
  const tint = [new Float32Array(count), new Float32Array(count)];
  const level = new Float32Array(count);
  const mean = [0, 0];
  let n = 0;
  for (let i = 0; i < count; i++) {
    if (!weight[i]) continue;
    labParts(channels[0][i], channels[1][i], channels[2][i], parts);
    tint[0][i] = 500 * (parts[0] - parts[1]);
    tint[1][i] = 200 * (parts[1] - parts[2]);
    level[i] = parts[1];
    mean[0] += tint[0][i] - broad[0][i];
    mean[1] += tint[1][i] - broad[1][i];
    n++;
  }
  if (lightTint)
    for (const c of [0, 1]) {
      const offset = mean[c] / Math.max(1, n);
      for (let i = 0; i < count; i++) if (weight[i]) tint[c][i] = broad[c][i] + offset;
    }
  return (i, detail) => {
    if (groutColour) {
      // The lightness of the light by the design's ratio; its colour the light's and the design's own
      // fine difference.
      const Y =
        0.2126729 * linear(channels[0][i] * detail) +
        0.7151522 * linear(channels[1][i] * detail) +
        0.072175 * linear(channels[2][i] * detail);
      fromLab(labRoot(Y), tint[0][i] + fine[0][i] - broad[0][i], tint[1][i] + fine[1][i] - broad[1][i], rgb);
      return rgb;
    }
    fromLab(level[i], tint[0][i], tint[1][i], rgb);
    for (let c = 0; c < 3; c++) rgb[c] *= detail;
    return rgb;
  };
}

export type JointRestore = {
  /** The faces whose joints drifted, with their scores (all scored faces in `scores`). */
  restored: FaceScore[];
  scores: FaceScore[];
  /** `onto` with those faces' joints put back; absent when no face needed it. */
  image?: Pixels;
};
/**
 * The whole step for one result that kept the framing: score each face against the widened capture,
 * then put the joints back on the faces under RESTORE_BELOW (every face with joints). `capture` and `joints` are the render and
 * its widened copy at capture size, `mask` their regions, `frame` the model's shift (result pixels) as
 * the colour check measured it. The faces are judged on `result` (the model's own picture); the joints
 * go onto `onto` (the colour-corrected result, by default `result`).
 */
export function restoreResultJoints(input: {
  capture: Pixels;
  joints: Pixels;
  mask: RegionMask;
  layout: FluxInputLayout;
  result: Pixels;
  frame: { dx: number; dy: number };
  onto?: Pixels;
  /** Faces under this joint score are restored (RESTORE_BELOW; Infinity restores every scored face). */
  restoreBelow?: number;
  /** How much of the model's light shape a restored face keeps (RESTORE_LIGHT_KEEP). */
  lightKeep?: number;
  /** How much of the model's own fine detail a restored face keeps (restoreJoints; 0 by default). */
  aiDetail?: number;
  /**
   * The render with its fixtures hidden (their shadows kept), at the capture's size: the walls and
   * floor behind the render's fixtures, for where the model drew wall there (fixture-outline.ts).
   */
  behind?: Pixels;
  /** The result's regions with the fixtures where the model drew them (fixture-outline.ts), moved by its shift. */
  resultMask?: RegionMask;
  /** How far each face is restored where it meets a fixture, the backdrop or another face (FaceRims). */
  rims?: FaceRims;
  /** The lumps of the finished broad light a restored face keeps, at most (GLARE_LIGHT_CAP). */
  lightCap?: number;
  /** How far the render's detail may lighten the light, at most (DETAIL_MAX). */
  detailMax?: number;
  /** The design's fine colour and broad colour on the restored faces (FaceColour; absent: neither). */
  colour?: FaceColour;
  /** Trial: the faces the model painted with another tile (FarFaces; absent: not looked for). */
  far?: FarFaces;
  /**
   * The render the faces' light and detail come from instead of `behind` (or `capture`), at the
   * capture's size: the room behind the fixtures drawn at GLARE_SOFT_ROUGHNESS.
   */
  reference?: Pixels;
}): JointRestore {
  const { capture, joints, mask, layout, result, frame } = input;
  const below = input.restoreBelow ?? RESTORE_BELOW;
  const size = { width: result.width, height: result.height };
  const projected = projectMask(mask, layout, size);
  const scores = faceScores(projectCapture(joints, layout, size), result, projected, frame.dx, frame.dy);
  const restored = scores.filter((face) => face.score < below);
  const reference = projectCapture(input.reference ?? input.behind ?? capture, layout, size);
  const resultMask = input.resultMask ?? shiftMask(projected, frame.dx, frame.dy);
  const far = input.far && farFaces(reference, result, resultMask, frame, input.far);
  if (!restored.length && !far?.whole.size) return { restored, scores };
  const labels = new Set(
    restored.map((face) => mask.regions.findIndex((region) => region.key === face.key) + 1),
  );
  for (const label of far?.whole ?? []) labels.add(label);
  const image = restoreJoints(
    reference,
    input.onto ?? result,
    resultMask,
    labels,
    frame,
    input.lightKeep ?? RESTORE_LIGHT_KEEP,
    input.rims,
    input.aiDetail ?? 0,
    input.lightCap ?? GLARE_LIGHT_CAP,
    input.detailMax ?? DETAIL_MAX,
    input.colour,
    far,
  );
  return { restored, scores, image };
}
