/**
 * Two fixes for what the model drew as a fixture's shape in today's method, with no AI call
 * (docs/fixture-shape-20261120.md, 2026-11-20).
 *
 * - `trimProtrusions` (T1): a thin piece the model drew sticking up out of a fixture (a tap over a
 *   basin whose design has none) is not the fixture. Of each cut-out's pixels outside the render's
 *   fixture, the 4-connected pieces that reach more than 1% of the width from it, start above its top,
 *   are at most 15% of its width wide and at least that 1% tall (a flush button is a few px) leave the
 *   cut-out, with the outside pixels below them that join them to the fixture; the finishing steps put
 *   the wall back there.
 * - `metalCeramics` + `pasteRenderFixtures` (P1): a ceramic the model drew as metal (chrome bands:
 *   mean |L* − L* blurred over 3% of the width| at least 6.5 and 3 × the render's) — mostly a thin
 *   side-on basin drawn as a towel bar or a steel holder — goes back as the render's fixture: the
 *   finishing steps run again without its cut-out (so what the model drew around it is wall) and the
 *   render's pixels go on at its place, lit by the model's light on the faces 2–8 px around it.
 */
import {
  FIXTURE_REGION,
  projectCapture,
  projectMask,
  rgbToLab,
  shiftMask,
  type Pixels,
  type RegionMask,
} from './color';
import { lightGain, toByte } from './composite';
import type { FluxInputLayout } from './contract';
import { CERAMIC_KINDS, fixtureMask } from './fixture-light';
import type { Cut } from './fixture-outline';
import { blurInside } from './joints';
import { FLUX_FIXTURE_KINDS, type FluxFixture } from './scene-contract';

/** A piece far from the fixture: more than this × the picture's width (at least 4 px). */
export const PROTRUSION_FAR = 0.01;
/** A piece at most this × the render fixture's width wide. */
export const PROTRUSION_THIN = 0.15;
/** Metal: the ceramic's bands at least this, and at least METAL_RATIO × the render's. */
/** T2 (trimBasinTaps): a tap rises at least this × the picture's width and is at most TAP_THIN × the basin's width wide. */
export const TAP_RISE = 0.008;
export const TAP_THIN = 0.2;
/**
 * Detached pieces the cut-out carried along (trimCarried), in the app since 2026-11-26 (backlog item 8,
 * docs/extra-objects-20261126.md): at least `min` px and `side` px across both ways, with no pixel within
 * `near` px of the render's fixture (a toilet brush beside the toilet). Supervisor's blind set 1 / 0 / 5;
 * 1 picture of 95 changed, 93 normal pictures byte for byte the same. Pieces joined to the fixture (a
 * valve on a tank) stay: the side rule took product parts off (pedestal edges) and is not used.
 */
export const DETACHED_CARRY = { near: 3, min: 200, side: 6 } as const;
/**
 * Step 173 (backlog 42, docs/carried-hose-20261220.md): trials on top of DETACHED_CARRY (not the app). A
 * "detached piece" here is an 8-connected piece of the cut-out with no pixel within `near` px of its own
 * render fixture and none within `near` px of any render fixture.
 *   'thin': also the detached pieces at most `thick` px thick (2 × the largest chessboard distance to the
 *     piece's edge − 1) and at least `long` px long (box's longer side) leave (a hose loop the model drew
 *     beside a toilet, carried in 4-connected bits below `min`).
 *   'all': every detached piece leaves.
 *   'mask': cut-out pixels more than `grow` px off their own render fixture and more than `near` px off any
 *     render fixture leave when the model is `dark` darker than the render there (L*), or `dark` off it
 *     with chroma under `chroma` (metal), joined or not.
 */
export const CARRIED_THIN = { thick: 4, long: 15 } as const;
export const CARRIED_MASK = { grow: 6, dark: 15, chroma: 8 } as const;
export type CarriedExtra = 'thin' | 'all' | 'mask';
/**
 * 'carried2' (docs/carried-hose-20261220.md 2.1절): around a carried piece, this many px (chessboard) take
 * the picture refined without it; the rest stays the app's picture byte for byte.
 */
export const CARRIED_ZONE = 3;
export const METAL_BANDS = 6.5;
export const METAL_RATIO = 3;

export type TrimmedPiece = { fixture: number; pixels: number; width: number; height: number };

