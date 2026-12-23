import { describe, expect, it } from 'vitest';
import { FIXTURE_REGION, rgbToLab, type Pixels, type RegionMask } from '../src/lib/ai-export/color';
import { fluxInputLayout } from '../src/lib/ai-export/contract';
import { REFINE_LIGHT_KEEP, refineCurrentResult } from '../src/lib/ai-export/current-refine';
import { restoreJoints, restoreResultJoints, type FaceColour } from '../src/lib/ai-export/joints';

/**
 * The design's fine colour and the light's colour on a restored face (joints.ts FaceColour,
 * docs/grout-colour-20261223.md): a wall over a floor, a fixture on the wall.
 */
const W = 240,
  H = 160;
type Rgb = [number, number, number];
const lum = (c: Rgb) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
const TILE: Rgb = [205, 170, 130],
  // Bluish grey of the tile's luminance: today's one ratio is 1 on it.
  GROUT = [0, 0, 0].map((_, c) => Math.round(lum(TILE)) + [-6, 0, 12][c]) as Rgb,
  FLOOR: Rgb = [150, 150, 150],
  WHITE: Rgb = [240, 240, 238];
const inFixture = (x: number, y: number) => x > 100 && x < 130 && y > 60 && y < 100;
// One pixel wide: the blur's radius is 3 px at this size (12 at a real picture's).
const isLine = (x: number, y: number) => y < 110 && (x % 24 < 1 || y % 24 < 1);
const picture = (at: (x: number, y: number) => Rgb): Pixels => {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set([...at(x, y), 255], (y * W + x) * 4);
  return { width: W, height: H, data };
};
const mask: RegionMask = {
  width: W,
  height: H,
  regions: [
    { key: 'wall', kind: 'wall' },
    { key: 'floor', kind: 'floor' },
  ],
  data: Uint8Array.from({ length: W * H }, (_, i) =>
    inFixture(i % W, (i / W) | 0) ? FIXTURE_REGION : i / W < 110 ? 1 : 2,
  ),
};
const design = (grout: Rgb) =>
  picture((x, y) => (inFixture(x, y) ? WHITE : y >= 110 ? FLOOR : isLine(x, y) ? grout : TILE));
// The model's answer: the wall without its lines, and with `blotch` a bluish spot on it.
const answer = (blotch = false) =>
  picture((x, y) => {
    if (inFixture(x, y)) return WHITE;
    if (y >= 110) return FLOOR;
    return blotch && Math.hypot(x - 180, y - 55) < 28 ? [185, 172, 152] : TILE;
  });
const restore = (reference: Pixels, result: Pixels, colour?: FaceColour) =>
  restoreJoints(
    reference,
    result,
    mask,
    new Set([1]),
    { dx: 0, dy: 0 },
    0,
    undefined,
    0,
    undefined,
    undefined,
    colour,
  );
const lab = (p: Pixels, x: number, y: number) => {
  const i = (y * W + x) * 4;
  return rgbToLab(p.data[i], p.data[i + 1], p.data[i + 2]);
};
const apart = (p: Pixels, a: [number, number], b: [number, number]) => {
  const [u, v] = [lab(p, ...a), lab(p, ...b)];
  return Math.hypot(u[1] - v[1], u[2] - v[2]);
};
const LINE: [number, number] = [48, 36],
  BODY: [number, number] = [36, 36];

