import { afterEach, describe, expect, it } from 'vitest';
import { FIXTURE_REGION, type Pixels, type RegionMask } from '../src/lib/ai-export/color';
import { fluxInputLayout } from '../src/lib/ai-export/contract';
import { finishHoses } from '../src/lib/ai-export/hose-finish';
import type { FluxFixture } from '../src/lib/ai-export/scene-contract';

/** A standard shower's lost thick parts (shower-body.ts, docs/shower-body-20261223.md 2절, step 181). */
afterEach(() => new Promise<void>((done) => setTimeout(done, 0)));

// A 240 × 160 capture: a light wall, the shower's head and mixer (grey boxes) joined by a 2 px hose, and
// (when asked) a white basin over the mixer's lower right corner.
const CW = 240,
  CH = 160,
  WALL = 220,
  METAL = 120;
const layout = fluxInputLayout(CW, CH);
const RW = layout.width * 2,
  RH = layout.height * 2;
type Test = (x: number, y: number) => boolean;
const rect =
  (l: number, t: number, r: number, b: number): Test =>
  (x, y) =>
    x >= l && x < r && y >= t && y < b;
const head = rect(100, 30, 116, 46),
  mixer = rect(96, 100, 120, 112),
  hose = rect(107, 46, 109, 100),
  basinAt = rect(112, 106, 160, 126),
  aiHead = rect(110, 60, 113, 66);
const inShower: Test = (x, y) => head(x, y) || mixer(x, y) || hose(x, y);
const paint = (w: number, h: number, value: (x: number, y: number) => number) => {
  const data = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = value(x, y);
      data.set([v, v, v, 255], (y * w + x) * 4);
    }
  return { width: w, height: h, data } satisfies Pixels;
};
const toCapture = (u: number, v: number) => [
  Math.floor(((u + 0.5) / 2 - layout.x) / layout.scale),
  Math.floor(((v + 0.5) / 2 - layout.y) / layout.scale),
];
const result = (value: (x: number, y: number) => number) =>
  paint(RW, RH, (u, v) => {
    const [x, y] = toCapture(u, v);
    return value(x, y);
  });
const boxOf = (l: number, t: number, r: number, b: number): FluxFixture['box'] => [
  (l * layout.scale + layout.x) / layout.width,
  (t * layout.scale + layout.y) / layout.height,
  (r * layout.scale + layout.x) / layout.width,
  (b * layout.scale + layout.y) / layout.height,
];
const shower: FluxFixture = {
  kind: 'shower',
  forms: ['handheld-rail'],
  face: 'back',
  color: '#c8ccd0',
  finish: 'metal',
  sizeMm: [250, 1000, 250],
  box: boxOf(96, 30, 120, 112),
};
const basin: FluxFixture = {
  ...shower,
  kind: 'basin',
  forms: ['wall-hung'],
  finish: 'glossy',
  color: '#f2f1ec',
  box: boxOf(112, 106, 160, 126),
};
const scene = (shownParts: Test, withBasin = false) => {
  const inBasin: Test = (x, y) => withBasin && basinAt(x, y);
  const mask: RegionMask = {
    width: CW,
    height: CH,
    regions: [{ key: 'face:back', kind: 'wall' }],
    data: Uint8Array.from({ length: CW * CH }, (_, i) => {
      const x = i % CW,
        y = (i / CW) | 0;
      return inShower(x, y) || inBasin(x, y) ? FIXTURE_REGION : 1;
    }),
  };
  const shown = result((x, y) => (inBasin(x, y) ? 250 : shownParts(x, y) ? METAL : WALL));
  return {
    raw: shown,
    shown,
    capture: paint(CW, CH, (x, y) => (inBasin(x, y) ? 250 : inShower(x, y) ? METAL : WALL)),
    behind: paint(CW, CH, () => WALL),
    mask,
    layout,
    fixtures: withBasin ? [shower, basin] : [shower],
    frame: { dx: 0, dy: 0 },
  };
};
/** The mean grey of a picture over a part (its pixels 1 capture px inside). */
const mean = (picture: Pixels, l: number, t: number, r: number, b: number) => {
  let sum = 0,
    n = 0;
  for (let v = 0; v < RH; v++)
    for (let u = 0; u < RW; u++) {
      const [x, y] = toCapture(u, v);
      if (!rect(l + 1, t + 1, r - 1, b - 1)(x, y)) continue;
      sum += picture.data[(v * RW + u) * 4];
      n++;
    }
  return sum / n;
};
const MODES = ['body1', 'body2', 'body3', 'body4'] as const;

