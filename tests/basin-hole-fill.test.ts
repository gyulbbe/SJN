import { describe, expect, it } from 'vitest';
import {
  BASIN_HOLE,
  fillBasinHoles,
  fillsBasinHoles,
  findBasinHoles,
} from '@/lib/direction-photo/basin-hole';
import { mirrorRgba } from '@/lib/direction-photo/client';

// Open issue 7-a (step 136): a basin side answer on white — a light ceramic box, and in its upper part a
// dark round hole the product does not have.
const W = 200,
  H = 200;
function side(hole: boolean) {
  const data = new Uint8ClampedArray(W * H * 4).fill(255);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      let v = 255;
      if (x >= 40 && x < 160 && y >= 20 && y < 180) v = 220;
      if (hole && (x - 100) ** 2 + (y - 60) ** 2 <= 36) v = 120;
      const i = (y * W + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = v;
    }
  return data;
}
const luma = (d: ArrayLike<number>, x: number, y: number) => d[(y * W + x) * 4 + 1];

describe('basin side holes (7-a)', () => {
  it('finds the hole with H1 (radius 80 since step 139, drop 30) and fills it with the ceramic around it', () => {
    expect(BASIN_HOLE.radius).toBe(80);
    expect(BASIN_HOLE.drop).toBe(30);
    const data = side(true);
    const holes = findBasinHoles(data, W, H);
    expect(holes).toHaveLength(1);
    expect(holes[0].box).toEqual([94, 54, 106, 66]);
    const filled = fillBasinHoles(data, W, H)!;
    expect(filled).toBeDefined();
    for (let y = 54; y <= 66; y++)
      for (let x = 94; x <= 106; x++) expect(Math.abs(luma(filled, x, y) - 220)).toBeLessThanOrEqual(1);
    expect(findBasinHoles(filled, W, H)).toHaveLength(0);
    // Only near the hole: the rest of the picture, alpha included, is as received.
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (Math.abs(x - 100) > 20 || Math.abs(y - 60) > 20)
          for (let c = 0; c < 4; c++) expect(filled[(y * W + x) * 4 + c]).toBe(data[(y * W + x) * 4 + c]);
  });

  it('keeps a picture without a hole as it is (nothing to fill)', () => {
    const data = side(false);
    expect(findBasinHoles(data, W, H)).toHaveLength(0);
    expect(fillBasinHoles(data, W, H)).toBeUndefined();
  });

  it('fills only a basin side drawn from a guide shape (not the back, front, G2 or other products)', () => {
    expect(fillsBasinHoles('basin', true, '왼쪽')).toBe(true);
    expect(fillsBasinHoles('basin', true, '오른쪽')).toBe(true);
    expect(fillsBasinHoles('basin', true, '뒤')).toBe(false);
    expect(fillsBasinHoles('basin', true, '정면')).toBe(false);
    expect(fillsBasinHoles('basin', false, '왼쪽')).toBe(false);
    expect(fillsBasinHoles('toilet', true, '왼쪽')).toBe(false);
    expect(fillsBasinHoles(undefined, true, '오른쪽')).toBe(false);
  });

  it('turns the filled left over for a product the same on both sides (the right has no hole either)', () => {
    const left = side(true);
    const filled = fillBasinHoles(left, W, H)!;
    const right = mirrorRgba(filled, W, H);
    expect(findBasinHoles(mirrorRgba(left, W, H), W, H)).toHaveLength(1);
    expect(findBasinHoles(right, W, H)).toHaveLength(0);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) expect(right[(y * W + (W - 1 - x)) * 4]).toBe(filled[(y * W + x) * 4]);
  });
});

// Step 139 (docs/hole-trace-20261206.md 9절): small pictures for M1 and the bright rim beside a hole.
const S = 300;
function picture(px: (x: number, y: number) => number) {
  const data = new Uint8ClampedArray(S * S * 4).fill(255);
  for (let y = 0; y < S; y++)
    for (let x = 0; x < S; x++) {
      const i = (y * S + x) * 4;
      data[i] = data[i + 1] = data[i + 2] = x >= 40 && x < 260 && y >= 20 && y < 280 ? px(x, y) : 255;
    }
  return data;
}
const changedPixels = (a: ArrayLike<number>, b: ArrayLike<number>, xs: number[], ys: number[]) => {
  let n = 0;
  for (let y = ys[0]; y <= ys[1]; y++)
    for (let x = xs[0]; x <= xs[1]; x++)
      if ([0, 1, 2].some((c) => a[(y * S + x) * 4 + c] !== b[(y * S + x) * 4 + c])) n++;
  return n;
};

