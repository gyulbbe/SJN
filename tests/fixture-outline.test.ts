import { afterEach, describe, expect, it } from 'vitest';
import {
  FIXTURE_REGION,
  reviewResultColors,
  rgbToLab,
  type Pixels,
  type RegionMask,
} from '../src/lib/ai-export/color';
import { restoreFixtureLightness } from '../src/lib/ai-export/fixture-light';
import { fluxInputLayout } from '../src/lib/ai-export/contract';
import {
  EMPTY_CUT_BASIN,
  FACE_LIGHTNESS_BAND,
  refineCurrentResult,
} from '../src/lib/ai-export/current-refine';
import {
  ATTACHED,
  cropPixels,
  CUT_PARTIAL,
  CUT_RESCUE,
  cutoutMask,
  liftSpecks,
  SPECK_DARK,
  TANK_LOST,
  MIN_IOU,
  OUTLINE_PAD,
  outlineCrops,
  type Cut,
  type FixtureOutline,
} from '../src/lib/ai-export/fixture-outline';
import { DETACHED_CARRY } from '../src/lib/ai-export/fixture-shape';
import type { FluxFixture } from '../src/lib/ai-export/scene-contract';

// The refines run without a pause for about a minute in all; vitest's worker must answer its host within 60 s
// ("Timeout calling onTaskUpdate", backlog 39). Give it a turn after every test (step 178).
afterEach(() => new Promise<void>((resolve) => setImmediate(resolve)));

/**
 * The model's fixture outline (docs/fixture-haze-20261116.md, F1), in result pixels: a 120 × 80 result,
 * a back wall above row 60 and a floor below; the render has a toilet at x 40–60, y 20–60. The model
 * drew it 2 px to the right and wider (x 42–64): x 40–42 is the model's wall, x 60–64 its toilet.
 */
const W = 120,
  H = 80;
const regions = [
  { key: 'face:back', kind: 'wall' as const },
  { key: 'face:floor', kind: 'floor' as const },
];
const inRender = (x: number, y: number) => x >= 40 && x < 60 && y >= 20 && y < 60;
const inModel = (x: number, y: number) => x >= 42 && x < 64 && y >= 20 && y < 60;
const face = (y: number) => (y < 60 ? 1 : 2);
function maskOf(fixture: (x: number, y: number) => boolean): RegionMask {
  const data = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) data[y * W + x] = fixture(x, y) ? FIXTURE_REGION : face(y);
  return { width: W, height: H, regions, data };
}
const renderMask = maskOf(inRender);
const behindMask = maskOf(() => false);
function model(fixture = inModel, tap?: (x: number, y: number) => boolean): Pixels {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++) {
      const v = tap?.(x, y) ? 90 : fixture(x, y) ? 250 : y < 60 ? 200 : 170;
      data.set([v, v, v, 255], (y * W + x) * 4);
    }
  return { width: W, height: H, data };
}
const fact = (kind: FluxFixture['kind'], box: [number, number, number, number]): FluxFixture => ({
  kind,
  forms: [],
  face: 'back',
  color: '#f2f1ec',
  finish: 'glossy',
  sizeMm: [400, 700, 600],
  box,
});
const toilet = fact('toilet', [40 / W, 20 / H, 60 / W, 60 / H]);
/** A cut-out over the crop around `fixture` holding `held` (result pixels). */
function cutOf(fixture: number, facts: readonly FluxFixture[], held: (x: number, y: number) => boolean): Cut {
  const crop = outlineCrops(facts, { width: W, height: H }).find((c) => c.fixture === fixture)!;
  const alpha = new Uint8Array(crop.width * crop.height);
  for (let y = 0; y < crop.height; y++)
    for (let x = 0; x < crop.width; x++)
      if (held(crop.left + x, crop.top + y)) alpha[y * crop.width + x] = 255;
  return { ...crop, alpha };
}
const label = (mask: RegionMask, x: number, y: number) => mask.data[y * W + x];

describe('the model fixture outline', () => {
  it('crops each fixture box grown by OUTLINE_PAD and skips tiny ones', () => {
    const crops = outlineCrops([toilet, fact('faucet', [0.5, 0.5, 0.5 + 2 / W, 0.5 + 2 / H])], {
      width: W,
      height: H,
    });
    expect(crops).toEqual([
      {
        fixture: 0,
        left: Math.floor(40 - 20 * OUTLINE_PAD),
        top: Math.floor(20 - 40 * OUTLINE_PAD),
        width: Math.ceil(60 + 20 * OUTLINE_PAD) - Math.floor(40 - 20 * OUTLINE_PAD),
        height: Math.ceil(60 + 40 * OUTLINE_PAD) - Math.floor(20 - 40 * OUTLINE_PAD),
      },
    ]);
    const crop = cropPixels(model(), crops[0]);
    expect(crop.width * crop.height * 4).toBe(crop.data.length);
    // The crop's first pixel is the model's pixel at its corner.
    expect([...crop.data.subarray(0, 4)]).toEqual([
      ...model().data.subarray(
        (crops[0].top * W + crops[0].left) * 4,
        (crops[0].top * W + crops[0].left) * 4 + 4,
      ),
    ]);
  });

  it('makes the spilled-over model fixture a fixture and the wall it drew there the face behind', () => {
    const outline = cutoutMask({
      model: model(),
      renderMask,
      behindMask,
      fixtures: [toilet],
      cuts: [cutOf(0, [toilet], inModel)],
    });
    expect(outline.verdicts).toEqual([{ fixture: 0, iou: expect.any(Number), used: true }]);
    expect(outline.verdicts[0].iou).toBeGreaterThanOrEqual(MIN_IOU);
    // Spilled over: fixture in both masks.
    expect(label(outline.mask, 62, 40)).toBe(FIXTURE_REGION);
    expect(label(outline.colourMask, 62, 40)).toBe(FIXTURE_REGION);
    // The model drew wall where the render has its toilet: the wall behind (the joints and colour steps).
    expect(label(outline.mask, 40, 40)).toBe(1);
    expect(label(outline.colourMask, 40, 40)).toBe(1);
    // Both drew the toilet: unchanged.
    expect(label(outline.mask, 50, 40)).toBe(FIXTURE_REGION);
    expect(outline.added).toBe(4 * 40);
    expect(outline.removed).toBeGreaterThan(0);
  });

  it('keeps the render outline for a ceramic whose cut-out missed most of it', () => {
    const outline = cutoutMask({
      model: model(),
      renderMask,
      behindMask,
      fixtures: [toilet],
      cuts: [cutOf(0, [toilet], (x, y) => x >= 42 && x < 46 && y >= 20 && y < 60)],
    });
    expect(outline.verdicts[0].used).toBe(false);
    expect(outline.mask.data).toEqual(renderMask.data);
    expect(outline.colourMask.data).toEqual(renderMask.data);
  });

  it('keeps a tap the model drew in the render outline of a thin fitting, and gives its wall to the face', () => {
    const tapRender = (x: number, y: number) => x >= 80 && x < 90 && y >= 20 && y < 30;
    const mask = maskOf((x, y) => inRender(x, y) || tapRender(x, y));
    const faucet = fact('faucet', [80 / W, 20 / H, 90 / W, 30 / H]);
    // The model's tap is the left half of the render's.
    const tap = (x: number, y: number) => x >= 80 && x < 85 && y >= 20 && y < 30;
    const outline = cutoutMask({
      model: model(inModel, tap),
      renderMask: mask,
      behindMask,
      fixtures: [toilet, faucet],
      cuts: [cutOf(0, [toilet, faucet], inModel)],
    });
    expect(label(outline.mask, 81, 25)).toBe(FIXTURE_REGION);
    expect(label(outline.mask, 88, 25)).toBe(1);
  });
});

