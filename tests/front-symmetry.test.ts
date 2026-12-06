import { describe, expect, it } from 'vitest';
import { OBLIQUE_FRONT, checksFrontSymmetry, looksObliqueFront, mirrorSymmetry } from '@/lib/front-symmetry';

// Open issue 13-b (step 136): a cut-out's alpha, with the product somewhere in a transparent picture.
function cutout(width: number, height: number, inside: (x: number, y: number) => boolean) {
  const alpha = new Uint8Array(width * height);
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) if (inside(x, y)) alpha[y * width + x] = 255;
  return alpha;
}

describe('front photo symmetry (13-b)', () => {
  it('is 1 for a left-right symmetric product, wherever it stands in the picture', () => {
    const alpha = cutout(
      100,
      80,
      (x, y) => x >= 10 && x < 50 && y >= 20 && y < 60 && (y < 40 || x < 20 || x >= 40),
    );
    expect(mirrorSymmetry(alpha, 100, 80)).toBe(1);
  });

  it('counts the mask against its mirror about its own box (IoU)', () => {
    // A right triangle on its long side: the mask and its mirror share half of what they cover.
    const alpha = cutout(41, 40, (x, y) => x <= 40 - y);
    const value = mirrorSymmetry(alpha, 41, 40)!;
    expect(value).toBeGreaterThan(0.3);
    expect(value).toBeLessThan(0.4);
  });

  it('only pixels with alpha over 8 are the product', () => {
    const alpha = cutout(20, 10, (x) => x < 10);
    for (let y = 0; y < 10; y++) for (let x = 10; x < 20; x++) alpha[y * 20 + x] = 8;
    expect(mirrorSymmetry(alpha, 20, 10)).toBe(1);
    expect(mirrorSymmetry(new Uint8Array(200).fill(8), 20, 10)).toBeUndefined();
  });

  it('tells a photo below 0.8 that it looks angled, not one at 0.8 or above', () => {
    expect(OBLIQUE_FRONT).toBe(0.8);
    expect(looksObliqueFront(0.799)).toBe(true);
    expect(looksObliqueFront(0.8)).toBe(false);
    expect(looksObliqueFront(0.816)).toBe(false);
    expect(looksObliqueFront(undefined)).toBe(false);
  });

  it('an angled product shape (front plus one side face) is below the line; its front alone is not', () => {
    // Front 40 wide; an angled photo adds a side face as wide, shorter towards the back (perspective).
    const front = cutout(100, 60, (x, y) => x >= 10 && x < 50 && y >= 10 && y < 50);
    const angled = cutout(
      100,
      60,
      (x, y) =>
        x >= 10 &&
        x < 90 &&
        (x < 50 ? y >= 10 && y < 50 : y >= 10 + (x - 50) * 0.4 && y < 50 - (x - 50) * 0.2),
    );
    expect(looksObliqueFront(mirrorSymmetry(front, 100, 60))).toBe(false);
    expect(looksObliqueFront(mirrorSymmetry(angled, 100, 60))).toBe(true);
  });

  it('checks only the 정면 photo (not a side, back or unnamed photo)', () => {
    expect(checksFrontSymmetry('정면')).toBe(true);
    for (const direction of ['왼쪽', '오른쪽', '뒤', '', '위'])
      expect(checksFrontSymmetry(direction)).toBe(false);
  });
});