/** `renderMask`: the render's regions at the result's size, moved by the model's shift. */
export function trimProtrusions(input: {
  cuts: readonly Cut[];
  renderMask: RegionMask;
  fixtures: readonly FluxFixture[];
}): { cuts: Cut[]; trimmed: TrimmedPiece[] } {
  const { renderMask, fixtures } = input;
  const { width, height } = renderMask;
  const n = width * height;
  const far = Math.max(4, Math.round(width * PROTRUSION_FAR));
  const own = fixtureMask(renderMask, fixtures, FLUX_FIXTURE_KINDS).mask.data;
  const chosen = fixtures.filter((f) => f.box && FLUX_FIXTURE_KINDS.includes(f.kind));
  const trimmed: TrimmedPiece[] = [];
  const cuts = input.cuts.map((cut) => {
    const label = chosen.indexOf(fixtures[cut.fixture]) + 1;
    if (!label) return cut;
    // The render's fixture: its pixels, top row and width.
    let top = height,
      minX = width,
      maxX = -1;
    const mine = new Uint8Array(n);
    for (let i = 0; i < n; i++)
      if (own[i] === label && renderMask.data[i] === FIXTURE_REGION) {
        mine[i] = 1;
        top = Math.min(top, Math.floor(i / width));
        minX = Math.min(minX, i % width);
        maxX = Math.max(maxX, i % width);
      }
    if (maxX < 0) return cut;
    const fixtureWidth = maxX - minX + 1;
    // The cut-out's pixels outside the render's fixture.
    const outside = new Uint8Array(n);
    for (let y = 0; y < cut.height; y++)
      for (let x = 0; x < cut.width; x++) {
        const i = (cut.top + y) * width + cut.left + x;
        if (cut.alpha[y * cut.width + x] >= 128 && !mine[i]) outside[i] = 1;
      }
    // Steps from the render's fixture through those pixels.
    const dist = new Uint16Array(n).fill(65535);
    let front: number[] = [];
    for (let i = 0; i < n; i++)
      if (mine[i]) {
        dist[i] = 0;
        front.push(i);
      }
    for (let step = 1; front.length; step++) {
      const next: number[] = [];
      for (const i of front)
        for (const j of [i - 1, i + 1, i - width, i + width]) {
          if (j < 0 || j >= n || !outside[j] || dist[j] !== 65535) continue;
          dist[j] = step;
          next.push(j);
        }
      front = next;
    }
    const seen = new Uint8Array(n);
    const alpha = Uint8Array.from(cut.alpha);
    let changed = false;
    for (let s = 0; s < n; s++) {
      if (!outside[s] || seen[s] || dist[s] === 65535 || dist[s] <= far) continue;
      const piece: number[] = [];
      const stack = [s];
      seen[s] = 1;
      while (stack.length) {
        const i = stack.pop()!;
        piece.push(i);
        for (const j of [i - 1, i + 1, i - width, i + width])
          if (j >= 0 && j < n && outside[j] && !seen[j] && dist[j] > far) {
            seen[j] = 1;
            stack.push(j);
          }
      }
      let pMinX = width,
        pMaxX = -1,
        pMinY = height,
        pMaxY = -1;
      for (const i of piece) {
        pMinX = Math.min(pMinX, i % width);
        pMaxX = Math.max(pMaxX, i % width);
        pMinY = Math.min(pMinY, Math.floor(i / width));
        pMaxY = Math.max(pMaxY, Math.floor(i / width));
      }
      const pieceWidth = pMaxX - pMinX + 1;
      if (pMinY >= top || pieceWidth > PROTRUSION_THIN * fixtureWidth || pMaxY - pMinY + 1 < far) continue;
      // With the outside pixels below it that lead down to the fixture (its stem).
      const stem = new Set(piece);
      for (let i = 0; i < n; i++)
        if (outside[i] && dist[i] <= far && dist[i] > 0) {
          const x = i % width,
            y = Math.floor(i / width);
          if (x >= pMinX - 1 && x <= pMaxX + 1 && y >= pMaxY && y < top + far) stem.add(i);
        }
      for (const i of stem) {
        const x = (i % width) - cut.left,
          y = Math.floor(i / width) - cut.top;
        if (x >= 0 && y >= 0 && x < cut.width && y < cut.height) alpha[y * cut.width + x] = 0;
      }
      changed = true;
      trimmed.push({ fixture: cut.fixture, pixels: stem.size, width: pieceWidth, height: pMaxY - pMinY + 1 });
    }
    return changed ? { ...cut, alpha } : cut;
  });
  return { cuts, trimmed };
}

/** `m` grown by `r` px (chessboard): a row pass, then a column pass. */
function growSquare(m: Uint8Array, width: number, height: number, r: number): Uint8Array {
  if (r <= 0) return Uint8Array.from(m);
  const rows = new Uint8Array(width * height);
  for (let y = 0; y < height; y++) {
    const row = y * width;
    let last = -Infinity;
    for (let x = 0; x < width; x++) {
      if (m[row + x]) last = x;
      if (x - last <= r) rows[row + x] = 1;
    }
    last = Infinity;
    for (let x = width - 1; x >= 0; x--) {
      if (m[row + x]) last = x;
      if (last - x <= r) rows[row + x] = 1;
    }
  }
  const out = new Uint8Array(width * height);
  for (let x = 0; x < width; x++) {
    let last = -Infinity;
    for (let y = 0; y < height; y++) {
      if (rows[y * width + x]) last = y;
      if (y - last <= r) out[y * width + x] = 1;
    }
    last = Infinity;
    for (let y = height - 1; y >= 0; y--) {
      if (rows[y * width + x]) last = y;
      if (last - y <= r) out[y * width + x] = 1;
    }
  }
  return out;
}

/** A piece's thickness: 2 × the largest chessboard distance to a pixel outside it − 1. */
export function pieceThickness(piece: readonly number[], width: number): number {
  const set = new Set(piece);
  const done = new Set<number>();
  const around = (i: number) => {
    const x = i % width;
    const out = [i - width, i + width];
    if (x > 0) out.push(i - 1, i - width - 1, i + width - 1);
    if (x < width - 1) out.push(i + 1, i - width + 1, i + width + 1);
    return out;
  };
  let front = piece.filter((i) => around(i).some((j) => !set.has(j)) || around(i).length < 8);
  for (const i of front) done.add(i);
  let d = front.length ? 1 : 0;
  while (front.length) {
    const next: number[] = [];
    for (const i of front)
      for (const j of around(i))
        if (set.has(j) && !done.has(j)) {
          done.add(j);
          next.push(j);
        }
    if (next.length) d++;
    front = next;
  }
  return 2 * d - 1;
}

/**
 * Trial (backlog item 8, 2026-11-26, default off): objects the cut-out model took along with a fixture
 * (it cuts every foreground object in the crop). Of each cut-out:
 * - `detached`: the 4-connected pieces of at least `min` px, `side` px across both ways, with no pixel
 *   within `near` px of the render's fixture (a toilet brush standing beside the toilet) leave it;
 * - `side`: the 4-connected pieces of its pixels outside the render's fixture that reach more than
 *   PROTRUSION_FAR × the width from it, do not start above its top (T1's case), have at least `min` px,
 *   are at most `thin` × the render fixture's height tall and `wide` × its width wide (a valve or pipe
 *   sticking out of a tank's side, not a rim along the fixture) leave it, with the
 *   outside pixels on their rows that join them to the fixture.
 * The finishing steps then put the wall or floor back there.
 */