describe('the finishing steps of today\x27s method', () => {
  /** The same in capture space: a 240 × 160 capture and the model's answer at twice the input. */
  const CW = 240,
    CH = 160;
  const layout = fluxInputLayout(CW, CH);
  const inBasin = (x: number, y: number) => x >= 100 && x < 130 && y >= 60 && y < 100;
  const captureMask: RegionMask = (() => {
    const data = new Uint8Array(CW * CH);
    for (let y = 0; y < CH; y++)
      for (let x = 0; x < CW; x++) data[y * CW + x] = inBasin(x, y) ? FIXTURE_REGION : y < 110 ? 1 : 2;
    return { width: CW, height: CH, regions, data };
  })();
  const behind: RegionMask = {
    ...captureMask,
    data: captureMask.data.map((v, i) => (v === FIXTURE_REGION ? (Math.floor(i / CW) < 110 ? 1 : 2) : v)),
  };
  const paint = (w: number, h: number, value: (x: number, y: number) => number): Pixels => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = value(x, y);
        data.set([v, v, v, 255], (y * w + x) * 4);
      }
    return { width: w, height: h, data };
  };
  const capture = paint(CW, CH, (x, y) => (inBasin(x, y) ? 245 : y < 110 ? 230 : 190));
  const behindImage = paint(CW, CH, (_x, y) => (y < 110 ? 230 : 190));
  // The model drew the basin 6 px narrower on the left, its walls a little darker.
  const raw = paint(layout.width * 2, layout.height * 2, (u, v) => {
    const x = ((u + 0.5) / 2 - layout.x) / layout.scale,
      y = ((v + 0.5) / 2 - layout.y) / layout.scale;
    return x >= 106 && x < 130 && y >= 60 && y < 100 ? 245 : y < 110 ? 214 : 176;
  });
  const basin = fact('basin', [
    (100 * layout.scale + layout.x) / layout.width,
    (60 * layout.scale + layout.y) / layout.height,
    (130 * layout.scale + layout.x) / layout.width,
    (100 * layout.scale + layout.y) / layout.height,
  ]);
  const base = { raw, capture, mask: captureMask, layout, fixtures: [basin] };

  // 15 s: two full refines of a 496 × 336 picture take about 3 s alone but passed 5 s under a full
  // parallel run (item 16, 2026-12-03).
  it('is the render-outline result without cut-outs (a failed cut-out changes nothing)', () => {
    const plain = refineCurrentResult(base);
    const failed = refineCurrentResult({ ...base, behind: { image: behindImage, mask: behind } });
    expect(plain.outline).toBeUndefined();
    expect(failed.outline).toBeUndefined();
    expect(plain.shown).toBeDefined();
    expect(failed.shown!.data).toEqual(plain.shown!.data);
    // The steps as the dialog ran them before (no widened joints here: colours, then ceramics).
    // Today's method gives the faces no lightness band (FACE_LIGHTNESS_BAND, 2026-11-25).
    const review = reviewResultColors({
      capture,
      mask: captureMask,
      layout,
      result: raw,
      lightnessBand: FACE_LIGHTNESS_BAND,
    });
    const before =
      restoreFixtureLightness({
        capture,
        mask: captureMask,
        layout,
        fixtures: [basin],
        result: review.corrected ?? raw,
        frame: review.framing,
      }).image ?? review.corrected;
    expect(plain.shown!.data).toEqual(before!.data);
    // About 3 s alone, 6.2 s in a full run (2026-12-04); 20 s is about three times that.
  }, 20000);

  it('corrects the wall the model drew where the render has its basin', () => {
    const size = { width: raw.width, height: raw.height };
    const crop = outlineCrops([basin], size)[0];
    const alpha = new Uint8Array(crop.width * crop.height);
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++)
        if (raw.data[((crop.top + y) * raw.width + crop.left + x) * 4] === 245)
          alpha[y * crop.width + x] = 255;
    const plain = refineCurrentResult(base);
    const f1 = refineCurrentResult({
      ...base,
      behind: { image: behindImage, mask: behind },
      cuts: [{ ...crop, alpha }],
    });
    expect(f1.outline?.verdicts[0].used).toBe(true);
    expect(f1.outline!.removed).toBeGreaterThan(0);
    // At capture x 102 (the model's wall inside the render's basin) the wall's colour change reaches it.
    const at = (image: Pixels, x: number, y: number) =>
      image.data[
        (Math.round((y * layout.scale + layout.y) * 2) * image.width +
          Math.round((x * layout.scale + layout.x) * 2)) *
          4
      ];
    const wall = at(f1.shown!, 60, 80);
    expect(Math.abs(at(f1.shown!, 102, 80) - wall)).toBeLessThan(
      Math.abs(at(plain.shown!, 102, 80) - at(plain.shown!, 60, 80)),
    );
  });

  it('runs D1n by default (SPECK_DARK, step 145) and changes nothing when no lone point has a dark ring; false as before', () => {
    const size = { width: raw.width, height: raw.height };
    const crop = outlineCrops([basin], size)[0];
    const alpha = new Uint8Array(crop.width * crop.height);
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++)
        if (raw.data[((crop.top + y) * raw.width + crop.left + x) * 4] === 245)
          alpha[y * crop.width + x] = 255;
    const input = { ...base, behind: { image: behindImage, mask: behind }, cuts: [{ ...crop, alpha }] };
    const app = refineCurrentResult(input);
    const set = refineCurrentResult({ ...input, tuning: { specks: { dark: SPECK_DARK } } });
    const before = refineCurrentResult({ ...input, tuning: { specks: false } });
    expect(app.outline?.specks).toBeUndefined();
    expect(before.outline?.specks).toBeUndefined();
    expect(app.shown!.data).toEqual(set.shown!.data);
    expect(app.shown!.data).toEqual(before.shown!.data);
  }, 20000);

  describe('changes nothing in a scene with no shower, by default (paste, step 167) or with any hose switch (step 147)', () => {
    // One test per switch (step 167): the 20 refines in one test held the worker 59 s beside hose-finish's
    // tests, long enough for vitest's "Timeout calling onTaskUpdate", which ended the full run early.
    const input = { ...base, behind: { image: behindImage, mask: behind } };
    let app: ReturnType<typeof refineCurrentResult> | undefined;
    const appResult = () => (app ??= refineCurrentResult(input));
    it('by default', () => {
      expect(appResult().hoses?.walls).toEqual([]);
      expect(refineCurrentResult({ ...input, tuning: { hose: 'off' } }).hoses).toBeUndefined();
    }, 20000);
    it.each([
      'off',
      'band',
      'mix',
      'mix-light',
      'dark-d3',
      'dark-d3s',
      'grey-45',
      'rest',
      'rest-f1',
      'rest-f2',
      'rest-f3',
      'rest-f4',
      'rest-light',
      'photo-dark',
      'photo-dark-p3',
      'photo-tap',
      'photo-tap-l1',
      'photo-tap-d3',
      'paste',
      'paste-k3',
      'paste2',
      'paste3',
      'paste5',
    ] as const)(
      'with hose %s',
      (hose) => {
        const set = refineCurrentResult({ ...input, tuning: { hose } });
        expect(set.shown!.data).toEqual(appResult().shown!.data);
      },
      20000,
    );
  });

  // Its own test: more refines in the next one hold the worker past vitest's RPC wait (step 178).
  it.each(['paste3', 'paste2'] as const)(
    'with hose %s is the default on a standard shower apart from the basin',
    (hose) => {
      // A shower on the light wall (230) left of the basin.
      const shower = {
        ...basin,
        kind: 'shower' as const,
        forms: ['handheld-rail' as const],
        finish: 'metal' as const,
        box: [0.06, 0.08, 0.14, 0.4] as [number, number, number, number],
      };
      const input = { ...base, fixtures: [basin, shower], behind: { image: behindImage, mask: behind } };
      const app = refineCurrentResult(input);
      const set = refineCurrentResult({ ...input, tuning: { hose } });
      expect(set.shown!.data).toEqual(app.shown!.data);
      expect(set.hoses).toEqual(app.hoses);
    },
    20000,
  );

  it("measures a shower's wall by default (body4, step 182), and with hose 'off' is the app before step 151", () => {
    // A shower on the light wall (230) left of the basin.
    const shower = {
      ...basin,
      kind: 'shower' as const,
      forms: ['handheld-rail' as const],
      finish: 'metal' as const,
      box: [0.06, 0.08, 0.14, 0.4] as [number, number, number, number],
    };
    const input = { ...base, fixtures: [basin, shower], behind: { image: behindImage, mask: behind } };
    const app = refineCurrentResult(input);
    const off = refineCurrentResult({ ...input, tuning: { hose: 'off' } });
    // The default is 'body4' (step 182), which with no thick part of the shower lost is 'paste5' (a2e4f42, step 178), which with no other fixture in the shower's box is 'paste3' (d5b63f7,
    // step 172), on a standard shower 'paste2' (d51350d, step 169), which there is 'paste' (263a9dc, step 167), which there is
    // 'photo-tap' (2767865, step 163), which there is
    // 'photo-dark' (416f89f, step 161), which on a
    // light-wall standard shower is 'rest-light' (c466bf5, step 157).
    // On a light wall 'dark-d3s' (064965c) is 'mix-light' (07efd15).
    const restLight = refineCurrentResult({ ...input, tuning: { hose: 'rest-light' } });
    expect(app.shown!.data).toEqual(restLight.shown!.data);
    expect(app.hoses).toEqual(restLight.hoses);
    const photoDark = refineCurrentResult({ ...input, tuning: { hose: 'photo-dark' } });
    expect(photoDark.shown!.data).toEqual(app.shown!.data);
    expect(photoDark.hoses).toEqual(app.hoses);
    const paste = refineCurrentResult({ ...input, tuning: { hose: 'paste' } });
    expect(paste.shown!.data).toEqual(app.shown!.data);
    expect(paste.hoses).toEqual(app.hoses);
    const photoTap = refineCurrentResult({ ...input, tuning: { hose: 'photo-tap' } });
    expect(photoTap.shown!.data).toEqual(app.shown!.data);
    expect(photoTap.hoses).toEqual(app.hoses);
    const mixLight = refineCurrentResult({ ...input, tuning: { hose: 'mix-light' } });
    const darkD3s = refineCurrentResult({ ...input, tuning: { hose: 'dark-d3s' } });
    expect(darkD3s.shown!.data).toEqual(mixLight.shown!.data);
    expect(darkD3s.hoses).toEqual(mixLight.hoses);
    expect(app.hoses?.walls).toHaveLength(1);
    expect(app.hoses!.walls[0].wallL).toBeGreaterThanOrEqual(55);
    expect(app.hoses!.walls[0].done).toBe(true);
    expect(off.hoses).toBeUndefined();
    // Off is everything the refine did before the hose step: the default differs only inside the
    // shower's box grown 8 px.
    const { width: w, height: h } = off.shown!;
    const { dx, dy } = off.review.framing;
    const [x0, y0, x1, y1] = shower.box;
    for (let i = 0; i < w * h; i++) {
      if ([0, 1, 2].every((c) => app.shown!.data[i * 4 + c] === off.shown!.data[i * 4 + c])) continue;
      const x = i % w,
        y = (i / w) | 0;
      expect(x).toBeGreaterThanOrEqual(Math.floor(x0 * w + dx) - 8);
      expect(x).toBeLessThanOrEqual(Math.ceil(x1 * w + dx) + 8);
      expect(y).toBeGreaterThanOrEqual(Math.floor(y0 * h + dy) - 8);
      expect(y).toBeLessThanOrEqual(Math.ceil(y1 * h + dy) + 8);
    }
  }, 30000);

  // step 178 (docs/hose-3d-20261208.md 35절): 'paste5', which on a photo shower the default 'body4' is.
  it("leaves a basin in a photo shower's box as before the hose step by default; hose 'paste3' paints it", () => {
    // The photo shower's hose (x 86–87, y 20–64) comes down beside the basin; the model drew the basin darker,
    // which the ceramic step lifts and ① of 'paste3' brings back.
    const inHose = (x: number, y: number) => x >= 86 && x < 88 && y >= 20 && y < 64;
    const box = (l: number, t: number, r: number, b: number): [number, number, number, number] => [
      (l * layout.scale + layout.x) / layout.width,
      (t * layout.scale + layout.y) / layout.height,
      (r * layout.scale + layout.x) / layout.width,
      (b * layout.scale + layout.y) / layout.height,
    ];
    const shower: FluxFixture = {
      ...basin,
      kind: 'shower',
      forms: ['handheld-rail'],
      finish: 'metal',
      facing: 'front',
      box: box(80, 18, 112, 84),
    };
    const toCapture = (u: number, v: number) => [
      ((u + 0.5) / 2 - layout.x) / layout.scale,
      ((v + 0.5) / 2 - layout.y) / layout.scale,
    ];
    const input = {
      ...base,
      capture: paint(CW, CH, (x, y) => (inHose(x, y) ? 110 : inBasin(x, y) ? 245 : y < 110 ? 230 : 190)),
      mask: {
        ...captureMask,
        data: captureMask.data.map((v, i) => (inHose(i % CW, Math.floor(i / CW)) ? FIXTURE_REGION : v)),
      },
      raw: paint(layout.width * 2, layout.height * 2, (u, v) => {
        const [x, y] = toCapture(u, v);
        return inHose(x, y) ? 110 : inBasin(x, y) ? 205 : y < 110 ? 230 : 190;
      }),
      fixtures: [basin, shower],
      behind: { image: behindImage, mask: behind },
    };
    const off = refineCurrentResult({ ...input, tuning: { hose: 'off' } }).shown!;
    const app = refineCurrentResult(input);
    const paste3 = refineCurrentResult({ ...input, tuning: { hose: 'paste3' } }).shown!;
    const paste5 = refineCurrentResult({ ...input, tuning: { hose: 'paste5' } });
    expect(app.shown!.data).toEqual(paste5.shown!.data);
    expect(app.hoses).toEqual(paste5.hoses);
    let painted = 0,
      kept = 0;
    for (let i = 0; i < off.width * off.height; i++) {
      const [x, y] = toCapture(i % off.width, Math.floor(i / off.width));
      if (!(x >= 101 && x < 129 && y >= 61 && y < 99)) continue;
      if (paste3.data[i * 4] !== off.data[i * 4]) painted++;
      if (app.shown!.data[i * 4] !== off.data[i * 4]) kept++;
    }
    expect(painted).toBeGreaterThan(0);
    expect(kept).toBe(0);
  }, 30000);

  // step 182 (docs/shower-body-20261223.md): the default 'body4'.
  it("pastes a standard shower's lost head from the render by default; hose 'paste5' leaves it wall", () => {
    const head = (x: number, y: number) => x >= 20 && x < 40 && y >= 20 && y < 40;
    const box = (l: number, t: number, r: number, b: number): [number, number, number, number] => [
      (l * layout.scale + layout.x) / layout.width,
      (t * layout.scale + layout.y) / layout.height,
      (r * layout.scale + layout.x) / layout.width,
      (b * layout.scale + layout.y) / layout.height,
    ];
    const shower: FluxFixture = {
      ...basin,
      kind: 'shower',
      forms: ['handheld-rail'],
      finish: 'metal',
      box: box(20, 20, 40, 40),
    };
    // The model drew no shower there (`raw` as it is).
    const input = {
      ...base,
      capture: paint(CW, CH, (x, y) => (head(x, y) ? 110 : inBasin(x, y) ? 245 : y < 110 ? 230 : 190)),
      mask: {
        ...captureMask,
        data: captureMask.data.map((v, i) => (head(i % CW, Math.floor(i / CW)) ? FIXTURE_REGION : v)),
      },
      fixtures: [basin, shower],
      behind: { image: behindImage, mask: behind },
    };
    const mean = (hose?: 'paste5' | 'body4') => {
      const { data, width, height } = refineCurrentResult({
        ...input,
        ...(hose ? { tuning: { hose } } : {}),
      }).shown!;
      let sum = 0,
        n = 0;
      for (let i = 0; i < width * height; i++) {
        const x = (((i % width) + 0.5) / 2 - layout.x) / layout.scale,
          y = ((Math.floor(i / width) + 0.5) / 2 - layout.y) / layout.scale;
        if (x < 24 || x >= 36 || y < 24 || y >= 36) continue;
        sum += data[i * 4];
        n++;
      }
      return sum / n;
    };
    const app = mean();
    expect(app).toBeLessThan(130);
    expect(app).toBe(mean('body4'));
    expect(mean('paste5')).toBeGreaterThan(210);
  }, 30000);

  it('keeps the outline and the result of before with specks false (step 145)', () => {
    // Without cut-outs there is no outline: D1n has nothing to look at, on or off.
    const app = refineCurrentResult(base);
    const before = refineCurrentResult({ ...base, tuning: { specks: false } });
    expect(app.outline).toEqual(before.outline);
    expect(app.shown!.data).toEqual(before.shown!.data);
  }, 20000);

  it('adds a failing cut-out near the render basin by default (CUT_PARTIAL, step 110); off as before', () => {
    const size = { width: raw.width, height: raw.height };
    const crop = outlineCrops([basin], size)[0];
    // Only the basin's lower third: the cut-out fails, its pixels lie on the render's basin.
    const alpha = new Uint8Array(crop.width * crop.height);
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++) {
        const i = ((crop.top + y) * raw.width + crop.left + x) * 4;
        const v = (crop.top + y) / 2 - layout.y;
        if (raw.data[i] === 245 && v >= 87 * layout.scale) alpha[y * crop.width + x] = 255;
      }
    const input = { ...base, behind: { image: behindImage, mask: behind }, cuts: [{ ...crop, alpha }] };
    // A third of a basin also reads as another shape (BASIN_RESHAPE puts it back as the render's), and a
    // partial outline that adds little goes back too (EMPTY_CUT_BASIN, step 134): both off here, so the
    // cut-out stays in the steps.
    const tuning = { shapeBelow: false, emptyCutPaste: false } as const;
    const app = refineCurrentResult({ ...input, tuning });
    expect(app.outline?.verdicts[0]).toMatchObject({ used: false, partial: { used: true } });
    const before = refineCurrentResult({ ...input, tuning: { ...tuning, partial: false } });
    expect(before.outline?.verdicts[0].used).toBe(false);
    expect(before.outline?.verdicts[0].partial).toBeUndefined();
  }, 20000);

  it('puts a basin whose cut-out added nothing back as the render by default (F9, 9-a, step 134); off as before', () => {
    // An empty cut-out: not used, and CUT_PARTIAL adds nothing to the render's outline, so the steps keep
    // the model's own pixels there (its wall at capture x 100–106). BASIN_RESHAPE is off here so that C2
    // does not put the basin back first.
    const size = { width: raw.width, height: raw.height };
    const crop = outlineCrops([basin], size)[0];
    const input = {
      ...base,
      behind: { image: behindImage, mask: behind },
      cuts: [{ ...crop, alpha: new Uint8Array(crop.width * crop.height) }],
    };
    const app = refineCurrentResult({ ...input, tuning: { shapeBelow: false } });
    const off = refineCurrentResult({ ...input, tuning: { shapeBelow: false, emptyCutPaste: false } });
    expect(off.outline?.verdicts[0].used).toBe(false);
    expect(off.outline?.verdicts[0].partial?.ratio ?? 0).toBeLessThanOrEqual(EMPTY_CUT_BASIN.ratio);
    expect(off.metal).toBeUndefined();
    expect(app.metal).toEqual([0]);
    expect(app.reshaped).toEqual([0]);
    const at = (image: Pixels, x: number, y: number) =>
      image.data[
        (Math.round((y * layout.scale + layout.y) * 2) * image.width +
          Math.round((x * layout.scale + layout.x) * 2)) *
          4
      ];
    // Before: the model's wall inside the render's basin; now the render's basin.
    expect(at(app.shown!, 102, 80) - at(off.shown!, 102, 80)).toBeGreaterThan(10);
    // PASTE_SPECK off changes only the outline's bottom boundary rows.
    const plain = refineCurrentResult({ ...input, tuning: { shapeBelow: false, pasteSpeck: false } });
    const ol = app.outline!.mask.data,
      w = app.outline!.mask.width;
    for (let i = 0; i < ol.length; i++)
      if (app.shown!.data[i * 4] !== plain.shown!.data[i * 4])
        expect((ol[i] === 255 && ol[i + w] !== 255) || (ol[i] !== 255 && ol[i - w] === 255)).toBe(true);
  }, 30000);

  it("pastes a basin the model's shift moved down to its last row by default ('b1', step 180); false as before", () => {
    // The same picture and empty cut-out as above, the model's whole picture 8 px lower.
    const DY = 8;
    const { width: w, height: h } = raw;
    const data = new Uint8ClampedArray(raw.data);
    for (let y = DY; y < h; y++)
      data.set(raw.data.subarray((y - DY) * w * 4, (y - DY + 1) * w * 4), y * w * 4);
    const lower = { width: w, height: h, data };
    const run = (tuning?: { pasteBoxes: false | 'b1' }) => {
      const crop = outlineCrops([basin], lower)[0];
      return refineCurrentResult({
        ...base,
        raw: lower,
        behind: { image: behindImage, mask: behind },
        cuts: [{ ...crop, alpha: new Uint8Array(crop.width * crop.height) }],
        tuning: { shapeBelow: false, ...tuning },
      });
    };
    const app = run(),
      before = run({ pasteBoxes: false });
    // The shift found on this small plain scene is 4 px off sideways (a step of the search).
    expect(app.review.framing).toMatchObject({ aligned: true, dy: DY });
    expect(Math.abs(app.review.framing.dx)).toBeLessThanOrEqual(4);
    expect(app.metal).toEqual([0]);
    expect(app.shown!.data).toEqual(run({ pasteBoxes: 'b1' }).shown!.data);
    // What differs clearly lies at or past the unmoved box's edge (the light around may move the rest a little).
    const [left, , right, bottom] = basin.box!.map((v, k) => v * (k % 2 ? h : w));
    let below = 0;
    for (let i = 0; i < w * h; i++)
      if (Math.abs(app.shown!.data[i * 4] - before.shown!.data[i * 4]) > 6) {
        const x = i % w,
          y = Math.floor(i / w);
        expect(x <= left + 1 || x >= right - 2 || y >= bottom - 2).toBe(true);
        if (y >= bottom) below++;
      }
    expect(below).toBeGreaterThan(0);
    // Without a shift the switch does nothing: tests/fixture-shape.test.ts.
  }, 60000);

  it('keeps a dark piece beside a toilet as wall by default (ATTACHED, step 117); off as before', () => {
    // The same picture with a toilet, and a valve the model drew on the wall right of it (capture x
    // 130–136, y 70–80) that the toilet's cut-out took along.
    const toiletFact = { ...basin, kind: 'toilet' as const };
    const inValve = (x: number, y: number) => x >= 130 && x < 136 && y >= 70 && y < 80;
    const withValve = paint(layout.width * 2, layout.height * 2, (u, v) => {
      const x = ((u + 0.5) / 2 - layout.x) / layout.scale,
        y = ((v + 0.5) / 2 - layout.y) / layout.scale;
      return inValve(x, y) ? 90 : inBasin(x, y) ? 245 : y < 110 ? 214 : 176;
    });
    const size = { width: withValve.width, height: withValve.height };
    const crop = outlineCrops([toiletFact], size)[0];
    const alpha = new Uint8Array(crop.width * crop.height);
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++)
        if (withValve.data[((crop.top + y) * withValve.width + crop.left + x) * 4] !== 214)
          alpha[y * crop.width + x] = 255;
    const input = {
      ...base,
      raw: withValve,
      fixtures: [toiletFact],
      behind: { image: behindImage, mask: behind },
      cuts: [{ ...crop, alpha }],
    };
    const at = (mask: RegionMask, x: number, y: number) =>
      mask.data[
        Math.round((y * layout.scale + layout.y) * 2) * mask.width +
          Math.round((x * layout.scale + layout.x) * 2)
      ];
    const app = refineCurrentResult(input);
    expect(app.outline?.verdicts[0].used).toBe(true);
    expect(at(app.outline!.mask, 133, 75)).toBe(1);
    // The toilet itself stays the fixture.
    expect(at(app.outline!.mask, 115, 80)).toBe(FIXTURE_REGION);
    const before = refineCurrentResult({ ...input, tuning: { attached: false } });
    expect(at(before.outline!.mask, 133, 75)).toBe(FIXTURE_REGION);
  }, 20000);

  it('keeps the top rim of a used basin off a black wall by default (K1, step 129); off as before', () => {
    // Open issue 9-b (docs/edge-line-20261206.md): a black wall, and the cut-out holds the basin's top
    // rows only half, so the edge step mixes the black wall put back into the bright rim.
    const dark = paint(CW, CH, (x, y) => (inBasin(x, y) ? 245 : y < 110 ? 30 : 24));
    const darkRaw = paint(layout.width * 2, layout.height * 2, (u, v) => {
      const x = ((u + 0.5) / 2 - layout.x) / layout.scale,
        y = ((v + 0.5) / 2 - layout.y) / layout.scale;
      return inBasin(x, y) ? 245 : y < 110 ? 34 : 26;
    });
    const size = { width: darkRaw.width, height: darkRaw.height };
    const crop = outlineCrops([basin], size)[0];
    const rows: number[] = [];
    const alpha = new Uint8Array(crop.width * crop.height);
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++)
        if (darkRaw.data[((crop.top + y) * darkRaw.width + crop.left + x) * 4] === 245) {
          if (!rows.includes(y)) rows.push(y);
          alpha[y * crop.width + x] = rows.indexOf(y) < 2 ? 128 : 255;
        }
    const input = {
      ...base,
      raw: darkRaw,
      capture: dark,
      behind: { image: paint(CW, CH, (_x, y) => (y < 110 ? 30 : 24)), mask: behind },
      cuts: [{ ...crop, alpha }],
    };
    const app = refineCurrentResult(input);
    const off = refineCurrentResult({ ...input, tuning: { edgeLine: false } });
    expect(app.outline?.verdicts[0].used).toBe(true);
    const L = (image: Pixels, i: number) =>
      rgbToLab(image.data[i * 4], image.data[i * 4 + 1], image.data[i * 4 + 2])[0];
    const top = (crop.top + rows[0]) * darkRaw.width + crop.left + Math.floor(crop.width / 2);
    const inner = top + 6 * darkRaw.width;
    // Before: the top rim ends far darker than the basin inside; now it stays near it.
    expect(L(off.shown!, inner) - L(off.shown!, top)).toBeGreaterThan(20);
    expect(L(app.shown!, inner) - L(app.shown!, top)).toBeLessThan(20);
    // Only rim pixels change.
    for (let i = 0; i < size.width * size.height; i++)
      if (app.shown!.data[i * 4] !== off.shown!.data[i * 4]) {
        const y = Math.floor(i / size.width) - crop.top,
          x = (i % size.width) - crop.left;
        expect(alpha[y * crop.width + x]).toBeGreaterThan(0);
      }
  }, 20000);

  it("takes a thin loop the cut-out carried off by default ('carried2', step 174) only near it, the notice's count as 'detached'", () => {
    // Backlog 42: the model drew a dark hose loop 2 px wide and 21 px tall on a slant beside the basin
    // (result x 184–190, y 140–160; the render basin starts at x 200), and the basin's cut-out holds it,
    // apart from the basin. (A 1 px line above the basin is T1's: trimProtrusions takes it first.)
    const onLoop = (u: number, v: number) =>
      v >= 140 &&
      v <= 160 &&
      u - 184 - Math.floor((v - 140) / 4) >= 0 &&
      u - 184 - Math.floor((v - 140) / 4) < 2;
    const loopRaw: Pixels = { ...raw, data: Uint8ClampedArray.from(raw.data) };
    for (let v = 0; v < raw.height; v++)
      for (let u = 0; u < raw.width; u++)
        if (onLoop(u, v)) loopRaw.data.set([90, 90, 90], (v * raw.width + u) * 4);
    const size = { width: raw.width, height: raw.height };
    const crop = outlineCrops([basin], size)[0];
    const alpha = new Uint8Array(crop.width * crop.height);
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++) {
        const u = crop.left + x,
          v = crop.top + y;
        if (loopRaw.data[(v * raw.width + u) * 4] === 245 || onLoop(u, v)) alpha[y * crop.width + x] = 255;
      }
    const input = {
      ...base,
      raw: loopRaw,
      behind: { image: behindImage, mask: behind },
      cuts: [{ ...crop, alpha }],
    };
    // The loop's cut-out reads as another basin shape (BASIN_RESHAPE would put it back as the render's):
    // off here so that the cut-out stays in the steps.
    const app = refineCurrentResult({ ...input, tuning: { shapeBelow: false } });
    const detached = refineCurrentResult({ ...input, tuning: { shapeBelow: false, carried: 'detached' } });
    expect(app.outline?.verdicts[0].used).toBe(true);
    expect(app.carriedTaken).toEqual([expect.objectContaining({ fixture: 0, why: 'thin', pixels: 42 })]);
    // The notice's count is the one of ad16551 ('detached'): the loop is not in `trimmed`.
    expect(app.trimmed).toEqual(detached.trimmed);
    expect(detached.carriedZone).toBeUndefined();
    // Only the loop's zone (loop + 3 px, off the render basin + 3 px) may differ from 'detached'.
    const zone = app.carriedZone!;
    expect(zone[140 * size.width + 184]).toBe(1);
    for (let i = 0; i < size.width * size.height; i++)
      if (!zone[i])
        expect(app.shown!.data.subarray(i * 4, i * 4 + 4)).toEqual(
          detached.shown!.data.subarray(i * 4, i * 4 + 4),
        );
    // There the loop is the wall's step and no longer the basin's (lighter here: no widened joints to put back).
    const at = (image: Pixels) => image.data[(150 * size.width + 186) * 4];
    expect(at(app.shown!)).toBeGreaterThan(at(detached.shown!));
    // 'carried2' written out is the default.
    expect(
      refineCurrentResult({ ...input, tuning: { shapeBelow: false, carried: 'carried2' } }).shown!.data,
    ).toEqual(app.shown!.data);
  }, 40000);

  it("is 'detached' (DETACHED_CARRY only, ad16551) and false as before when no thin loop lies apart", () => {
    const size = { width: raw.width, height: raw.height };
    const crop = outlineCrops([basin], size)[0];
    const alpha = new Uint8Array(crop.width * crop.height);
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++)
        if (raw.data[((crop.top + y) * raw.width + crop.left + x) * 4] === 245)
          alpha[y * crop.width + x] = 255;
    const input = { ...base, behind: { image: behindImage, mask: behind }, cuts: [{ ...crop, alpha }] };
    const app = refineCurrentResult(input);
    const detached = refineCurrentResult({ ...input, tuning: { carried: 'detached' } });
    const rules = refineCurrentResult({
      ...input,
      tuning: { carried: { detached: { ...DETACHED_CARRY }, side: false } },
    });
    const off = refineCurrentResult({ ...input, tuning: { carried: false } });
    expect(app.carriedZone).toBeUndefined();
    expect(app.carriedTaken).toBeUndefined();
    expect(app.shown!.data).toEqual(detached.shown!.data);
    expect(app.trimmed).toEqual(detached.trimmed);
    expect(detached.shown!.data).toEqual(rules.shown!.data);
    expect(off.shown!.data).toEqual(detached.shown!.data);
  }, 40000);
});