describe('basin side holes, step 139 (M1 radius 80)', () => {
  it('finds a big hole shaded dark to light (B14: only its dark side counted with radius 40) and fills it', () => {
    // A big round hole, dark (140) on the left fading to 195 on the right, in ceramic 220.
    const data = picture((x, y) =>
      (x - 150) ** 2 + (y - 90) ** 2 <= 400 ? Math.round(140 + ((x - 130) / 40) * 55) : 220,
    );
    const holes = findBasinHoles(data, S, S);
    expect(holes).toHaveLength(1);
    expect(holes[0].box).toEqual([130, 70, 167, 110]);
    const filled = fillBasinHoles(data, S, S)!;
    for (let y = 70; y <= 110; y++)
      for (let x = 130; x <= 170; x++) expect(filled[(y * S + x) * 4 + 1]).toBe(220);
    expect(findBasinHoles(filled, S, S)).toHaveLength(0);
  });

  it('does not widen into a bright rim beside a hole (B12 rep: no grey groove cut into it)', () => {
    // A small dark hole in ceramic 200 and, 2 px below it, a bright rim (245) running far past the hole.
    const data = picture((x, y) => {
      if ((x - 100) ** 2 + (y - 60) ** 2 <= 36) return 110;
      if (y >= 68 && y <= 71 && x < 200) return 245;
      return 200;
    });
    expect(findBasinHoles(data, S, S)).toHaveLength(1);
    const filled = fillBasinHoles(data, S, S)!;
    expect(changedPixels(filled, data, [94, 106], [54, 66])).toBeGreaterThan(0);
    // Step 140: only the 2-px pad right under the hole touches the rim's first row (the band's colour
    // there, a small step); the rest of the rim is as received. Without the rim rule 82 px change.
    expect(changedPixels(filled, data, [40, 199], [69, 71])).toBe(0);
    expect(changedPixels(filled, data, [40, 93], [68, 68])).toBe(0);
    expect(changedPixels(filled, data, [107, 199], [68, 68])).toBe(0);
    expect(changedPixels(filled, data, [94, 106], [68, 68])).toBeLessThanOrEqual(5);
  });

  it('does not take a soft shadow on the inner wall for a hole', () => {
    const data = picture((x, y) =>
      Math.round(220 - (x > 60 && x < 240 ? 50 * Math.max(0, 1 - Math.abs(y - 80) / 40) : 0)),
    );
    expect(findBasinHoles(data, S, S)).toHaveLength(0);
    expect(fillBasinHoles(data, S, S)).toBeUndefined();
  });
});

describe("basin side holes, step 140 (the user's choice: fill the crescent too)", () => {
  it("fills a hole's bright lip (B6: a pale crescent left beside the filled hole before)", () => {
    // A dark hole (110) in ceramic 200 with a lip 10 brighter (210) on its lower right, 1–4 px wide.
    const lip = (x: number, y: number) => {
      const r2 = (x - 100) ** 2 + (y - 60) ** 2;
      return r2 > 36 && r2 <= 100 && x - 100 + (y - 60) > 2;
    };
    const data = picture((x, y) => ((x - 100) ** 2 + (y - 60) ** 2 <= 36 ? 110 : lip(x, y) ? 210 : 200));
    expect(findBasinHoles(data, S, S)).toHaveLength(1);
    const filled = fillBasinHoles(data, S, S)!;
    let lipPixels = 0;
    for (let y = 48; y <= 72; y++)
      for (let x = 88; x <= 112; x++)
        if (lip(x, y)) {
          lipPixels++;
          expect(Math.abs(filled[(y * S + x) * 4 + 1] - 200)).toBeLessThanOrEqual(2);
        }
    expect(lipPixels).toBe(87);
  });
});