export function trimCarried(input: {
  cuts: readonly Cut[];
  renderMask: RegionMask;
  fixtures: readonly FluxFixture[];
  detached?: { near: number; min: number; side: number } | false;
  side?: { thin: number; min: number; wide: number } | false;
  /** Step 173 trials (CARRIED_THIN / CARRIED_MASK); absent: none (the app). */
  extra?: CarriedExtra;
  /** For 'mask': the model's picture and the render (the capture at the picture's place). */
  model?: Pixels;
  render?: Pixels;
  /** 'carried2' (2.1절): the `extra` pieces are only found (`found`, picture indices), not taken out. */
  find?: boolean;
}): {
  cuts: Cut[];
  trimmed: (TrimmedPiece & { why: 'detached' | 'side' | CarriedExtra })[];
  found?: { fixture: number; at: number[] }[];
} {
  const { renderMask, fixtures } = input;
  const { width, height } = renderMask;
  const n = width * height;
  const far = Math.max(4, Math.round(width * PROTRUSION_FAR));
  const own = fixtureMask(renderMask, fixtures, FLUX_FIXTURE_KINDS).mask.data;
  const chosen = fixtures.filter((f) => f.box && FLUX_FIXTURE_KINDS.includes(f.kind));
  const trimmed: (TrimmedPiece & { why: 'detached' | 'side' | CarriedExtra })[] = [];
  const extra = input.extra;
  const near0 = input.detached ? input.detached.near : DETACHED_CARRY.near;
  // Step 173: any render fixture, grown by `near` (chessboard), and for 'mask' each fixture's own, grown.
  const anyNear = extra
    ? growSquare(
        Uint8Array.from(renderMask.data, (v) => (v === FIXTURE_REGION ? 1 : 0)),
        width,
        height,
        near0,
      )
    : undefined;
  const found: { fixture: number; at: number[] }[] | undefined =
    input.find && extra && extra !== 'mask' ? [] : undefined;
  const cuts = input.cuts.map((cut) => {
    const label = chosen.indexOf(fixtures[cut.fixture]) + 1;
    if (!label) return cut;
    let top = height,
      bottom = -1,
      left = width,
      right = -1;
    const mine = new Uint8Array(n);
    for (let i = 0; i < n; i++)
      if (own[i] === label && renderMask.data[i] === FIXTURE_REGION) {
        mine[i] = 1;
        top = Math.min(top, Math.floor(i / width));
        bottom = Math.max(bottom, Math.floor(i / width));
        left = Math.min(left, i % width);
        right = Math.max(right, i % width);
      }
    if (bottom < 0) return cut;
    const fixtureHeight = bottom - top + 1,
      fixtureWidth = right - left + 1;
    const alpha = Uint8Array.from(cut.alpha);
    let changed = false;
    const at = (x: number, y: number) => (cut.top + y) * width + cut.left + x;
    const box = (piece: number[]) => {
      let minX = width,
        maxX = -1,
        minY = height,
        maxY = -1;
      for (const i of piece) {
        minX = Math.min(minX, i % width);
        maxX = Math.max(maxX, i % width);
        minY = Math.min(minY, Math.floor(i / width));
        maxY = Math.max(maxY, Math.floor(i / width));
      }
      return { minX, maxX, minY, maxY };
    };
    const clear = (pixels: Iterable<number>) => {
      for (const i of pixels) {
        const x = (i % width) - cut.left,
          y = Math.floor(i / width) - cut.top;
        if (x >= 0 && y >= 0 && x < cut.width && y < cut.height) alpha[y * cut.width + x] = 0;
      }
    };
    if (input.detached) {
      const near = input.detached.near;
      const seen = new Uint8Array(cut.width * cut.height);
      for (let s = 0; s < seen.length; s++) {
        if (seen[s] || alpha[s] < 128) continue;
        const piece: number[] = [];
        const stack = [s];
        seen[s] = 1;
        let touches = false;
        while (stack.length) {
          const k = stack.pop()!;
          const x = k % cut.width,
            y = Math.floor(k / cut.width);
          const i = at(x, y);
          piece.push(i);
          if (!touches)
            for (let dy = -near; dy <= near && !touches; dy++)
              for (let dx = -near; dx <= near && !touches; dx++) {
                const xx = (i % width) + dx,
                  yy = Math.floor(i / width) + dy;
                if (xx >= 0 && yy >= 0 && xx < width && yy < height && mine[yy * width + xx]) touches = true;
              }
          for (const [nx, ny] of [
            [x - 1, y],
            [x + 1, y],
            [x, y - 1],
            [x, y + 1],
          ]) {
            if (nx < 0 || ny < 0 || nx >= cut.width || ny >= cut.height) continue;
            const q = ny * cut.width + nx;
            if (seen[q] || alpha[q] < 128) continue;
            seen[q] = 1;
            stack.push(q);
          }
        }
        if (touches) continue;
        const b = box(piece);
        if (
          piece.length < input.detached.min ||
          Math.min(b.maxX - b.minX, b.maxY - b.minY) + 1 < input.detached.side
        )
          continue;
        clear(piece);
        changed = true;
        trimmed.push({
          fixture: cut.fixture,
          pixels: piece.length,
          width: b.maxX - b.minX + 1,
          height: b.maxY - b.minY + 1,
          why: 'detached',
        });
      }
    }
    if (input.side) {
      const outside = new Uint8Array(n);
      for (let y = 0; y < cut.height; y++)
        for (let x = 0; x < cut.width; x++)
          if (alpha[y * cut.width + x] >= 128 && !mine[at(x, y)]) outside[at(x, y)] = 1;
      const dist = new Uint16Array(n).fill(65535);
      let front: number[] = [];
      for (let i = 0; i < n; i++)
        if (mine[i]) {
          dist[i] = 0;
          front.push(i);
        }
      for (let step = 1; front.length; step++) {
        const next: number[] = [];
        for (const i of front)
          for (const j of [i - 1, i + 1, i - width, i + width]) {
            if (j < 0 || j >= n || !outside[j] || dist[j] !== 65535) continue;
            dist[j] = step;
            next.push(j);
          }
        front = next;
      }
      const seen = new Uint8Array(n);
      for (let s = 0; s < n; s++) {
        if (!outside[s] || seen[s] || dist[s] === 65535 || dist[s] <= far) continue;
        const piece: number[] = [];
        const stack = [s];
        seen[s] = 1;
        while (stack.length) {
          const i = stack.pop()!;
          piece.push(i);
          for (const j of [i - 1, i + 1, i - width, i + width])
            if (j >= 0 && j < n && outside[j] && !seen[j] && dist[j] > far) {
              seen[j] = 1;
              stack.push(j);
            }
        }
        const b = box(piece);
        const pieceHeight = b.maxY - b.minY + 1;
        const pieceWidth = b.maxX - b.minX + 1;
        if (
          b.minY < top ||
          pieceHeight > input.side.thin * fixtureHeight ||
          piece.length < input.side.min ||
          pieceWidth > input.side.wide * fixtureWidth
        )
          continue;
        // With the outside pixels on its rows that join it to the fixture (its stem).
        const stem = new Set(piece);
        for (let i = 0; i < n; i++)
          if (outside[i] && dist[i] <= far && dist[i] > 0) {
            const y = Math.floor(i / width),
              x = i % width;
            if (y >= b.minY - 1 && y <= b.maxY + 1 && x >= b.minX - far - 1 && x <= b.maxX + far + 1)
              stem.add(i);
          }
        clear(stem);
        changed = true;
        trimmed.push({
          fixture: cut.fixture,
          pixels: stem.size,
          width: b.maxX - b.minX + 1,
          height: pieceHeight,
          why: 'side',
        });
      }
    }
    if (extra && anyNear) {
      const mineNear = growSquare(mine, width, height, extra === 'mask' ? CARRIED_MASK.grow : near0);
      if (extra === 'mask') {
        const { model, render } = input;
        if (model && render) {
          let count = 0;
          for (let y = 0; y < cut.height; y++)
            for (let x = 0; x < cut.width; x++) {
              const k = y * cut.width + x;
              if (alpha[k] < 128) continue;
              const i = at(x, y);
              if (mineNear[i] || anyNear[i]) continue;
              const a = rgbToLab(model.data[i * 4], model.data[i * 4 + 1], model.data[i * 4 + 2]);
              const r = rgbToLab(render.data[i * 4], render.data[i * 4 + 1], render.data[i * 4 + 2]);
              const dark = a[0] < r[0] - CARRIED_MASK.dark;
              const metal =
                Math.abs(a[0] - r[0]) > CARRIED_MASK.dark && Math.hypot(a[1], a[2]) < CARRIED_MASK.chroma;
              if (!dark && !metal) continue;
              alpha[k] = 0;
              count++;
            }
          if (count) {
            changed = true;
            trimmed.push({
              fixture: cut.fixture,
              pixels: count,
              width: cut.width,
              height: cut.height,
              why: 'mask',
            });
          }
        }
      } else {
        const seen = new Uint8Array(cut.width * cut.height);
        for (let s = 0; s < seen.length; s++) {
          if (seen[s] || alpha[s] < 128) continue;
          const piece: number[] = [];
          const stack = [s];
          seen[s] = 1;
          let touches = false;
          while (stack.length) {
            const k = stack.pop()!;
            const x = k % cut.width,
              y = Math.floor(k / cut.width);
            const i = at(x, y);
            piece.push(i);
            if (mineNear[i] || anyNear[i]) touches = true;
            for (let dy = -1; dy <= 1; dy++)
              for (let dx = -1; dx <= 1; dx++) {
                const nx = x + dx,
                  ny = y + dy;
                if (nx < 0 || ny < 0 || nx >= cut.width || ny >= cut.height) continue;
                const q = ny * cut.width + nx;
                if (seen[q] || alpha[q] < 128) continue;
                seen[q] = 1;
                stack.push(q);
              }
          }
          if (touches) continue;
          const b = box(piece);
          const w = b.maxX - b.minX + 1,
            h = b.maxY - b.minY + 1;
          if (
            extra === 'thin' &&
            (Math.max(w, h) < CARRIED_THIN.long || pieceThickness(piece, width) > CARRIED_THIN.thick)
          )
            continue;
          if (found) {
            found.push({ fixture: cut.fixture, at: piece });
            continue;
          }
          clear(piece);
          changed = true;
          trimmed.push({ fixture: cut.fixture, pixels: piece.length, width: w, height: h, why: extra });
        }
      }
    }
    return changed ? { ...cut, alpha } : cut;
  });
  return found?.length ? { cuts, trimmed, found } : { cuts, trimmed };
}