describe('the rescue of a cut-out that fails MIN_IOU (CUT_RESCUE, 2026-11-26)', () => {
  // The crop around the toilet is x 34–66, y 8–72; the rescue here clips at 4 px so the crop has room.
  const rescue = { ...CUT_RESCUE, clipCuts: 4, rescueGuard: { ...CUT_RESCUE.rescueGuard } };
  const run = (held: (x: number, y: number) => boolean, options: object = rescue) =>
    cutoutMask({
      model: model(),
      renderMask,
      behindMask,
      fixtures: [toilet],
      cuts: [cutOf(0, [toilet], held)],
      ...options,
    });
  // A neighbour the cut-out took along: rows 8–20 above the toilet and 6 px on each side.
  const withNeighbour = (x: number, y: number) => (y >= 8 && y < 60 && x >= 34 && x < 66) || inRender(x, y);

  it('uses a failing cut-out once clipped near the render fixture, when it covers it and its top', () => {
    const outline = run(withNeighbour);
    const v = outline.verdicts[0];
    expect(v.iou).toBeLessThan(MIN_IOU);
    expect(v.used).toBe(true);
    expect(v.rescue).toMatchObject({ used: true, recall: 1, top: 1 });
    expect(v.rescue!.iou).toBeGreaterThanOrEqual(CUT_RESCUE.minIou);
    // Without the rescue the same cut-out is not used (today before 2026-11-26).
    expect(run(withNeighbour, {}).verdicts[0].used).toBe(false);
  });

  it('keeps the render outline when the clipped cut-out lost the top quarter (a white tank on a white wall)', () => {
    // The lower three quarters of the toilet, a 6 px strip beside it and junk rows 8–12 far above.
    const lostTank = (x: number, y: number) =>
      (y >= 30 && y < 60 && x >= 40 && x < 66) || (y >= 8 && y < 12 && x >= 34 && x < 66);
    const v = run(lostTank).verdicts[0];
    expect(v.iou).toBeLessThan(MIN_IOU);
    expect(v.rescue!.iou).toBeGreaterThanOrEqual(CUT_RESCUE.minIou);
    expect(v.rescue!.recall).toBeGreaterThanOrEqual(CUT_RESCUE.rescueGuard.recall);
    expect(v.rescue!.top).toBe(0);
    expect(v.used).toBe(false);
  });

  it('keeps the render outline when the clipped cut-out is too large for the fixture', () => {
    const v = run(withNeighbour, { ...rescue, rescueGuard: { ...rescue.rescueGuard, ratio: 1.2 } })
      .verdicts[0];
    expect(v.rescue!.ratio).toBeGreaterThan(1.2);
    expect(v.used).toBe(false);
  });

  it('leaves a cut-out that passes as it is unclipped', () => {
    // Rows 8–14 above the toilet, farther than 4 px: kept, because the plain cut-out passes.
    const above = (x: number, y: number) => inRender(x, y) || (y >= 8 && y < 14 && x >= 40 && x < 60);
    const outline = run(above);
    expect(outline.verdicts[0]).toEqual({ fixture: 0, iou: expect.any(Number), used: true });
    expect(outline.verdicts[0].iou).toBeGreaterThanOrEqual(MIN_IOU);
    expect(run(above, {}).mask.data).toEqual(outline.mask.data);
  });
});