describe('the design colour on a restored face', () => {
  it("without it a grout that differs from its tile in colour only is lost; 'g2' brings it back", () => {
    const reference = design(GROUT);
    const wanted = apart(reference, LINE, BODY);
    expect(wanted).toBeGreaterThan(15);
    expect(apart(restore(reference, answer()), LINE, BODY)).toBeLessThan(0.1 * wanted);
    expect(apart(restore(reference, answer(), { groutColour: 'g2' }), LINE, BODY)).toBeGreaterThan(
      0.8 * wanted,
    );
  });

  it('leaves the lightness as today', () => {
    const reference = design(GROUT);
    const today = restore(reference, answer()),
      now = restore(reference, answer(), { groutColour: 'g2' });
    for (let y = 8; y < 100; y += 3)
      for (let x = 8; x < 230; x += 3)
        expect(Math.abs(lab(now, x, y)[0] - lab(today, x, y)[0])).toBeLessThan(0.8);
  });

  it('changes nothing that shows on a colourless wall', () => {
    const plain = (p: Pixels) =>
      picture((x, y) => {
        const v = Math.round(lum([...p.data.slice((y * W + x) * 4, (y * W + x) * 4 + 3)] as Rgb));
        return [v, v, v];
      });
    const reference = plain(design([90, 90, 90])),
      result = plain(answer());
    const today = restore(reference, result);
    for (const colour of [{ groutColour: 'g2' }, { lightTint: 't1' }] as FaceColour[]) {
      const now = restore(reference, result, colour);
      expect(now.data.every((v, i) => Math.abs(v - today.data[i]) <= 1)).toBe(true);
    }
  });

  it('takes a broad colour blotch of the model away, half of it or more', () => {
    const reference = design(TILE);
    const spot: [number, number] = [180, 55];
    const today = apart(restore(reference, answer(true)), spot, BODY);
    expect(today).toBeGreaterThan(5);
    expect(apart(restore(reference, answer(true), { lightTint: 't1' }), spot, BODY)).toBeLessThan(1);
    // The fine colour alone leaves it: it is the light's.
    expect(apart(restore(reference, answer(true), { groutColour: 'g2' }), spot, BODY)).toBeGreaterThan(
      today / 2,
    );
  });

  it('touches neither the next face nor a fixture, and no switch is as before', () => {
    const reference = design(GROUT),
      result = answer(true);
    const now = restore(reference, result, { groutColour: 'g2', lightTint: 't1' });
    for (let i = 0; i < W * H; i++)
      if (mask.data[i] !== 1)
        expect([...now.data.slice(i * 4, i * 4 + 4)]).toEqual([...result.data.slice(i * 4, i * 4 + 4)]);
    expect(restore(reference, result, {}).data).toEqual(restore(reference, result).data);
  });
});

describe("today's method (step 184)", () => {
  it('has both on by default; both false is the restore of 9d69167 (no FaceColour)', () => {
    const layout = fluxInputLayout(W, H);
    const plain: RegionMask = { ...mask, data: mask.data.map((_, i) => (i / W < 110 ? 1 : 2)) };
    const capture = picture((x, y) => (y >= 110 ? FLOOR : isLine(x, y) ? GROUT : TILE));
    // Widened joints a step darker, so they are lines in lightness too (the joint score reads that).
    const joints = picture((x, y) => (y >= 110 ? FLOOR : isLine(x, y) ? [120, 125, 135] : TILE));
    const raw: Pixels = {
      width: layout.width * 2,
      height: layout.height * 2,
      data: new Uint8ClampedArray(layout.width * layout.height * 16),
    };
    const drawn = answer(true);
    for (let v = 0; v < raw.height; v++)
      for (let u = 0; u < raw.width; u++) {
        const x = Math.max(0, Math.min(W - 1, Math.floor(((u + 0.5) / 2 - layout.x) / layout.scale))),
          y = Math.max(0, Math.min(H - 1, Math.floor(((v + 0.5) / 2 - layout.y) / layout.scale)));
        const from = inFixture(x, y)
          ? [...TILE, 255]
          : drawn.data.slice((y * W + x) * 4, (y * W + x) * 4 + 4);
        raw.data.set(from, (v * raw.width + u) * 4);
      }
    const input = { raw, capture, joints, mask: plain, layout, fixtures: [] };
    const app = refineCurrentResult(input),
      set = refineCurrentResult({ ...input, tuning: { groutColour: 'g2', lightTint: 't1' } }),
      off = refineCurrentResult({ ...input, tuning: { groutColour: false, lightTint: false } });
    expect(app.joints?.restored.length).toBeGreaterThan(0);
    expect(app.shown!.data).toEqual(set.shown!.data);
    const { dx, dy } = off.review.framing;
    const before = restoreResultJoints({
      capture,
      joints,
      mask: plain,
      layout,
      result: raw,
      frame: { dx, dy },
      lightKeep: REFINE_LIGHT_KEEP,
    });
    expect(off.joints!.image!.data).toEqual(before.image!.data);
    expect(off.shown!.data).not.toEqual(app.shown!.data);
  }, 20000);
});