/**
 * 'carried2' (2.1절): where `pieces` lie, grown by CARRIED_ZONE (chessboard), less every render fixture
 * grown by `near` (the same band trimCarried keeps away from).
 */
export function carriedZone(
  pieces: readonly (readonly number[])[],
  renderMask: RegionMask,
  near: number = DETACHED_CARRY.near,
): Uint8Array {
  const { width, height } = renderMask;
  const at = new Uint8Array(width * height);
  for (const piece of pieces) for (const i of piece) at[i] = 1;
  const zone = growSquare(at, width, height, CARRIED_ZONE);
  const fixturesNear = growSquare(
    Uint8Array.from(renderMask.data, (v) => (v === FIXTURE_REGION ? 1 : 0)),
    width,
    height,
    near,
  );
  for (let i = 0; i < zone.length; i++) if (fixturesNear[i]) zone[i] = 0;
  return zone;
}

/**
 * docs/photo-shape-20261121.md (T2, in the app since 2026-11-21): a tap the model drew on a basin. Of each basin's cut-out,
 * the 4-connected pieces above the render's basin top that rise at least `rise` × the picture's width
 * and are at most `thin` × the basin's width wide leave the cut-out, and below each the cut-out's
 * row runs under it that stay that narrow (its stem, down to where the model's own rim widens, at most
 * half the basin's height). T1 leaves a tap that rises less than twice its `far`, or the stem inside
 * the render's outline, which the ceramic steps then paint white.
 */