describe('a used toilet cut-out without its tank (TANK_LOST, step 191)', () => {
  const run = (kind: FluxFixture['kind'], held: (x: number, y: number) => boolean) => {
    const facts = [{ ...toilet, kind }];
    return cutoutMask({
      // A tank as white as the wall: what a used cut-out misses of it turns into wall.
      model: model((x, y) => inModel(x, y) && y >= 30),
      renderMask,
      behindMask,
      fixtures: facts,
      cuts: [cutOf(0, facts, held)],
      ...CUT_RESCUE,
      rescueGuard: { ...CUT_RESCUE.rescueGuard },
      partial: CUT_PARTIAL,
    });
  };
  // The render's toilet is rows 20–60, its top quarter rows 20–30.
  const below = (from: number) => (x: number, y: number) => y >= from && inRender(x, y);

  it('keeps the render outline, though the cut-out passes MIN_IOU', () => {
    const { mask, verdicts } = run('toilet', below(30));
    expect(verdicts[0].iou).toBeGreaterThanOrEqual(MIN_IOU);
    expect(verdicts[0]).toMatchObject({ used: false, partial: { used: true } });
    expect(label(mask, 50, 22)).toBe(FIXTURE_REGION);
  });
  it('uses it as it is once it holds more than TANK_LOST of the top quarter', () => {
    // Three of the ten rows: the model drew the toilet lower.
    const { mask, verdicts } = run('toilet', below(27));
    expect(TANK_LOST).toBeLessThan(0.3);
    expect(verdicts[0]).toEqual({ fixture: 0, iou: expect.any(Number), used: true });
    expect(label(mask, 50, 22)).toBe(1);
  });
  it.each(['basin', 'bath'] as const)('leaves a %s as before', (kind) => {
    const { mask, verdicts } = run(kind, below(30));
    expect(verdicts[0]).toEqual({ fixture: 0, iou: expect.any(Number), used: true });
    expect(label(mask, 50, 22)).toBe(1);
  });
});

