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
  it('finds the hole with H1 (radius 40, drop 30) and fills it with the ceramic around it', () => {
    expect(BASIN_HOLE.radius).toBe(40);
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
