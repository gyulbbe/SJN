import { describe, expect, it } from 'vitest';
import { FIXTURE_REGION, type Pixels, type RegionMask } from '../src/lib/ai-export/color';
import { cutoutMask, type Cut } from '../src/lib/ai-export/fixture-outline';
import { findMoved, placeMoved } from '../src/lib/ai-export/moved-product';
import type { FluxFixture } from '../src/lib/ai-export/scene-contract';

/** Step 189's switch (docs/band-wall-20261224.md 7절): off in the app. */
const W = 400,
  H = 300;
const layout = {
  width: W,
  height: H,
  scale: 1,
  x: 0,
  y: 0,
  contentWidth: W,
  contentHeight: H,
};
type Rect = [number, number, number, number];
const TOILET: Rect[] = [
  [200, 120, 230, 220],
  [150, 170, 230, 220],
];
const BASIN: Rect[] = [[215, 90, 250, 160]];
const inside = (rects: Rect[], x: number, y: number) =>
  rects.some(([l, t, r, b]) => x >= l && x < r && y >= t && y < b);
const fixture = (kind: 'toilet' | 'basin', rects: Rect[]): FluxFixture => ({
  kind,
  forms: [],
  face: 'floor',
  color: '#ffffff',
  finish: 'glossy',
  sizeMm: [400, 700, 700],
  box: [
    Math.min(...rects.map((r) => r[0])) / W,
    Math.min(...rects.map((r) => r[1])) / H,
    Math.max(...rects.map((r) => r[2])) / W,
    Math.max(...rects.map((r) => r[3])) / H,
  ],
});
const mask = (all: Rect[]): RegionMask => ({
  width: W,
  height: H,
  regions: [{ key: 'face:back', kind: 'wall', label: 'wall' } as unknown as RegionMask['regions'][number]],
  data: Uint8Array.from({ length: W * H }, (_, i) =>
    inside(all, i % W, Math.floor(i / W)) ? FIXTURE_REGION : 1,
  ),
});
const picture = (rects: Rect[], wall: number[], product: number[]): Pixels => {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let i = 0; i < W * H; i++)
    data.set([...(inside(rects, i % W, Math.floor(i / W)) ? product : wall), 255], i * 4);
  return { width: W, height: H, data };
};
const by = (rects: Rect[], dx: number, dy: number): Rect[] =>
  rects.map(([l, t, r, b]) => [l + dx, t + dy, r + dx, b + dy]);
const cutOf = (index: number, rects: Rect[]): Cut => {
  const alpha = new Uint8Array(W * H);
  for (let i = 0; i < alpha.length; i++) if (inside(rects, i % W, Math.floor(i / W))) alpha[i] = 255;
  return { fixture: index, left: 0, top: 0, width: W, height: H, alpha };
};
const still = { dx: 0, dy: 0 };
const at = (p: Pixels, x: number, y: number) => [...p.data.subarray((y * W + x) * 4, (y * W + x) * 4 + 3)];

describe('findMoved', () => {
  it('finds how far the model moved a fixture, and nothing where it stands in its place', () => {
    const fixtures = [fixture('toilet', TOILET)];
    const renderMask = mask(TOILET);
    const found = findMoved({
      cuts: [cutOf(0, by(TOILET, -29, 5))],
      renderMask,
      fixtures,
      shift: still,
    }).groups;
    expect(found).toHaveLength(1);
    expect(found[0]).toMatchObject({ fixtures: [0], dx: -29, dy: 5, size: 1 });
    expect(found[0].before).toBeLessThan(0.6);
    expect(found[0].after).toBeGreaterThan(0.95);
    expect(
      findMoved({ cuts: [cutOf(0, by(TOILET, -4, 2))], renderMask, fixtures, shift: still }).groups,
    ).toEqual([]);
  });
  it('leaves another shape or size alone', () => {
    const fixtures = [fixture('toilet', TOILET)];
    const renderMask = mask(TOILET);
    for (const drawn of [[[100, 120, 140, 160]], [[90, 60, 240, 200]]] as Rect[][])
      expect(findMoved({ cuts: [cutOf(0, drawn)], renderMask, fixtures, shift: still }).groups).toEqual([]);
  });
  it('takes an overlapping fixture along only when it moved the same way', () => {
    const fixtures = [fixture('toilet', TOILET), fixture('basin', BASIN)];
    const renderMask = mask([...TOILET, ...BASIN]);
    const together = findMoved({
      cuts: [cutOf(0, by(TOILET, -40, 0)), cutOf(1, by(BASIN, -40, 0))],
      renderMask,
      fixtures,
      shift: still,
    }).groups;
    expect(together.map((g) => [...g.fixtures].sort())).toEqual([[0, 1]]);
    const alone = findMoved({
      cuts: [cutOf(0, by(TOILET, -40, 0)), cutOf(1, BASIN)],
      renderMask,
      fixtures,
      shift: still,
    }).groups;
    expect(alone.flatMap((g) => g.fixtures)).not.toContain(1);
  });
});