describe('the render outline plus the cut-out near it (CUT_PARTIAL, item 9-a U1, step 110)', () => {
  const run = (held: (x: number, y: number) => boolean, options: object = {}) =>
    cutoutMask({
      model: model(),
      renderMask,
      behindMask,
      fixtures: [toilet],
      cuts: [cutOf(0, [toilet], held)],
      ...CUT_RESCUE,
      rescueGuard: { ...CUT_RESCUE.rescueGuard },
      ...options,
    });

  // The body only, wider than the render (x 40–64), its tank (rows 20–35) lost on the white wall.
  const lostTank = (x: number, y: number) => y >= 35 && y < 60 && x >= 40 && x < 64;

  it('keeps the render outline and adds the cut-out near it when its cut-out fails (U1)', () => {
    const partial = CUT_PARTIAL;
    const outline = run(lostTank, { partial });
    expect(outline.verdicts[0]).toMatchObject({ used: false, partial: { used: true } });
    // The model's body past the render outline stays the model's fixture; the tank stays the render's.
    expect(label(outline.mask, 62, 40)).toBe(FIXTURE_REGION);
    expect(label(outline.mask, 50, 22)).toBe(FIXTURE_REGION);
    // Without it (before step 110) the model's body past the render outline was painted as wall.
    const off = run(lostTank);
    expect(label(off.mask, 62, 40)).toBe(1);
    expect(label(off.mask, 50, 22)).toBe(FIXTURE_REGION);
    // Too large together: as without it.
    const big = run(lostTank, { partial: { ...partial, ratio: 1.01 } });
    expect(big.verdicts[0].partial).toMatchObject({ used: false });
    expect(big.mask.data).toEqual(off.mask.data);
  });
});