export function trimBasinTaps(input: {
  cuts: readonly Cut[];
  renderMask: RegionMask;
  fixtures: readonly FluxFixture[];
  rise: number;
  thin: number;
}): { cuts: Cut[]; trimmed: TrimmedPiece[] } {
  const { renderMask, fixtures } = input;
  const { width, height } = renderMask;
  const n = width * height;
  const own = fixtureMask(renderMask, fixtures, FLUX_FIXTURE_KINDS).mask.data;
  const chosen = fixtures.filter((f) => f.box && FLUX_FIXTURE_KINDS.includes(f.kind));
  const minRise = Math.max(4, Math.round(width * input.rise));
  const trimmed: TrimmedPiece[] = [];
  const cuts = input.cuts.map((cut) => {
    const fixture = fixtures[cut.fixture];
    const label = chosen.indexOf(fixture) + 1;
    if (!label || fixture.kind !== 'basin') return cut;
    let top = height,
      bottom = -1,
      minX = width,
      maxX = -1;
    for (let i = 0; i < n; i++)
      if (own[i] === label && renderMask.data[i] === FIXTURE_REGION) {
        const y = Math.floor(i / width);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
        minX = Math.min(minX, i % width);
        maxX = Math.max(maxX, i % width);
      }
    if (maxX < 0) return cut;
    const limit = input.thin * (maxX - minX + 1);
    const alpha = Uint8Array.from(cut.alpha);
    const at = (x: number, y: number) => {
      const cx = x - cut.left,
        cy = y - cut.top;
      return cx >= 0 && cy >= 0 && cx < cut.width && cy < cut.height ? cy * cut.width + cx : -1;
    };
    const on = (x: number, y: number) => {
      const k = at(x, y);
      return k >= 0 && alpha[k] >= 128;
    };
    // The cut-out's pieces above the render's top row.
    const seen = new Uint8Array(cut.width * cut.height);
    let changed = false;
    for (let sy = cut.top; sy < Math.min(top, cut.top + cut.height); sy++)
      for (let sx = cut.left; sx < cut.left + cut.width; sx++) {
        const k0 = at(sx, sy);
        if (k0 < 0 || seen[k0] || alpha[k0] < 128) continue;
        const piece: [number, number][] = [];
        const stack: [number, number][] = [[sx, sy]];
        seen[k0] = 1;
        while (stack.length) {
          const [x, y] = stack.pop()!;
          piece.push([x, y]);
          for (const [nx, ny] of [
            [x - 1, y],
            [x + 1, y],
            [x, y - 1],
            [x, y + 1],
          ]) {
            if (ny >= top) continue;
            const k = at(nx, ny);
            if (k >= 0 && !seen[k] && alpha[k] >= 128) {
              seen[k] = 1;
              stack.push([nx, ny]);
            }
          }
        }
        let x0 = width,
          x1 = -1,
          y0 = height;
        for (const [x, y] of piece) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
        }
        if (top - y0 < minRise || x1 - x0 + 1 > limit) continue;
        for (const [x, y] of piece) alpha[at(x, y)] = 0;
        let pixels = piece.length;
        // Its stem: the narrow row runs under it, down to where the model's rim widens.
        let a = x0,
          b = x1;
        for (let y = top; y <= top + (bottom - top) / 2; y++) {
          let run0 = -1;
          for (let x = a - 1; x <= b + 1; x++)
            if (on(x, y)) {
              run0 = x;
              break;
            }
          if (run0 < 0) break;
          let r0 = run0,
            r1 = run0;
          while (on(r0 - 1, y)) r0--;
          while (on(r1 + 1, y)) r1++;
          if (r1 - r0 + 1 > limit) break;
          for (let x = r0; x <= r1; x++) alpha[at(x, y)] = 0;
          pixels += r1 - r0 + 1;
          a = r0;
          b = r1;
        }
        changed = true;
        trimmed.push({ fixture: cut.fixture, pixels, width: x1 - x0 + 1, height: top - y0 });
      }
    return changed ? { ...cut, alpha } : cut;
  });
  return { cuts, trimmed };
}

export type MetalScore = { fixture: number; bands: number; refBands: number; ratio: number };

/**
 * Per ceramic of the finished picture, on the pixels where the model drew it (`colourMask`, 2 px in from
 * its edge), the chrome-like bands, and the same on the render's ceramic.
 */
