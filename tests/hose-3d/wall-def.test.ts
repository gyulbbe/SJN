// Step 171 (docs/hose-3d-20261208.md 30.0): the wall dot of tests/hose-3d/wall-def.ts.
import { describe, expect, it } from 'vitest';
import { wallRule } from './wall-def';

const W = 11,
  H = 11;
const at = (x: number, y: number) => y * W + x;
const field = (base: number, put: [number, number, number][] = []) => {
  const L = new Float32Array(W * H).fill(base);
  for (const [x, y, v] of put) L[at(x, y)] = v;
  return L;
};
const none = new Uint8Array(W * H);

describe('the wall dot (step 171, 30.0)', () => {
  const { wallOf, dotsOf, backBlotch } = wallRule(W, H);

  it('counts a lone 1 px dark dot on the wall, and a bright one apart', () => {
    const wall = wallOf(none, none, none);
    const d = dotsOf(
      field(90, [
        [5, 5, 60],
        [2, 8, 110],
      ]),
      wall,
    ).dot;
    expect(d[at(5, 5)]).toBe(1);
    expect(d[at(2, 8)]).toBe(2);
    expect(d.reduce((a, v) => a + (v ? 1 : 0), 0)).toBe(2);
  });

  it('leaves out a dot within 1 px of a design line, on the render photo or pasted, and pieces over 6 px', () => {
    const line = new Uint8Array(W * H);
    for (let y = 0; y < H; y++) line[at(6, y)] = 1;
    const strong = new Uint8Array(W * H);
    strong[at(2, 2)] = 1;
    const P = new Uint8Array(W * H);
    P[at(8, 2)] = 1;
    const L = field(90, [
      [5, 5, 60],
      [2, 2, 60],
      [8, 2, 60],
    ]);
    const d = dotsOf(L, wallOf(P, strong, line)).dot;
    expect(d.every((v) => v === 0)).toBe(true);
    // seven dark pixels in a row are no dot
    const row = field(
      90,
      [1, 2, 3, 4, 5, 6, 7].map((x) => [x, 8, 60] as [number, number, number]),
    );
    expect(dotsOf(row, wallOf(none, none, none)).dot.every((v) => v === 0)).toBe(true);
  });

  it('takes a pixel set back within 6 of its wall as no blotch, farther as one', () => {
    const wall = wallOf(none, none, none);
    expect(backBlotch(field(90, [[5, 5, 86]]), wall, at(5, 5))).toBe(false);
    expect(backBlotch(field(90, [[5, 5, 80]]), wall, at(5, 5))).toBe(true);
  });
});