describe('dark pieces a cut-out adds beside a toilet (item 6-a, ATTACHED, step 117)', () => {
  // The model's toilet (x 42–64) with something the cut-out took along, at `piece` (dark unless
  // `white`); the box as the model drew it, so its crop holds the piece.
  const wide = fact('toilet', [40 / W, 20 / H, 64 / W, 60 / H]);
  const run = (
    piece: (x: number, y: number) => boolean,
    attached: typeof ATTACHED | false = ATTACHED,
    fixture: FluxFixture = wide,
    white = false,
  ) =>
    cutoutMask({
      model: white ? model((x, y) => inModel(x, y) || piece(x, y)) : model(inModel, piece),
      renderMask,
      behindMask,
      fixtures: [fixture],
      cuts: [cutOf(0, [fixture], (x, y) => inModel(x, y) || piece(x, y))],
      ...(attached ? { attached } : {}),
    });
  // A valve on the wall beside the tank: 6 × 10 px, against the model's toilet.
  const valve = (x: number, y: number) => x >= 64 && x < 70 && y >= 30 && y < 40;

  it('is D2: beside a toilet only, on a wall, 40 px, 4 thick, 24 px near', () => {
    expect(ATTACHED).toEqual({ share: 0.7, min: 40, thick: 4, near: 24, kinds: ['toilet'] });
  });

  it('keeps a dark piece on the wall beside a toilet as wall; without it (before) it is fixture', () => {
    expect(label(run(valve, false).mask, 67, 35)).toBe(FIXTURE_REGION);
    const app = run(valve);
    expect(label(app.mask, 67, 35)).toBe(1);
    // The model's white toilet body past the render outline stays its fixture.
    expect(label(app.mask, 62, 45)).toBe(FIXTURE_REGION);
  });

  it('leaves the product: a white tank lid, a thin edge, a floor shadow, a basin tap, a bath rim', () => {
    // A white tank lid the model drew 4 px above the render outline.
    const lid = (x: number, y: number) => x >= 44 && x < 62 && y >= 16 && y < 20;
    expect(label(run(lid, ATTACHED, wide, true).mask, 52, 17)).toBe(FIXTURE_REGION);
    // A contact shadow on the floor below the toilet's side.
    const floor = (x: number, y: number) => x >= 62 && x < 70 && y >= 60 && y < 70;
    expect(label(run(floor).mask, 66, 64)).toBe(FIXTURE_REGION);
    // A 2 px dark line along the model's toilet edge (its outline).
    const edge = (x: number, y: number) => x >= 64 && x < 66 && y >= 20 && y < 60;
    expect(label(run(edge).mask, 64, 40)).toBe(FIXTURE_REGION);
    // The same dark piece beside a basin (its chrome tap) or a bath (its rim's shadow) stays.
    expect(label(run(valve, ATTACHED, fact('basin', wide.box!)).mask, 67, 35)).toBe(FIXTURE_REGION);
    expect(label(run(valve, ATTACHED, fact('bath', wide.box!)).mask, 67, 35)).toBe(FIXTURE_REGION);
  });
});