export function metalScores(input: {
  shown: Pixels;
  colourMask: RegionMask;
  capture: Pixels;
  mask: RegionMask;
  layout: FluxInputLayout;
  fixtures: readonly FluxFixture[];
}): MetalScore[] {
  const { shown, fixtures } = input;
  const { width, height } = shown;
  const n = width * height;
  const size = { width, height };
  const res = fixtureMask(input.colourMask, fixtures);
  const ref = fixtureMask(projectMask(input.mask, input.layout, size), fixtures);
  const capture = projectCapture(input.capture, input.layout, size);
  const L = new Float32Array(n),
    R = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    L[i] = rgbToLab(shown.data[i * 4], shown.data[i * 4 + 1], shown.data[i * 4 + 2])[0];
    R[i] = rgbToLab(capture.data[i * 4], capture.data[i * 4 + 1], capture.data[i * 4 + 2])[0];
  }
  const ones = new Float32Array(n).fill(1);
  const radius = Math.max(3, Math.round(width * 0.03));
  const bandsOf = (values: Float32Array, labels: Uint8Array, k: number) => {
    const label = new Float32Array(n);
    for (let i = 0; i < n; i++) if (labels[i] === k) label[i] = 1;
    const inside = blurInside(label, ones, width, height, 2).mean;
    const blur = blurInside(values, label, width, height, radius).mean;
    let sum = 0,
      count = 0;
    for (let i = 0; i < n; i++)
      if (label[i] && inside[i] >= 0.999) {
        sum += Math.abs(values[i] - blur[i]);
        count++;
      }
    return count >= 200 ? sum / count : undefined;
  };
  const chosen = fixtures
    .map((f, index) => ({ f, index }))
    .filter(({ f }) => f.box && CERAMIC_KINDS.includes(f.kind));
  const scores: MetalScore[] = [];
  for (let k = 1; k <= res.mask.regions.length; k++) {
    const bands = bandsOf(L, res.mask.data, k),
      refBands = bandsOf(R, ref.mask.data, k);
    if (bands === undefined || refBands === undefined) continue;
    scores.push({
      fixture: chosen[k - 1].index,
      bands: +bands.toFixed(2),
      refBands: +refBands.toFixed(2),
      ratio: +(bands / Math.max(0.5, refBands)).toFixed(2),
    });
  }
  return scores;
}

/** A white ceramic (render median L* at least this) … */
export const RECOLOUR_WHITE_L = 70;
/** … the model drew this dark (its median L* under this) is another colour, not shading. */
export const RECOLOUR_DARK_L = 30;

/**
 * The white ceramics the model drew in another colour (2026-11-20, docs/refine-level-20261120.md: a
 * white toilet drawn black beside a black basin, "이거 변기 너무 이상한데?"; the lightness steps then
 * lifted it to a glassy grey): median L* where the model drew it (`colourMask`, on `raw`, the model's
 * own picture) under RECOLOUR_DARK_L where the render's is at least RECOLOUR_WHITE_L. Put back as the
 * render's, as P1.
 */
export function recolouredCeramics(input: {
  raw: Pixels;
  colourMask: RegionMask;
  capture: Pixels;
  mask: RegionMask;
  layout: FluxInputLayout;
  fixtures: readonly FluxFixture[];
}): Set<number> {
  const { raw, fixtures } = input;
  const { width, height } = raw;
  const size = { width, height };
  const res = fixtureMask(input.colourMask, fixtures).mask;
  const ref = fixtureMask(projectMask(input.mask, input.layout, size), fixtures).mask;
  const capture = projectCapture(input.capture, input.layout, size);
  const chosen = fixtures
    .map((f, index) => ({ f, index }))
    .filter(({ f }) => f.box && CERAMIC_KINDS.includes(f.kind));
  const median = (v: number[]) => (v.sort((a, b) => a - b), v[v.length >> 1]);
  const found = new Set<number>();
  for (let k = 1; k <= chosen.length; k++) {
    const a: number[] = [],
      b: number[] = [];
    for (let i = 0; i < width * height; i++) {
      if (res.data[i] === k) a.push(rgbToLab(raw.data[i * 4], raw.data[i * 4 + 1], raw.data[i * 4 + 2])[0]);
      if (ref.data[i] === k)
        b.push(rgbToLab(capture.data[i * 4], capture.data[i * 4 + 1], capture.data[i * 4 + 2])[0]);
    }
    if (a.length < 200 || b.length < 200) continue;
    if (median(b) >= RECOLOUR_WHITE_L && median(a) < RECOLOUR_DARK_L) found.add(chosen[k - 1].index);
  }
  return found;
}

/** The ceramics that look metal. */
/**
 * docs/photo-shape-20261121.md (S1): how alike the outline the model drew (its cut-out, after T1) and
 * the render's fixture are, each stretched to its own box on a 32 × 32 grid (a cell counts when half
 * of it is covered), as overlap over union: the outline alone, not its place or size. A basin the
 * model redrew as another shape (a square pedestal as a round column, a black vessel as a lump, a
 * trapezoid as a round basin with a tap) scores lower than one it kept.
 */
export type OutlineScore = { fixture: number; kind: FluxFixture['kind']; shape: number };

const OUTLINE_GRID = 32;
function stretched(
  set: (i: number) => boolean,
  box: { l: number; t: number; r: number; b: number },
  width: number,
) {
  const grid = new Float32Array(OUTLINE_GRID * OUTLINE_GRID),
    count = new Float32Array(OUTLINE_GRID * OUTLINE_GRID);
  const bw = box.r - box.l + 1,
    bh = box.b - box.t + 1;
  for (let y = box.t; y <= box.b; y++)
    for (let x = box.l; x <= box.r; x++) {
      const k =
        Math.min(OUTLINE_GRID - 1, Math.floor(((y - box.t) / bh) * OUTLINE_GRID)) * OUTLINE_GRID +
        Math.min(OUTLINE_GRID - 1, Math.floor(((x - box.l) / bw) * OUTLINE_GRID));
      count[k]++;
      if (set(y * width + x)) grid[k]++;
    }
  return grid.map((v, k) => (count[k] && v / count[k] >= 0.5 ? 1 : 0));
}