describe('placeMoved', () => {
  const render = {
    capture: picture(TOILET, [60, 60, 60], [240, 240, 240]),
    mask: mask(TOILET),
    behind: { image: picture([], [60, 60, 60], [0, 0, 0]), mask: mask([]) },
    layout,
    fixtures: [fixture('toilet', TOILET)],
  };
  const frame = { aligned: true, dx: 0, dy: 0 };
  const drawn = by(TOILET, -30, 0);
  const input = {
    ...render,
    raw: picture(drawn, [90, 90, 90], [250, 250, 250]),
    cuts: [cutOf(0, drawn)],
  };
  it('gives back the same input when nothing moved or the framing is not the design’s', () => {
    const inPlace = {
      ...input,
      raw: picture(TOILET, [90, 90, 90], [250, 250, 250]),
      cuts: [cutOf(0, TOILET)],
    };
    for (const mode of ['M1', 'M1s', 'M2'] as const) {
      expect(placeMoved(inPlace, frame, { mode }).input).toBe(inPlace);
      expect(placeMoved(input, { ...frame, aligned: false }, { mode }).input).toBe(input);
    }
  });
  it('puts the model’s fixture on its place and wall in the model’s colour where it was (M1)', () => {
    const { input: put, groups } = placeMoved(input, frame, { mode: 'M1' });
    expect(groups[0]).toMatchObject({ dx: -30, dy: 0 });
    expect(at(put.raw, 225, 200)).toEqual([250, 250, 250]);
    expect(at(put.raw, 125, 200)).toEqual([90, 90, 90]);
    expect(put.cuts[0].alpha[200 * W + 225]).toBe(255);
    expect(put.cuts[0].alpha[200 * W + 125]).toBe(0);
  });
  it('fits the size too (M1s)', () => {
    const large: Rect[] = [
      [170, 108, 203, 218],
      [115, 163, 203, 218],
    ];
    const { groups } = placeMoved(
      { ...input, raw: picture(large, [90, 90, 90], [250, 250, 250]), cuts: [cutOf(0, large)] },
      frame,
      { mode: 'M1s' },
    );
    expect(groups[0].size).toBeLessThan(0.95);
    expect(groups[0].sized).toBeGreaterThan(groups[0].after);
  });
  it('moves the render instead and leaves the model’s picture (M2)', () => {
    const { input: put } = placeMoved(input, frame, { mode: 'M2' });
    expect(put.raw).toBe(input.raw);
    expect(at(put.capture, 195, 200)).toEqual([240, 240, 240]);
    expect(at(put.capture, 225, 200)).toEqual([60, 60, 60]);
    expect(put.mask.data[200 * W + 225]).toBe(1);
    expect(put.fixtures[0].box[0]).toBeCloseTo(render.fixtures[0].box[0] - 30 / W, 6);
  });
  it('leaves a small loose piece of the cut-out behind', () => {
    const withValve = [...drawn, [60, 180, 68, 188] as Rect];
    const { input: put } = placeMoved(
      { ...input, raw: picture(withValve, [90, 90, 90], [250, 250, 250]), cuts: [cutOf(0, withValve)] },
      frame,
      { mode: 'M1' },
    );
    expect(put.cuts[0].alpha[184 * W + 94]).toBe(0);
    expect(at(put.raw, 94, 184)).toEqual([90, 90, 90]);
  });
  it('keeps the model’s line at the room’s edge, a backdrop pixel by the mask, beside the fixture', () => {
    // The room ends under the toilet the model drew: its foot is on row 219, the row below is backdrop.
    const open = (m: RegionMask): RegionMask => ({
      ...m,
      data: m.data.map((v, i) => (i >= 220 * W ? 0 : v)),
    });
    const raw = structuredClone(input.raw);
    for (let x = 0; x < W; x++) raw.data.set([200, 200, 200], (220 * W + x) * 4);
    const { input: put } = placeMoved(
      {
        ...input,
        raw,
        mask: open(render.mask),
        behind: { ...render.behind, mask: open(render.behind.mask) },
      },
      frame,
      { mode: 'M1' },
    );
    expect(at(put.raw, 150, 220)).toEqual([200, 200, 200]);
    expect(at(put.raw, 125, 200)).toEqual([90, 90, 90]);
  });
});

it('a fixture put back leaves no piece of the render’s outside its cut-out', () => {
  const fixtures = [fixture('toilet', TOILET)];
  const smaller: Rect[] = [
    [203, 126, 228, 220],
    [155, 173, 228, 220],
  ];
  const base = {
    model: picture(smaller, [90, 90, 90], [250, 250, 250]),
    renderMask: mask(TOILET),
    behindMask: mask([]),
    fixtures,
    cuts: [cutOf(0, smaller)],
  };
  const { mask: outline } = cutoutMask({ ...base, placed: new Set([0]) });
  for (let i = 0; i < W * H; i++)
    expect(outline.data[i] === FIXTURE_REGION).toBe(inside(smaller, i % W, Math.floor(i / W)));
});