describe('lone fixture pixels with a dark ring (open issue 6-a D1n, liftSpecks, steps 144–145)', () => {
  // A 30 × 30 result: wall above row 25, floor below; one fixture pixel at (15, 15), picture wall RGB 230.
  const S = 30;
  const outlineWith = (fixtureAt: [number, number][]): FixtureOutline => {
    const data = new Uint8Array(S * S);
    for (let i = 0; i < S * S; i++) data[i] = Math.floor(i / S) < 25 ? 1 : 2;
    for (const [x, y] of fixtureAt) data[y * S + x] = FIXTURE_REGION;
    const mask = { width: S, height: S, regions, data };
    return { mask, colourMask: { ...mask, data: Uint8Array.from(data) }, verdicts: [], added: 0, removed: 0 };
  };
  const pictureWith = (centre: [number, number], ring: number, dot = 100): Pixels => {
    const data = new Uint8ClampedArray(S * S * 4);
    for (let y = 0; y < S; y++)
      for (let x = 0; x < S; x++) {
        const near = Math.max(Math.abs(x - centre[0]), Math.abs(y - centre[1]));
        const v = near === 0 ? dot : near === 1 ? ring : 230;
        data.set([v, v, v, 255], (y * S + x) * 4);
      }
    return { width: S, height: S, data };
  };
  const L = (v: number) => rgbToLab(v, v, v)[0];

  it('turns the pixel to its wall when every ring pixel is at least SPECK_DARK L* darker (the valve dot)', () => {
    expect(SPECK_DARK).toBe(15);
    expect(L(230) - L(178)).toBeGreaterThan(SPECK_DARK);
    const outline = outlineWith([[15, 15]]);
    const lifted = liftSpecks(pictureWith([15, 15], 178), outline, 15);
    expect(lifted?.specks).toBe(1);
    expect(lifted!.mask.data[15 * S + 15]).toBe(1);
    expect(lifted!.colourMask.data[15 * S + 15]).toBe(1);
    // The outline it was given is not changed.
    expect(outline.mask.data[15 * S + 15]).toBe(FIXTURE_REGION);
  });

  it('leaves a pixel whose ring is as light as the wall (a hose bit) or less than 15 darker', () => {
    expect(liftSpecks(pictureWith([15, 15], 228), outlineWith([[15, 15]]), 15)).toBeUndefined();
    expect(L(230) - L(200)).toBeLessThan(15);
    expect(liftSpecks(pictureWith([15, 15], 200), outlineWith([[15, 15]]), 15)).toBeUndefined();
  });

  it('leaves a piece of two pixels, and a pixel on the floor', () => {
    expect(
      liftSpecks(
        pictureWith([15, 15], 178),
        outlineWith([
          [15, 15],
          [16, 15],
        ]),
        15,
      ),
    ).toBeUndefined();
    const floor = outlineWith([[15, 27]]);
    expect(liftSpecks(pictureWith([15, 27], 178), floor, 15)).toBeUndefined();
  });
});