/** `cuts` after T1; `renderMask` as trimProtrusions takes it. */
export function outlineScores(input: {
  cuts: readonly Cut[];
  renderMask: RegionMask;
  fixtures: readonly FluxFixture[];
}): OutlineScore[] {
  const { renderMask, fixtures } = input;
  const { width, height } = renderMask;
  const own = fixtureMask(renderMask, fixtures, FLUX_FIXTURE_KINDS).mask.data;
  const chosen = fixtures.filter((f) => f.box && FLUX_FIXTURE_KINDS.includes(f.kind));
  const scores: OutlineScore[] = [];
  for (const cut of input.cuts) {
    const label = chosen.indexOf(fixtures[cut.fixture]) + 1;
    if (!label) continue;
    const isRender = (i: number) => own[i] === label && renderMask.data[i] === FIXTURE_REGION;
    const isCut = (i: number) => {
      const x = (i % width) - cut.left,
        y = Math.floor(i / width) - cut.top;
      return x >= 0 && y >= 0 && x < cut.width && y < cut.height && cut.alpha[y * cut.width + x] >= 128;
    };
    const boxOf = (set: (i: number) => boolean) => {
      let l = width,
        t = height,
        r = -1,
        b = -1;
      for (let i = 0; i < width * height; i++)
        if (set(i)) {
          const x = i % width,
            y = Math.floor(i / width);
          if (x < l) l = x;
          if (x > r) r = x;
          if (y < t) t = y;
          if (y > b) b = y;
        }
      return r < 0 ? undefined : { l, t, r, b };
    };
    const rb = boxOf(isRender),
      cb = boxOf(isCut);
    if (!rb || !cb) continue;
    const a = stretched(isCut, cb, width),
      b = stretched(isRender, rb, width);
    let both = 0,
      either = 0;
    for (let k = 0; k < a.length; k++) {
      if (a[k] && b[k]) both++;
      if (a[k] || b[k]) either++;
    }
    scores.push({
      fixture: cut.fixture,
      kind: fixtures[cut.fixture].kind,
      shape: +(both / Math.max(1, either)).toFixed(3),
    });
  }
  return scores;
}

export function metalCeramics(scores: readonly MetalScore[]): Set<number> {
  return new Set(
    scores.filter((s) => s.bands >= METAL_BANDS && s.ratio >= METAL_RATIO).map((s) => s.fixture),
  );
}