describe('step 181: a standard shower’s lost thick parts', () => {
  it.each(MODES)(
    '%s puts a lost head back, and only then',
    (mode) => {
      const lost = scene((x, y) => mixer(x, y) || hose(x, y));
      const app = finishHoses({ ...lost, mode: 'paste5' }).image;
      const { image, body } = finishHoses({ ...lost, mode });
      expect(mean(app, 100, 30, 116, 46)).toBeGreaterThan(WALL - 5);
      expect(mean(image, 100, 30, 116, 46)).toBeLessThan(METAL + 5);
      expect(body!.pasted).toBeGreaterThan(100);
      const whole = scene(inShower);
      const same = finishHoses({ ...whole, mode });
      expect(same.body).toEqual({ pasted: 0, erased: 0 });
      expect(same.image.data).toEqual(finishHoses({ ...whole, mode: 'paste5' }).image.data);
    },
    60000,
  );

  it('body1 pastes the lost piece only, body2 every thick piece, body3 also turns leftovers to wall', () => {
    // The mixer shows in another grey; a piece of the model's own head lies on the wall beside the hose.
    const parts = scene((x, y) => mixer(x, y) || hose(x, y) || aiHead(x, y));
    const tinted = {
      ...parts,
      shown: result((x, y) => (mixer(x, y) ? 90 : hose(x, y) || aiHead(x, y) ? METAL : WALL)),
    };
    const [one, two, three, four] = MODES.map((mode) => finishHoses({ ...tinted, mode }));
    const at = (p: Pixels) => mean(p, 96, 100, 120, 112);
    expect(at(one.image)).toBeLessThan(95);
    expect(at(two.image)).toBeGreaterThan(METAL - 5);
    expect(at(three.image)).toBeGreaterThan(METAL - 5);
    // body4 is body3 with no design line around.
    expect(four.image.data).toEqual(three.image.data);
    const left = (p: Pixels) => mean(p, 110, 60, 113, 66);
    expect(left(two.image)).toBeLessThan(METAL + 5);
    expect(left(three.image)).toBeGreaterThan(WALL - 5);
    expect(three.body!.erased).toBeGreaterThan(20);
  }, 60000);

  it.each(MODES)(
    '%s leaves a basin in front of the mixer as it was',
    (mode) => {
      const input = scene(hose, true);
      const { image, body } = finishHoses({ ...input, mode });
      expect(body!.pasted).toBeGreaterThan(100);
      for (let v = 0; v < RH; v++)
        for (let u = 0; u < RW; u++) {
          const [x, y] = toCapture(u, v);
          const i = (v * RW + u) * 4;
          if (rect(113, 107, 159, 125)(x, y)) expect(image.data[i]).toBe(input.shown.data[i]);
        }
    },
    60000,
  );

  it.each(MODES)(
    '%s is paste5 on a photo shower and with no shower',
    (mode) => {
      const lost = scene(hose);
      for (const fixtures of [[{ ...shower, facing: 'front' as const }], []]) {
        const input = { ...lost, fixtures };
        expect(finishHoses({ ...input, mode }).image.data).toEqual(
          finishHoses({ ...input, mode: 'paste5' }).image.data,
        );
      }
    },
    60000,
  );

  it('body4 keeps sound grout of another tone than the design’s, body3 paints it', () => {
    // Two grout lines behind the shower, darker near it in the finished picture than in the design; a leftover
    // lies on the wall too.
    const isGrout: Test = (_, y) => y === 70 || y === 90;
    const over = (metal: Test, line: (x: number) => number) => (x: number, y: number) =>
      metal(x, y) ? METAL : isGrout(x, y) ? line(x) : WALL;
    const parts: Test = (x, y) => hose(x, y) || mixer(x, y) || aiHead(x, y);
    const input = {
      ...scene(parts),
      capture: paint(
        CW,
        CH,
        over(inShower, () => 190),
      ),
      behind: paint(
        CW,
        CH,
        over(
          () => false,
          () => 190,
        ),
      ),
      shown: result(over(parts, (x) => (x > 109 && x < 113 ? 130 : 190))),
    };
    const three = finishHoses({ ...input, mode: 'body3' }),
      four = finishHoses({ ...input, mode: 'body4' });
    const grout = (p: Pixels) => {
      let sum = 0,
        n = 0;
      for (let v = 0; v < RH; v++)
        for (let u = 0; u < RW; u++) {
          const [x, y] = toCapture(u, v);
          if (x !== 111 || y !== 90) continue;
          sum += p.data[(v * RW + u) * 4];
          n++;
        }
      return sum / n;
    };
    expect(grout(input.shown)).toBe(130);
    expect(grout(three.image)).toBeGreaterThan(180);
    expect(grout(four.image)).toBe(130);
    expect(mean(four.image, 110, 60, 113, 66)).toBeGreaterThan(WALL - 5);
    expect(four.body!.pasted).toBe(three.body!.pasted);
  }, 60000);
});
