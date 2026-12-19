// Step 168 (docs/hose-3d-20261208.md 27.0): the fixed blotch definition (38) of tests/hose-3d/spot-def.ts.
import { describe, expect, it } from 'vitest';
import { spotRule } from './spot-def';

const W = 9,
  H = 9;
const at = (x: number, y: number) => y * W + x;
const field = (base: number, put: [number, number, number][] = []) => {
  const L = new Float32Array(W * H).fill(base);
  for (const [x, y, v] of put) L[at(x, y)] = v;
  return L;
};
const P = new Uint8Array(W * H).fill(1);

describe('the fixed blotch definition (step 168, 38)', () => {
  const { spotsOf, fixedDefect, newSpots } = spotRule(W, H);

  it('takes a filled render spot as a fixed render defect, not a blotch', () => {
    const render = field(60, [[4, 4, 30]]);
    const cand = field(60, [[4, 4, 58]]);
    expect(spotsOf(render, P).spot[at(4, 4)]).toBe(1);
    expect(fixedDefect(render, cand, P, at(4, 4))).toBe(true);
    // a change on a pixel the render had in tone is no fixed defect
    expect(fixedDefect(render, cand, P, at(2, 2))).toBe(false);
    // half way back is not "moved to its surroundings" (more than 6 off)
    expect(fixedDefect(render, field(60, [[4, 4, 45]]), P, at(4, 4))).toBe(false);
  });

  it('counts a spot neither the render nor the app had as a new spot', () => {
    const render = field(60, [[4, 4, 30]]);
    const app = field(60, [[4, 4, 30]]);
    const cand = field(60, [
      [4, 4, 60],
      [5, 4, 35],
    ]);
    const n = newSpots(render, app, cand, P);
    expect(n[at(5, 4)]).toBe(1);
    expect(n[at(4, 4)]).toBe(0);
    expect(n.reduce((a, v) => a + (v ? 1 : 0), 0)).toBe(1);
    // the app's own spot is not new in a candidate that keeps it
    expect(newSpots(render, app, app, P).every((v) => v === 0)).toBe(true);
  });

  it('keeps only 1–4 px pieces as spots', () => {
    const big = field(60, [
      [3, 4, 30],
      [4, 4, 30],
      [5, 4, 30],
      [3, 3, 30],
      [4, 3, 30],
    ]);
    const r = spotsOf(big, P);
    expect(r.spot.every((v) => v === 0)).toBe(true);
  });
});

describe('the fixed app defect (step 170, 38b)', () => {
  const { spotsOf, fixedDefect, fixedApp } = spotRule(W, H);

  it('takes an app spot filled toward its surroundings as no blotch, though the render had none', () => {
    const render = field(60);
    const app = field(60, [[4, 4, 30]]);
    const cand = field(60, [[4, 4, 57]]);
    const appSpot = spotsOf(app, P).spot;
    expect(appSpot[at(4, 4)]).toBe(1);
    // 38 does not see it (the render was in tone there); 38b does
    expect(fixedDefect(render, cand, P, at(4, 4))).toBe(false);
    expect(fixedApp(appSpot, cand, P, at(4, 4))).toBe(true);
    // a change where the app had no spot, or half way back, stays a blotch
    expect(fixedApp(appSpot, cand, P, at(2, 2))).toBe(false);
    expect(fixedApp(appSpot, field(60, [[4, 4, 45]]), P, at(4, 4))).toBe(false);
  });
});