const linear = (byte: number) => {
  const c = byte / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

/**
 * The paste of the basins C2 puts back (open issue 2-d, docs/render-paste-20261205.md; the app since step
 * 126, blind 5 / 3 / 0). `edge` (E1): faces 1–`reach` px outside the pasted outline whose L* differs from the render's (lit as
 * the paste) by more than `diff` take the render's, so the model's own basin left just outside goes.
 * `light` (E2): the paste's gain without its tint, its change from 1 cut to `keep`.
 */
export const PASTE_E12 = { edge: { reach: 4, diff: 12 }, light: { keep: 0.25 } } as const;

const lightness = (r: number, g: number, b: number) => {
  const y = 0.2126 * r + 0.7152 * g + 0.0722 * b;
  return y > 216 / 24389 ? 116 * Math.cbrt(y) - 16 : (24389 / 27) * y;
};

/** The fixtures with their boxes moved by (dx, dy), in shares of the picture's width and height. */
export function moveBoxes(fixtures: readonly FluxFixture[], dx: number, dy: number): FluxFixture[] {
  return fixtures.map((f) =>
    f.box ? { ...f, box: [f.box[0] + dx, f.box[1] + dy, f.box[2] + dx, f.box[3] + dy] } : f,
  );
}

/**
 * `shown`: the picture finished without the cut-outs of `metal`, the model's shift `dx`, `dy`; the
 * render's pixels of those ceramics go on at their place, lit by the model's light around them.
 * PASTE_E12 applies to the fixtures of `reshaped` only (C2's basins); `old`: not at all (before step 126).
 * `boxes` 'b1' (docs/basin-band-20261223.md, the app since step 180): a fixture pixel no box holds takes its owner
 * from the boxes moved by the shift, as fixture-outline.ts `movedFixtures`. Without it the rows a moved basin
 * has below its unmoved box have no owner and keep the model's basin (a grey band along the bottom).
 */
export function pasteRenderFixtures(input: {
  shown: Pixels;
  capture: Pixels;
  mask: RegionMask;
  layout: FluxInputLayout;
  fixtures: readonly FluxFixture[];
  metal: ReadonlySet<number>;
  dx: number;
  dy: number;
  reshaped?: ReadonlySet<number>;
  old?: boolean;
  boxes?: 'b1';
}): Pixels {
  const { shown, fixtures, metal, dx, dy } = input;
  const { width, height } = shown;
  const n = width * height;
  const size = { width, height };
  const render = shiftMask(projectMask(input.mask, input.layout, size), dx, dy);
  const own = fixtureMask(render, fixtures).mask.data;
  if (input.boxes === 'b1' && (dx || dy)) {
    const moved = fixtureMask(render, moveBoxes(fixtures, dx / width, dy / height)).mask.data;
    for (let i = 0; i < n; i++) if (!own[i]) own[i] = moved[i];
  }
  const chosen = fixtures
    .map((f, index) => ({ f, index }))
    .filter(({ f }) => f.box && CERAMIC_KINDS.includes(f.kind));
  const capture = projectCapture(input.capture, input.layout, size);
  // The capture's pixel under each result pixel (the result is the capture moved by dx, dy).
  const from = (i: number) => {
    const x = (i % width) - dx,
      y = Math.floor(i / width) - dy;
    return x < 0 || y < 0 || x >= width || y >= height ? -1 : y * width + x;
  };
  const out = new Uint8ClampedArray(shown.data);
  for (let k = 1; k <= chosen.length; k++) {
    if (!metal.has(chosen[k - 1].index)) continue;
    // Steps from the fixture, for the ring of faces 2–8 px outside it.
    const dist = new Uint8Array(n).fill(255);
    let front: number[] = [];
    for (let i = 0; i < n; i++)
      if (own[i] === k) {
        dist[i] = 0;
        front.push(i);
      }
    for (let step = 1; step <= 8 && front.length; step++) {
      const next: number[] = [];
      for (const i of front)
        for (const j of [i - 1, i + 1, i - width, i + width]) {
          if (j < 0 || j >= n || dist[j] !== 255) continue;
          dist[j] = step;
          next.push(j);
        }
      front = next;
    }
    const model = [0, 0, 0],
      ours = [0, 0, 0];
    let count = 0;
    for (let i = 0; i < n; i++) {
      if (dist[i] < 2 || dist[i] > 8 || !render.data[i] || render.data[i] === FIXTURE_REGION) continue;
      const j = from(i);
      if (j < 0) continue;
      for (let c = 0; c < 3; c++) {
        model[c] += linear(shown.data[i * 4 + c]);
        ours[c] += linear(capture.data[j * 4 + c]);
      }
      count++;
    }
    const trial = !input.old && input.reshaped?.has(chosen[k - 1].index) ? PASTE_E12 : undefined;
    let gain = lightGain(model, ours, count);
    if (trial?.light) {
      const lm = 0.2126 * model[0] + 0.7152 * model[1] + 0.0722 * model[2],
        lo = 0.2126 * ours[0] + 0.7152 * ours[1] + 0.0722 * ours[2];
      const base = lightGain([lm, lm, lm], [lo, lo, lo], count)[0];
      const g = 1 + trial.light.keep * (base - 1);
      gain = [g, g, g];
    }
    const lit = (j: number, c: number) => linear(capture.data[j * 4 + c]) * gain[c];
    for (let i = 0; i < n; i++) {
      if (own[i] !== k) continue;
      const j = from(i);
      if (j < 0) continue;
      for (let c = 0; c < 3; c++) out[i * 4 + c] = toByte(lit(j, c));
    }
    if (trial?.edge)
      for (let i = 0; i < n; i++) {
        if (dist[i] < 1 || dist[i] > trial.edge.reach || own[i] || !render.data[i]) continue;
        const j = from(i);
        if (j < 0) continue;
        const ours = lightness(lit(j, 0), lit(j, 1), lit(j, 2));
        const now = lightness(
          linear(shown.data[i * 4]),
          linear(shown.data[i * 4 + 1]),
          linear(shown.data[i * 4 + 2]),
        );
        if (Math.abs(now - ours) <= trial.edge.diff) continue;
        for (let c = 0; c < 3; c++) out[i * 4 + c] = toByte(lit(j, c));
      }
  }
  return { width, height, data: out };
}

/**
 * The small dark points along a pasted basin's underside (open issue 2-d, docs/limits-ideas-20261206.md
 * 9절; the app since step 134, blind step 133: better 2 / same 1 / worse 0). E1 fills the band outside the
 * render's outline only where the model's own basin differed enough, so single darker pixels stay in a
 * light row under the basin. `least`: a paste that changed fewer pixels is left alone; `grow`: the
 * changed pixels grown by this many px; only on the bottom boundary rows of the fixture outline (a fixture
 * pixel with a non-fixture pixel below, or a non-fixture pixel with a fixture pixel above), so the
 * basin's inside, its tap and vertical edges are not touched. There a pixel `drop` L* darker than the
 * median of its row's 2·`row`+1 pixels takes their per-channel median.
 */
export const PASTE_SPECK = { drop: 6, grow: 2, row: 3, least: 300 } as const;

/**
 * `shown`: the picture after the paste; `before`: the same picture pasted the way before step 126
 * (`old`), so the pixels PASTE_E12 gave are where the two differ; `outline`: the fixture outline the
 * steps used (255: fixture).
 */
export function fillPasteSpecks(input: { shown: Pixels; before: Pixels; outline: RegionMask }): {
  image: Pixels;
  filled: number;
} {
  const { shown, before, outline } = input;
  const { width: w, height: h } = shown;
  const n = w * h;
  const { drop, grow, row, least } = PASTE_SPECK;
  const changed: number[] = [];
  for (let i = 0; i < n; i++)
    if (
      shown.data[i * 4] !== before.data[i * 4] ||
      shown.data[i * 4 + 1] !== before.data[i * 4 + 1] ||
      shown.data[i * 4 + 2] !== before.data[i * 4 + 2]
    )
      changed.push(i);
  if (changed.length < least) return { image: shown, filled: 0 };
  const region = new Uint8Array(n);
  for (const i of changed) {
    const x = i % w,
      y = (i / w) | 0;
    for (let dy = -grow; dy <= grow; dy++)
      for (let dx = -grow; dx <= grow; dx++) {
        const xx = x + dx,
          yy = y + dy;
        if (xx >= 0 && yy >= 0 && xx < w && yy < h) region[yy * w + xx] = 1;
      }
  }
  const ol = outline.data;
  for (let i = 0; i < n; i++) {
    const bottom =
      (ol[i] === 255 && i + w < n && ol[i + w] !== 255) || (ol[i] !== 255 && i - w >= 0 && ol[i - w] === 255);
    if (!bottom) region[i] = 0;
  }
  const d = shown.data;
  const L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = lightness(linear(d[i * 4]), linear(d[i * 4 + 1]), linear(d[i * 4 + 2]));
  const out = new Uint8ClampedArray(d);
  const mid = row;
  let filled = 0;
  for (let y = 2; y < h - 2; y++)
    for (let x = row; x < w - row; x++) {
      const i = y * w + x;
      if (!region[i]) continue;
      const near: number[] = [];
      for (let k = -row; k <= row; k++) near.push(L[i + k]);
      near.sort((p, q) => p - q);
      if (near[mid] - L[i] < drop) continue;
      for (let c = 0; c < 3; c++) {
        const values: number[] = [];
        for (let k = -row; k <= row; k++) values.push(d[(i + k) * 4 + c]);
        out[i * 4 + c] = values.sort((p, q) => p - q)[mid];
      }
      filled++;
    }
  return filled ? { image: { width: w, height: h, data: out }, filled } : { image: shown, filled: 0 };
}
