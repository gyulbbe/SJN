import { afterEach, describe, expect, it } from 'vitest';
import {
  FIXTURE_REGION,
  projectCapture,
  rgbToLab,
  type Pixels,
  type RegionMask,
} from '../src/lib/ai-export/color';
import { fluxInputLayout } from '../src/lib/ai-export/contract';
import {
  finishHoses,
  HOSE_FINISH,
  isPhotoShower,
  longGaps,
  otherFixtures,
  thickPart,
  thinPart,
} from '../src/lib/ai-export/hose-finish';
import type { FluxFixture } from '../src/lib/ai-export/scene-contract';

/** Shower hoses after the refine (hose-finish.ts, docs/hose-3d-20261208.md 8절, step 147). */
const grid = (w: number, h: number, on: (x: number, y: number) => boolean) => {
  const set = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (on(x, y)) set[y * w + x] = 1;
  return set;
};
const count = (set: Uint8Array) => set.reduce((a, v) => a + v, 0);

// These tests are long and synchronous; between them, let the worker answer vitest's messages
// (without it, about 75 s in a row ends in "Timeout calling onTaskUpdate", seen at step 161).
afterEach(() => new Promise<void>((done) => setTimeout(done, 0)));

describe('the breaks of a thin fitting', () => {
  it('joins a break whose longer side is at least HOSE_FINISH.gap px (more than 4), not a shorter one', () => {
    const w = 40,
      h = 20;
    // A 4 px break (x 2–5), a 5 px one (x 10–14) and a diagonal 6 px one.
    const set = grid(
      w,
      h,
      (x, y) =>
        (y === 3 && x >= 2 && x <= 5) ||
        (y === 6 && x >= 10 && x <= 14) ||
        (x >= 20 && x === 20 + (y - 8) && y >= 8 && y <= 13),
    );
    const long = longGaps(set, w, h);
    expect(HOSE_FINISH.gap).toBe(5);
    expect(long[3 * w + 3]).toBe(0);
    expect(count(long.slice(6 * w, 7 * w))).toBe(5);
    expect(long[10 * w + 22]).toBe(1);
    expect(count(long)).toBe(11);
  });

  it('keeps the thin part of the render shower: a 2 px hose, not a mixer box nor 3 px around it', () => {
    const w = 60,
      h = 40;
    const box = (x: number, y: number) => x >= 30 && x < 42 && y >= 10 && y < 22;
    const hose = (x: number, y: number) => (x === 10 || x === 11) && y >= 2 && y < 38;
    const lead = (x: number, y: number) => y === 16 && x >= 12 && x < 30;
    const thin = thinPart(
      grid(w, h, (x, y) => box(x, y) || hose(x, y) || lead(x, y)),
      w,
      h,
    );
    expect(thin[20 * w + 10]).toBe(1);
    expect(thin[15 * w + 35]).toBe(0);
    // The lead into the box: thin far from it, thick within 3 px of it.
    expect(thin[16 * w + 20]).toBe(1);
    expect(thin[16 * w + 28]).toBe(0);
  });

  it('takes a 9 px mixer body as the thick part and a 3 px hose not (step 170, 29.0)', () => {
    const w = 40,
      h = 30;
    const body = (x: number, y: number) => x >= 20 && x < 29 && y >= 10 && y < 19;
    const hose = (x: number, y: number) => x >= 5 && x < 8 && y >= 2 && y < 28;
    const set = grid(w, h, (x, y) => body(x, y) || hose(x, y));
    const thick = thickPart(set, w, h);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        if (hose(x, y)) expect(thick[y * w + x]).toBe(0);
        // the body to its edge (its core is 1 px deeper than 3, grown 3 px)
        if (body(x, y)) expect(thick[y * w + x]).toBe(1);
        if (!set[y * w + x]) expect(thick[y * w + x]).toBe(0);
      }
  });

  it('takes a shower with a facing, or a few mm deep, as a photo product', () => {
    const shower: FluxFixture = {
      kind: 'shower',
      forms: ['handheld-rail'],
      face: 'back',
      color: '#c8ccd0',
      finish: 'metal',
      sizeMm: [250, 1000, 250],
      box: [0, 0, 1, 1],
    };
    expect(isPhotoShower(shower)).toBe(false);
    expect(isPhotoShower({ ...shower, facing: 'front' })).toBe(true);
    expect(isPhotoShower({ ...shower, sizeMm: [600, 600, 9] })).toBe(true);
  });
});

// 20 s for a whole finish (1–3 s alone, 5.4 s once under a full parallel run, step 151).
describe('finishHoses', () => {
  // A 240 × 160 capture: a white wall (230) and a 2 px grey hose (120) at x 118–119, y 30–130.
  const CW = 240,
    CH = 160;
  const layout = fluxInputLayout(CW, CH);
  const RW = layout.width * 2,
    RH = layout.height * 2;
  const inHose = (x: number, y: number) => (x === 118 || x === 119) && y >= 30 && y < 130;
  const paint = (w: number, h: number, value: (x: number, y: number) => number): Pixels => {
    const data = new Uint8ClampedArray(w * h * 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const v = value(x, y);
        data.set([v, v, v, 255], (y * w + x) * 4);
      }
    return { width: w, height: h, data };
  };
  const capture = paint(CW, CH, (x, y) => (inHose(x, y) ? 120 : 230));
  const behind = paint(CW, CH, () => 230);
  const mask: RegionMask = {
    width: CW,
    height: CH,
    regions: [{ key: 'face:back', kind: 'wall' }],
    data: grid(CW, CH, inHose).map((v) => (v ? FIXTURE_REGION : 1)),
  };
  const toCapture = (u: number, v: number) => ({
    x: Math.floor(((u + 0.5) / 2 - layout.x) / layout.scale),
    y: Math.floor(((v + 0.5) / 2 - layout.y) / layout.scale),
  });
  // The refined picture: the hose gone (wall). The model's picture: the hose drawn on the render's.
  const shown = paint(RW, RH, () => 228);
  const drawn = paint(RW, RH, (u, v) => {
    const { x, y } = toCapture(u, v);
    return inHose(x, y) ? 110 : 228;
  });
  const empty = paint(RW, RH, () => 228);
  const shower: FluxFixture = {
    kind: 'shower',
    forms: ['handheld-rail'],
    face: 'back',
    color: '#c8ccd0',
    finish: 'metal',
    sizeMm: [250, 1000, 250],
    box: [
      (116 * layout.scale + layout.x) / layout.width,
      (30 * layout.scale + layout.y) / layout.height,
      (122 * layout.scale + layout.x) / layout.width,
      (130 * layout.scale + layout.y) / layout.height,
    ],
  };
  const base = { shown, capture, behind, mask, layout, frame: { dx: 0, dy: 0 } };
  const differs = (a: Pixels, b: Pixels) => {
    let n = 0;
    for (let i = 0; i < a.data.length; i++) if (a.data[i] !== b.data[i]) n++;
    return n;
  };

  // One test per mode (step 167): 31 modes in one test held the worker over a minute in the full run, long
  // enough for vitest's "Timeout calling onTaskUpdate", which ended the run before the local-D1 files.
  it.each([
    'mix',
    'dark-d3s',
    'rest',
    'rest-f1',
    'rest-f2',
    'rest-f3',
    'rest-f4',
    'rest-light',
    'dark2-g1',
    'dark2-g2',
    'dark2-g3',
    'dark2-g4',
    'photo-dark-p1',
    'photo-dark-p2',
    'photo-dark-p3',
    'photo-dark-p4',
    'photo-dark',
    'photo-tap',
    'photo-tap-l1',
    'photo-tap-l2',
    'photo-tap-l3',
    'photo-tap-d1',
    'photo-tap-d2',
    'photo-tap-d3',
    'paste',
    'paste-c1',
    'paste-c2',
    'paste-c3',
    'paste-k1',
    'paste-k2',
    'paste-k3',
    'paste2-c2',
    'paste2-c2b',
    'paste2-e1',
    'paste2-e2',
    'paste2',
  ] as const)(
    'changes nothing without a shower, in mode %s',
    (mode) => {
      const out = finishHoses({ ...base, raw: drawn, fixtures: [], mode });
      expect(out.image.data).toEqual(shown.data);
      expect(out.revived + out.joined).toBe(0);
    },
    20000,
  );

  it('band keeps the hose the model drew where the refine turned it to wall', () => {
    const out = finishHoses({ ...base, raw: drawn, fixtures: [shower], mode: 'band' });
    expect(out.revived).toBeGreaterThan(100);
    expect(out.joined).toBe(0);
    // Middle of the hose: the model's grey.
    const mid = Math.round(80 * layout.scale + layout.y) * 2;
    const col = Math.round(118.5 * layout.scale + layout.x) * 2;
    expect(out.image.data[(mid * RW + col) * 4]).toBe(110);
  });

  it('mix joins a long break with the render where the model drew no hose; a photo shower only gets band', () => {
    const band = finishHoses({ ...base, raw: empty, fixtures: [shower], mode: 'band' });
    expect(differs(band.image, shown)).toBe(0);
    const mix = finishHoses({ ...base, raw: empty, fixtures: [shower], mode: 'mix' });
    expect(mix.joined).toBeGreaterThan(100);
    expect(mix.gaps).toBeGreaterThanOrEqual(1);
    const photo = finishHoses({
      ...base,
      raw: empty,
      fixtures: [{ ...shower, facing: 'front' }],
      mode: 'mix',
    });
    expect(photo.image.data).toEqual(band.image.data);
  }, 20000);

  it('does not take a design line beside the hose as the hose colour (step 148)', () => {
    // A dark yellow grout line in the design right of the hose (capture x 120), in the model's picture
    // and the refined one too; the model drew no hose.
    const groutAt = (x: number) => x === 120;
    const yellow = [200, 170, 60];
    const tint = (p: Pixels, on: (x: number, y: number) => boolean) => {
      const data = new Uint8ClampedArray(p.data);
      for (let y = 0; y < p.height; y++)
        for (let x = 0; x < p.width; x++) if (on(x, y)) data.set(yellow, (y * p.width + x) * 4);
      return { ...p, data };
    };
    const inResult = (u: number, v: number) => groutAt(toCapture(u, v).x);
    const groutBehind = tint(behind, (x) => groutAt(x));
    const groutCapture = tint(capture, (x, y) => groutAt(x) && !inHose(x, y));
    const groutShown = tint(shown, inResult);
    const groutRaw = tint(empty, inResult);
    const mix = finishHoses({
      ...base,
      shown: groutShown,
      capture: groutCapture,
      behind: groutBehind,
      raw: groutRaw,
      fixtures: [shower],
      mode: 'mix',
    });
    expect(mix.joined).toBeGreaterThan(100);
    // No sample left (the grout is a design line): every joined pixel keeps the render's grey.
    expect(mix.plain).toBe(mix.joined);
    // The hose's middle (capture x 118.5, between two grey render pixels): grey, not the grout's yellow.
    const mid = Math.round(80 * layout.scale + layout.y) * 2;
    const col = Math.round(118.5 * layout.scale + layout.x) * 2;
    const [r, g, b] = mix.image.data.slice((mid * RW + col) * 4, (mid * RW + col) * 4 + 3);
    expect(r).toBe(g);
    expect(g).toBe(b);
    expect(r).toBeLessThan(200);
  }, 20000);

  it('mix-light joins on a light wall (L* 55 or more around) and leaves a dark wall alone (step 150)', () => {
    // The white wall (230, L* about 91): mix-light is mix.
    const mix = finishHoses({ ...base, raw: empty, fixtures: [shower], mode: 'mix' });
    const light = finishHoses({ ...base, raw: empty, fixtures: [shower], mode: 'mix-light' });
    expect(light.image.data).toEqual(mix.image.data);
    expect(light.walls).toHaveLength(1);
    expect(light.walls[0].done).toBe(true);
    expect(light.walls[0].wallL).toBeGreaterThan(85);
    // A dark wall (60, L* about 25), the same hose drawn by the model: nothing changes, not even ①.
    const dark = (p: Pixels) => {
      const data = new Uint8ClampedArray(p.data);
      for (let i = 0; i < data.length; i += 4)
        if (data[i] === 230 || data[i] === 228) data.fill(60, i, i + 3);
      return { ...p, data };
    };
    const darkShown = dark(shown);
    const out = finishHoses({
      ...base,
      shown: darkShown,
      capture: dark(capture),
      behind: dark(behind),
      raw: dark(drawn),
      fixtures: [shower],
      mode: 'mix-light',
    });
    expect(out.walls[0].done).toBe(false);
    expect(out.walls[0].wallL).toBeLessThan(55);
    expect(out.revived + out.joined).toBe(0);
    expect(out.image.data).toEqual(darkShown.data);
    // The same dark scene with mix does change it (so the threshold is what kept it).
    const forced = finishHoses({
      ...base,
      shown: darkShown,
      capture: dark(capture),
      behind: dark(behind),
      raw: dark(drawn),
      fixtures: [shower],
      mode: 'mix',
    });
    expect(forced.revived + forced.joined).toBeGreaterThan(0);
  }, 20000);
  it('dark-d3 / dark-d3s / grey-45 (step 152): a light wall is mix-light; under L* 55 they work, mix-light does not', () => {
    const tone = (p: Pixels, v: number) => {
      const data = new Uint8ClampedArray(p.data);
      for (let i = 0; i < data.length; i += 4) if (data[i] === 230 || data[i] === 228) data.fill(v, i, i + 3);
      return { ...p, data };
    };
    // Light wall: every new switch is mix-light, byte for byte.
    const light = finishHoses({ ...base, raw: empty, fixtures: [shower], mode: 'mix-light' });
    for (const mode of ['dark-d3', 'dark-d3s', 'grey-45'] as const)
      expect(finishHoses({ ...base, raw: empty, fixtures: [shower], mode }).image.data).toEqual(
        light.image.data,
      );
    // A dark wall (60), the model's hose drawn on the render's and the refine showing wall: dark-d3 joins
    // with the render's own pixels (no ①), the render hose's grey (120) moved by the wall difference (0 here).
    const dark = { ...base, shown: tone(shown, 60), capture: tone(capture, 60), behind: tone(behind, 60) };
    const d3 = finishHoses({ ...dark, raw: tone(drawn, 60), fixtures: [shower], mode: 'dark-d3' });
    expect(d3.walls[0]).toMatchObject({ done: true });
    expect(d3.walls[0].wallL).toBeLessThan(55);
    expect(d3.revived).toBe(0);
    expect(d3.joined).toBeGreaterThan(0);
    const mid = (Math.round(RH / 2) * RW + Math.round((118.5 * layout.scale + layout.x) * 2)) * 4;
    expect(Math.abs(d3.image.data[mid] - 120)).toBeLessThanOrEqual(2);
    expect(finishHoses({ ...dark, raw: tone(drawn, 60), fixtures: [shower], mode: 'mix-light' }).joined).toBe(
      0,
    );
    // The model drew its hose 8 px over (beside the render hose, about 6 px wide once projected): dark-d3
    // still joins, dark-d3s leaves that break.
    const aside = paint(RW, RH, (u, v) => {
      const { x, y } = toCapture(u - 8, v);
      return inHose(x, y) ? 110 : 60;
    });
    expect(finishHoses({ ...dark, raw: aside, fixtures: [shower], mode: 'dark-d3' }).joined).toBeGreaterThan(
      0,
    );
    expect(finishHoses({ ...dark, raw: aside, fixtures: [shower], mode: 'dark-d3s' }).joined).toBe(0);
    // A grey wall (120, L* about 50): grey-45 is mix, mix-light leaves it.
    const grey = { ...base, shown: tone(shown, 120), capture: tone(capture, 120), behind: tone(behind, 120) };
    const g45 = finishHoses({ ...grey, raw: tone(drawn, 120), fixtures: [shower], mode: 'grey-45' });
    const gMix = finishHoses({ ...grey, raw: tone(drawn, 120), fixtures: [shower], mode: 'mix' });
    expect(g45.image.data).toEqual(gMix.image.data);
    expect(
      finishHoses({ ...grey, raw: tone(drawn, 120), fixtures: [shower], mode: 'mix-light' }).walls[0].done,
    ).toBe(false);
  }, 20000);

  describe('step 155 (15.1): F1–F4 on top of dark-d3s', () => {
    const tone = (p: Pixels, v: number) => {
      const data = new Uint8ClampedArray(p.data);
      for (let i = 0; i < data.length; i += 4) if (data[i] === 230 || data[i] === 228) data.fill(v, i, i + 3);
      return { ...p, data };
    };
    // The model's hose drawn `by` px right of the render's, on a wall of `wall`.
    const shifted = (by: number, wall = 228) =>
      paint(RW, RH, (u, v) => {
        const { x, y } = toCapture(u - by, v);
        return inHose(x, y) ? 110 : wall;
      });
    const mid = Math.round(RH / 2);
    // The render hose's columns on the middle row.
    const cols: number[] = [];
    for (let u = 0; u < RW; u++) if (inHose(toCapture(u, mid).x, toCapture(u, mid).y)) cols.push(u);
    const right = Math.max(...cols);
    const at = (p: Pixels, u: number) => p.data[(mid * RW + u) * 4];
    const photo = { ...shower, facing: 'front' as const };

    it('F1 on a light wall: ① pixels beside a join go back; with the hose on the render path nothing changes', () => {
      const raw = shifted(4);
      const app = finishHoses({ ...base, raw, fixtures: [shower], mode: 'dark-d3s' });
      const f1 = finishHoses({ ...base, raw, fixtures: [shower], mode: 'rest-f1' });
      expect(app.joined).toBeGreaterThan(0);
      expect(at(app.image, right + 2)).toBe(110);
      expect(at(f1.image, right + 2)).toBe(228);
      expect(f1.revived).toBeLessThan(app.revived);
      expect(f1.joined).toBe(app.joined);
      const onPath = { ...base, raw: drawn, fixtures: [shower] };
      expect(finishHoses({ ...onPath, mode: 'rest-f1' }).image.data).toEqual(
        finishHoses({ ...onPath, mode: 'dark-d3s' }).image.data,
      );
    }, 20000);

    it('F1 on a dark wall: the model hose 9–12 px beside a break running its way leaves it; 3–8 px is dark-d3s', () => {
      const dark = { ...base, shown: tone(shown, 60), capture: tone(capture, 60), behind: tone(behind, 60) };
      const far = shifted(12, 60);
      expect(finishHoses({ ...dark, raw: far, fixtures: [shower], mode: 'dark-d3s' }).joined).toBeGreaterThan(
        0,
      );
      expect(finishHoses({ ...dark, raw: far, fixtures: [shower], mode: 'rest-f1' }).joined).toBe(0);
      // No model hose at all: F1 joins as dark-d3s does.
      const none = { ...dark, raw: tone(empty, 60), fixtures: [shower] };
      expect(finishHoses({ ...none, mode: 'rest-f1' }).image.data).toEqual(
        finishHoses({ ...none, mode: 'dark-d3s' }).image.data,
      );
    }, 20000);

    it('F2: a break whose box already shows the model hose is not joined; with none drawn it is', () => {
      const raw = shifted(2);
      expect(finishHoses({ ...base, raw, fixtures: [shower], mode: 'dark-d3s' }).joined).toBeGreaterThan(0);
      expect(finishHoses({ ...base, raw, fixtures: [shower], mode: 'rest-f2' }).joined).toBe(0);
      const none = { ...base, raw: empty, fixtures: [shower] };
      expect(finishHoses({ ...none, mode: 'rest-f2' }).image.data).toEqual(
        finishHoses({ ...none, mode: 'dark-d3s' }).image.data,
      );
    }, 20000);

    it('F3: a light-wall photo shower revives only on the render; the model hose on the render is the same', () => {
      const raw = shifted(4);
      const app = finishHoses({ ...base, raw, fixtures: [photo], mode: 'dark-d3s' });
      const f3 = finishHoses({ ...base, raw, fixtures: [photo], mode: 'rest-f3' });
      expect(at(app.image, right + 2)).toBe(110);
      expect(at(f3.image, right + 2)).toBe(228);
      expect(f3.revived).toBeGreaterThan(0);
      expect(f3.revived).toBeLessThan(app.revived);
      const onPath = { ...base, raw: drawn, fixtures: [photo] };
      expect(finishHoses({ ...onPath, mode: 'rest-f3' }).image.data).toEqual(
        finishHoses({ ...onPath, mode: 'dark-d3s' }).image.data,
      );
      // rest = F1 + F3.
      expect(finishHoses({ ...base, raw, fixtures: [photo], mode: 'rest' }).image.data).toEqual(
        f3.image.data,
      );
    }, 20000);

    it('rest-light (step 156): F1 on a light wall only; a dark wall and a photo shower are dark-d3s', () => {
      const raw = shifted(4);
      const light = finishHoses({ ...base, raw, fixtures: [shower], mode: 'rest-light' });
      expect(light.image.data).toEqual(
        finishHoses({ ...base, raw, fixtures: [shower], mode: 'rest-f1' }).image.data,
      );
      expect(at(light.image, right + 2)).toBe(228);
      const dark = { ...base, shown: tone(shown, 60), capture: tone(capture, 60), behind: tone(behind, 60) };
      const far = { ...dark, raw: shifted(12, 60), fixtures: [shower] };
      expect(finishHoses({ ...far, mode: 'rest-light' }).image.data).toEqual(
        finishHoses({ ...far, mode: 'dark-d3s' }).image.data,
      );
      const photoRaw = { ...base, raw, fixtures: [photo] };
      expect(finishHoses({ ...photoRaw, mode: 'rest-light' }).image.data).toEqual(
        finishHoses({ ...photoRaw, mode: 'dark-d3s' }).image.data,
      );
    }, 20000);

    it("keeps the old apps (step 157): 'dark-d3s' and 'mix-light' leave the light wall's second line", () => {
      // The app since step 157 is 'rest-light'; 'dark-d3s' (064965c) and 'mix-light' (07efd15) stay as they were.
      const light = { ...base, raw: shifted(4), fixtures: [shower] };
      const d3s = finishHoses({ ...light, mode: 'dark-d3s' });
      const mixLight = finishHoses({ ...light, mode: 'mix-light' });
      expect(d3s.image.data).toEqual(mixLight.image.data);
      expect(at(d3s.image, right + 2)).toBe(110);
      expect(at(finishHoses({ ...light, mode: 'rest-light' }).image, right + 2)).toBe(228);
      // On a dark wall 'dark-d3s' still joins and 'mix-light' still leaves it.
      const dark = { ...base, shown: tone(shown, 60), capture: tone(capture, 60), behind: tone(behind, 60) };
      const none = { ...dark, raw: tone(empty, 60), fixtures: [shower] };
      expect(finishHoses({ ...none, mode: 'dark-d3s' }).joined).toBeGreaterThan(0);
      expect(finishHoses({ ...none, mode: 'mix-light' }).walls[0].done).toBe(false);
    }, 20000);

    it('F4: a dark-wall photo shower with its hose gone is joined; a light-wall one is the same', () => {
      const dark = { ...base, shown: tone(shown, 60), capture: tone(capture, 60), behind: tone(behind, 60) };
      const gone = { ...dark, raw: tone(empty, 60), fixtures: [photo] };
      expect(finishHoses({ ...gone, mode: 'dark-d3s' }).joined).toBe(0);
      expect(finishHoses({ ...gone, mode: 'rest-f4' }).joined).toBeGreaterThan(0);
      // A light-wall photo shower: F4 does nothing (with the model hose kept on a dark wall it would still
      // join the render's 1 px soft edge beside the model's narrower hose).
      const light = { ...base, raw: empty, fixtures: [photo] };
      expect(finishHoses({ ...light, mode: 'rest-f4' }).image.data).toEqual(
        finishHoses({ ...light, mode: 'dark-d3s' }).image.data,
      );
    }, 20000);
  });

  describe('step 158 (18.1): dark2, the second line beside a dark wall join', () => {
    const tone = (p: Pixels, v: number) => {
      const data = new Uint8ClampedArray(p.data);
      for (let i = 0; i < data.length; i += 4) if (data[i] === 230 || data[i] === 228) data.fill(v, i, i + 3);
      return { ...p, data };
    };
    // The model's hose drawn `by` px right of the render's (rows `from`–`to` of the result), on a wall of 60.
    const shifted = (by: number, from = 0, to = RH) =>
      paint(RW, RH, (u, v) => {
        const { x, y } = toCapture(u - by, v);
        return inHose(x, y) && v >= from && v < to ? 110 : 60;
      });
    const mid = Math.round(RH / 2);
    const cols: number[] = [];
    for (let u = 0; u < RW; u++) if (inHose(toCapture(u, mid).x, toCapture(u, mid).y)) cols.push(u);
    const right = Math.max(...cols);
    const at = (p: Pixels, u: number, v = mid) => p.data[(v * RW + u) * 4];
    const dark = { ...base, capture: tone(capture, 60), behind: tone(behind, 60) };

    it('dark2-g1 turns the model hose left 12 px beside a join to wall; dark-d3s keeps it', () => {
      // The refine left the model's hose (12 px right) and painted wall over the render's path: a break.
      const left = shifted(12);
      const input = { ...dark, shown: left, raw: left, fixtures: [shower] };
      const d3s = finishHoses({ ...input, mode: 'dark-d3s' });
      const g1 = finishHoses({ ...input, mode: 'dark2-g1' });
      expect(d3s.joined).toBeGreaterThan(0);
      expect(g1.joined).toBe(d3s.joined);
      expect(at(d3s.image, right + 12)).toBe(110);
      expect(g1.erased).toBeGreaterThan(0);
      expect(Math.abs(at(g1.image, right + 12) - 60)).toBeLessThanOrEqual(2);
      // Off the second line nothing changes: the join is the same.
      expect(at(g1.image, right)).toBe(at(d3s.image, right));
      // G4 keeps only pieces at the render's thick parts: none here, so it is G1.
      expect(finishHoses({ ...input, mode: 'dark2-g4' }).image.data).toEqual(g1.image.data);
    }, 20000);

    it('dark2 erases nothing with no model hose beside the join, and on a light wall is rest-light', () => {
      // The model drew the hose on the render's path; the refine painted wall over it: joined, nothing beside.
      const onPath = { ...dark, shown: tone(shown, 60), raw: tone(drawn, 60), fixtures: [shower] };
      const g1 = finishHoses({ ...onPath, mode: 'dark2-g1' });
      expect(g1.joined).toBeGreaterThan(0);
      expect(g1.erased ?? 0).toBe(0);
      expect(g1.image.data).toEqual(finishHoses({ ...onPath, mode: 'rest-light' }).image.data);
      // A light wall: dark2 is rest-light (F1 there).
      const lightRaw = paint(RW, RH, (u, v) => {
        const { x, y } = toCapture(u - 4, v);
        return inHose(x, y) ? 110 : 228;
      });
      const light = { ...base, raw: lightRaw, fixtures: [shower] };
      for (const g of ['dark2-g1', 'dark2-g2', 'dark2-g3', 'dark2-g4'] as const)
        expect(finishHoses({ ...light, mode: g }).image.data).toEqual(
          finishHoses({ ...light, mode: 'rest-light' }).image.data,
        );
      // A dark-wall photo shower: rest-light (dark-d3s's photo ①).
      const photo = { ...shower, facing: 'front' as const };
      const left = shifted(12);
      const photoInput = { ...dark, shown: left, raw: left, fixtures: [photo] };
      expect(finishHoses({ ...photoInput, mode: 'dark2-g1' }).image.data).toEqual(
        finishHoses({ ...photoInput, mode: 'rest-light' }).image.data,
      );
    }, 20000);

    it('G2 keeps a piece touching the render (a holder) or shorter than 12 px; G1 erases it', () => {
      // The render: the hose and a holder block (x 118–127, y 100–111) its lower end; the model's hose
      // 12 px right of the hose reaches into the holder.
      const inBlock = (x: number, y: number) => x >= 118 && x <= 127 && y >= 100 && y <= 111;
      const capture2 = paint(CW, CH, (x, y) => (inHose(x, y) || inBlock(x, y) ? 120 : 60));
      const mask2: RegionMask = {
        ...mask,
        data: grid(CW, CH, (x, y) => inHose(x, y) || inBlock(x, y)).map((v) => (v ? FIXTURE_REGION : 1)),
      };
      const left = shifted(12);
      const input = { ...dark, capture: capture2, mask: mask2, shown: left, raw: left, fixtures: [shower] };
      const g1 = finishHoses({ ...input, mode: 'dark2-g1' });
      const g2 = finishHoses({ ...input, mode: 'dark2-g2' });
      const g4 = finishHoses({ ...input, mode: 'dark2-g4' });
      expect(g1.erased).toBeGreaterThan(0);
      expect(at(g1.image, right + 12)).not.toBe(110);
      expect(at(g2.image, right + 12)).toBe(110);
      expect(g2.erased ?? 0).toBe(0);
      expect(at(g4.image, right + 12)).toBe(110);
      // A short piece (8 rows) off the render: G2 keeps it, G1 erases it.
      const short = shifted(12, mid - 4, mid + 4);
      const shortInput = { ...dark, shown: short, raw: short, fixtures: [shower] };
      expect(at(finishHoses({ ...shortInput, mode: 'dark2-g2' }).image, right + 12)).toBe(110);
      expect(at(finishHoses({ ...shortInput, mode: 'dark2-g1' }).image, right + 12)).not.toBe(110);
    }, 30000);
  });
  describe('step 159 (19.1): photo-dark, the lost pieces of a dark-wall photo shower pasted from the render', () => {
    const tone = (p: Pixels, v: number) => {
      const data = new Uint8ClampedArray(p.data);
      for (let i = 0; i < data.length; i += 4) if (data[i] === 230 || data[i] === 228) data.fill(v, i, i + 3);
      return { ...p, data };
    };
    const photo = { ...shower, facing: 'front' as const };
    const dark = { ...base, capture: tone(capture, 60), behind: tone(behind, 60) };
    const onHose = (u: number, v: number) => {
      const { x, y } = toCapture(u, v);
      return inHose(x, y);
    };
    const wall = paint(RW, RH, () => 60);
    const mid = Math.round(RH / 2);
    const cols: number[] = [];
    for (let u = 0; u < RW; u++) if (onHose(u, mid)) cols.push(u);
    const centre = cols[cols.length >> 1];
    const at = (p: Pixels, u: number, v = mid) => p.data[(v * RW + u) * 4];
    const modes = ['photo-dark-p1', 'photo-dark-p2', 'photo-dark-p3', 'photo-dark-p4', 'photo-dark'] as const;

    it('pastes the hose of the render photo where the refine left wall and the model drew none', () => {
      const input = { ...dark, shown: wall, raw: wall, fixtures: [photo] };
      const app = finishHoses({ ...input, mode: 'rest-light' });
      expect(app.image.data).toEqual(wall.data);
      for (const mode of modes) {
        const out = finishHoses({ ...input, mode });
        expect(out.pasted).toBeGreaterThan(100);
        // The render's grey (120), its L* moved by the wall difference (none here).
        expect(Math.abs(at(out.image, centre) - 120)).toBeLessThanOrEqual(2);
        // The rim goes with the piece.
        expect(at(out.image, cols[0])).not.toBe(60);
      }
    }, 30000);

    it('pastes nothing where the photo still shows, or only its soft 1 px rim is gone (the cause of F4)', () => {
      // The render on the result's grid: the hose with a soft 1 px rim each side (blended with the wall).
      const kept = projectCapture(dark.capture, layout, { width: RW, height: RH });
      expect(at(kept, cols[0] - 1)).toBeGreaterThan(60);
      expect(at(kept, cols[0] - 1)).toBeLessThan(120);
      // A model hose as wide as the hose without that rim: the rim shows wall.
      const rimGone = paint(RW, RH, (u, v) => (onHose(u, v) ? 120 : 60));
      for (const shown of [kept, rimGone]) {
        const input = { ...dark, shown, raw: wall, fixtures: [photo] };
        const app = finishHoses({ ...input, mode: 'rest-light' }).image.data;
        for (const mode of modes) {
          const out = finishHoses({ ...input, mode });
          expect(out.pasted ?? 0).toBe(0);
          expect(out.image.data).toEqual(app);
        }
      }
    }, 30000);

    it('P2 leaves a lost piece with the hose the model drew shown beside it; P1 pastes it', () => {
      // The refine kept the model's hose drawn 12 px right and painted wall over the render's path.
      const aside = paint(RW, RH, (u, v) => (onHose(u - 12, v) ? 110 : 60));
      const input = { ...dark, shown: aside, raw: aside, fixtures: [photo] };
      expect(finishHoses({ ...input, mode: 'photo-dark-p1' }).pasted).toBeGreaterThan(100);
      const p2 = finishHoses({ ...input, mode: 'photo-dark-p2' });
      expect(p2.pasted ?? 0).toBe(0);
      expect(p2.image.data).toEqual(finishHoses({ ...input, mode: 'rest-light' }).image.data);
    }, 30000);

    it("'photo-dark' (the app of 416f89f, step 161) is P3 on a dark-wall photo shower", () => {
      const aside = paint(RW, RH, (u, v) => (onHose(u - 12, v) && v >= mid && v < mid + 60 ? 110 : 60));
      for (const shown of [wall, aside]) {
        const input = { ...dark, shown, raw: shown, fixtures: [photo] };
        const app = finishHoses({ ...input, mode: 'photo-dark' });
        const p3 = finishHoses({ ...input, mode: 'photo-dark-p3' });
        expect(app.pasted).toBeGreaterThan(100);
        expect(app.pasted).toBe(p3.pasted);
        expect(app.image.data).toEqual(p3.image.data);
        expect(app.image.data).not.toEqual(finishHoses({ ...input, mode: 'rest-light' }).image.data);
      }
    }, 30000);

    it('P4 turns the model hose left beside the pasted piece to wall as a whole piece; P3 keeps it', () => {
      // A 60 px stretch of the model's hose 12 px right (inside the shower box + 8 px), wall on the render's
      // path: under half the lost piece, so P3 (as P2) still pastes.
      const inStretch = (u: number, v: number) => onHose(u - 12, v) && v >= mid && v < mid + 60;
      const aside = paint(RW, RH, (u, v) => (inStretch(u, v) ? 110 : 60));
      const input = { ...dark, shown: aside, raw: aside, fixtures: [photo] };
      const p3 = finishHoses({ ...input, mode: 'photo-dark-p3' });
      const p4 = finishHoses({ ...input, mode: 'photo-dark-p4' });
      expect(p4.pasted).toBe(p3.pasted);
      expect(p3.pasted).toBeGreaterThan(100);
      expect(at(p3.image, centre + 12)).toBe(110);
      expect(p4.erased).toBeGreaterThan(100);
      // Every pixel of the model's hose goes to the wall (the design 60 moved by the wall around: none).
      for (let v = 0; v < RH; v++)
        for (let u = 0; u < RW; u++)
          if (onHose(u - 12, v))
            expect(Math.abs(p4.image.data[(v * RW + u) * 4] - 60)).toBeLessThanOrEqual(2);
      // The pasted hose stays as P3 pasted it.
      expect(at(p4.image, centre)).toBe(at(p3.image, centre));
    }, 30000);

    it('P4 leaves the model hose where the 3D input has a fixture part (capture differs from behind)', () => {
      // A bright part in the 3D input under the model's hose 12 px right (capture x 124–125).
      const withPart = (p: Pixels) => {
        const data = new Uint8ClampedArray(p.data);
        for (let y = 30; y < 130; y++)
          for (const x of [124, 125]) data.fill(200, (y * CW + x) * 4, (y * CW + x) * 4 + 3);
        return { ...p, data };
      };
      const aside = paint(RW, RH, (u, v) => (onHose(u - 12, v) && v >= mid && v < mid + 60 ? 110 : 60));
      const input = { ...dark, capture: withPart(dark.capture), shown: aside, raw: aside, fixtures: [photo] };
      const p3 = finishHoses({ ...input, mode: 'photo-dark-p3' });
      const p4 = finishHoses({ ...input, mode: 'photo-dark-p4' });
      expect(p3.pasted).toBeGreaterThan(100);
      expect(p4.erased ?? 0).toBe(0);
      expect(p4.image.data).toEqual(p3.image.data);
    }, 30000);

    // One test per scene (step 169): the three in one test took 80–145 s while another checkout's browser tests
    // held the CPU (16.8 s alone on an idle PC).
    it.each([
      ['a light-wall photo shower', () => ({ ...base, raw: empty, fixtures: [photo] })],
      ['a light-wall standard shower', () => ({ ...base, raw: empty, fixtures: [shower] })],
      ['a dark-wall standard shower', () => ({ ...dark, shown: wall, raw: wall, fixtures: [shower] })],
    ] as const)(
      'is rest-light on %s',
      (_, scene) => {
        const input = scene();
        const app = finishHoses({ ...input, mode: 'rest-light' }).image.data;
        for (const mode of modes) {
          const out = finishHoses({ ...input, mode });
          expect(out.image.data).toEqual(app);
          expect(out.pasted).toBeUndefined();
          expect(out.erased).toBeUndefined();
        }
      },
      90000,
    );
  });

  describe('step 162 (22.1): photo-tap, the doubled mixer of a photo shower', () => {
    const tone = (p: Pixels, v: number) => {
      const data = new Uint8ClampedArray(p.data);
      for (let i = 0; i < data.length; i += 4) if (data[i] === 230 || data[i] === 228) data.fill(v, i, i + 3);
      return { ...p, data };
    };
    const photo = { ...shower, facing: 'front' as const };
    const onHose = (u: number, v: number) => {
      const { x, y } = toCapture(u, v);
      return inHose(x, y);
    };
    const mid = Math.round(RH / 2);
    const cols: number[] = [];
    for (let u = 0; u < RW; u++) if (onHose(u, mid)) cols.push(u);
    const centre = cols[cols.length >> 1];
    const at = (p: Pixels, u: number, v = mid) => p.data[(v * RW + u) * 4];
    // The render photo on the result's grid (capture differs from behind, as hose-finish reads it).
    const renderOf = (cap: Pixels, beh: Pixels) => {
      const r = projectCapture(cap, layout, { width: RW, height: RH }).data,
        d = projectCapture(beh, layout, { width: RW, height: RH }).data;
      return (u: number, v: number) => {
        const i = (v * RW + u) * 4;
        return [0, 1, 2].some((c) => Math.abs(r[i + c] - d[i + c]) > 6);
      };
    };
    // 15.0's rim: pixels 1–3 px beside the render photo (off it) darker than the wall by more than 20 levels.
    const rimPx = (p: Pixels, onPhoto: (u: number, v: number) => boolean, wall: number) => {
      let n = 0;
      for (let v = 0; v < RH; v++)
        for (let u = 3; u < RW - 3; u++) {
          if (onPhoto(u, v)) continue;
          let beside = false;
          for (let d = 1; d <= 3; d++) if (onPhoto(u - d, v) || onPhoto(u + d, v)) beside = true;
          if (beside && p.data[(v * RW + u) * 4] < wall - 20) n++;
        }
      return n;
    };

    it('l1 (light wall): the model hose drawn wider than the photo leaves no dark rim; the hose stays', () => {
      // The model drew the photo's hose 2 px wider each side; the refine turned it all to wall.
      const raw = paint(RW, RH, (u, v) => (onHose(u, v) || onHose(u - 2, v) || onHose(u + 2, v) ? 110 : 228));
      const input = { ...base, raw, fixtures: [photo] };
      const onPhoto = renderOf(capture, behind);
      const app = finishHoses({ ...input, mode: 'photo-dark' });
      const tap = finishHoses({ ...input, mode: 'photo-tap' });
      expect(rimPx(app.image, onPhoto, 228)).toBeGreaterThan(100);
      expect(rimPx(tap.image, onPhoto, 228)).toBe(0);
      // The hose still shows (the model's on the photo, or the render's pasted).
      expect(at(tap.image, centre)).toBeLessThan(150);
      expect(tap.image.data).toEqual(finishHoses({ ...input, mode: 'photo-tap-l1' }).image.data);
    }, 30000);

    it('d3 (dark wall): the photo drawn over far brighter than the render is pasted back from the render', () => {
      const dark = { ...base, capture: tone(capture, 60), behind: tone(behind, 60) };
      const over = paint(RW, RH, (u, v) => (onHose(u, v) ? 220 : 60));
      const input = { ...dark, shown: over, raw: over, fixtures: [photo] };
      const app = finishHoses({ ...input, mode: 'photo-dark' });
      const tap = finishHoses({ ...input, mode: 'photo-tap' });
      // 'photo-dark' takes it for the photo shown (half the render's contrast and more, the same way).
      expect(at(app.image, centre)).toBe(220);
      expect(tap.pasted).toBeGreaterThan(100);
      expect(Math.abs(at(tap.image, centre) - 120)).toBeLessThanOrEqual(3);
      expect(tap.image.data).toEqual(finishHoses({ ...input, mode: 'photo-tap-d3' }).image.data);
    }, 30000);

    it('d3 leaves the model drawing off the photo and a 3D part shown as rendered', () => {
      // A bright part in the 3D input 12 px right (capture x 124–125), shown as rendered; the model's hose
      // drawn 20 px right on the wall; the photo itself shown as rendered.
      const withPart = (p: Pixels) => {
        const data = new Uint8ClampedArray(p.data);
        for (let y = 30; y < 130; y++)
          for (const x of [124, 125]) data.fill(200, (y * CW + x) * 4, (y * CW + x) * 4 + 3);
        return { ...p, data };
      };
      const dark = { ...base, capture: withPart(tone(capture, 60)), behind: tone(behind, 60) };
      const kept = projectCapture(dark.capture, layout, { width: RW, height: RH });
      const shownNow = paint(RW, RH, (u, v) => (onHose(u - 20, v) ? 220 : kept.data[(v * RW + u) * 4]));
      const input = { ...dark, shown: shownNow, raw: shownNow, fixtures: [photo] };
      const app = finishHoses({ ...input, mode: 'photo-dark' });
      const tap = finishHoses({ ...input, mode: 'photo-tap' });
      expect(tap.pasted ?? 0).toBe(app.pasted ?? 0);
      expect(tap.image.data).toEqual(app.image.data);
      expect(at(tap.image, centre + 20)).toBe(220);
    }, 30000);

    it('l1 works only on a light-wall photo shower, d3 only on a dark-wall one (the app since step 163)', () => {
      const dark = { ...base, capture: tone(capture, 60), behind: tone(behind, 60) };
      // l1's case (the model hose drawn wider, all turned to wall) on a dark wall: l1 does nothing there.
      const darkWall = paint(RW, RH, () => 60);
      const wide = paint(RW, RH, (u, v) => (onHose(u, v) || onHose(u - 2, v) || onHose(u + 2, v) ? 110 : 60));
      const onDark = { ...dark, shown: darkWall, raw: wide, fixtures: [photo] };
      expect(finishHoses({ ...onDark, mode: 'photo-tap-l1' }).image.data).toEqual(
        finishHoses({ ...onDark, mode: 'photo-dark' }).image.data,
      );
      // d3's case (the photo drawn over far off the render) on a light wall: d3 does nothing there.
      const over = paint(RW, RH, (u, v) => (onHose(u, v) ? 20 : 228));
      const onLight = { ...base, shown: over, raw: over, fixtures: [photo] };
      const d3 = finishHoses({ ...onLight, mode: 'photo-tap-d3' });
      expect(d3.image.data).toEqual(finishHoses({ ...onLight, mode: 'photo-dark' }).image.data);
      expect(d3.pasted).toBeUndefined();
    }, 40000);

    it("is 'photo-dark' on standard showers, with no shower, and on a photo shown as rendered", () => {
      const dark = { ...base, capture: tone(capture, 60), behind: tone(behind, 60) };
      const darkWall = paint(RW, RH, () => 60);
      const kept = projectCapture(dark.capture, layout, { width: RW, height: RH });
      for (const input of [
        { ...base, raw: drawn, fixtures: [shower] },
        { ...dark, shown: darkWall, raw: darkWall, fixtures: [shower] },
        { ...base, raw: drawn, fixtures: [] },
        { ...dark, shown: kept, raw: kept, fixtures: [photo] },
      ]) {
        const app = finishHoses({ ...input, mode: 'photo-dark' });
        for (const mode of ['photo-tap', 'photo-tap-l1', 'photo-tap-d3'] as const) {
          const out = finishHoses({ ...input, mode });
          expect(out.image.data).toEqual(app.image.data);
          expect(out.pasted).toBe(app.pasted);
          expect(out.erased).toBe(app.erased);
        }
      }
    }, 40000);
  });

  describe('step 166 (25.1): paste, the pasted render photo given the model colour on a dark wall (k3)', () => {
    const photo = { ...shower, facing: 'front' as const };
    const onHose = (u: number, v: number) => {
      const { x, y } = toCapture(u, v);
      return inHose(x, y);
    };
    const rgbPaint = (w: number, h: number, value: (x: number, y: number) => readonly number[]): Pixels => {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) data.set([...value(x, y), 255], (y * w + x) * 4);
      return { width: w, height: h, data };
    };
    // A dark wall (60) with a warm grey photo hose in the 3D input; the model drew it far brighter and cool,
    // so d3 pastes the render photo back (22.1).
    const darkScene = {
      ...base,
      capture: rgbPaint(CW, CH, (x, y) => (inHose(x, y) ? [128, 120, 110] : [60, 60, 60])),
      behind: paint(CW, CH, () => 60),
    };
    const cool = rgbPaint(RW, RH, (u, v) => (onHose(u, v) ? [200, 212, 235] : [60, 60, 60]));
    const lab = (p: Pixels, i: number) => rgbToLab(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]);

    it('moves only the pasted pixels a*, b* to the model colour, their L* kept', () => {
      const input = { ...darkScene, shown: cool, raw: cool, fixtures: [photo] };
      const tap = finishHoses({ ...input, mode: 'photo-tap', trace: true });
      const paste = finishHoses({ ...input, mode: 'paste' });
      const pasted = new Set(tap.pastedAt);
      expect(pasted.size).toBeGreaterThan(100);
      expect(paste.image.data).toEqual(finishHoses({ ...input, mode: 'paste-k3' }).image.data);
      let changed = 0;
      for (let i = 0; i < RW * RH; i++) {
        const same = [0, 1, 2].every((c) => paste.image.data[i * 4 + c] === tap.image.data[i * 4 + c]);
        if (same) continue;
        changed++;
        expect(pasted.has(i)).toBe(true);
        const [L0, , b0] = lab(tap.image, i);
        const [L1, , b1] = lab(paste.image, i);
        expect(Math.abs(L1 - L0)).toBeLessThan(1.5);
        // the warm render (b* > 0; less on its blended rim) turned the model's cool way (b* < 0)
        expect(b0).toBeGreaterThan(0);
        expect(b1).toBeLessThan(b0 - 5);
      }
      expect(changed).toBeGreaterThan(100);
    }, 40000);

    it("is 'photo-tap' on a light wall, on standard showers, with no shower and on a photo shown as rendered", () => {
      const darkWall = paint(RW, RH, () => 60);
      const kept = projectCapture(darkScene.capture, layout, { width: RW, height: RH });
      const wide = paint(RW, RH, (u, v) =>
        onHose(u, v) || onHose(u - 2, v) || onHose(u + 2, v) ? 110 : 228,
      );
      for (const input of [
        { ...base, raw: wide, fixtures: [photo] },
        { ...base, raw: drawn, fixtures: [shower] },
        { ...darkScene, shown: darkWall, raw: darkWall, fixtures: [shower] },
        { ...base, raw: drawn, fixtures: [] },
        { ...darkScene, shown: kept, raw: kept, fixtures: [photo] },
      ]) {
        const tap = finishHoses({ ...input, mode: 'photo-tap' });
        const paste = finishHoses({ ...input, mode: 'paste' });
        expect(paste.image.data).toEqual(tap.image.data);
        expect(paste.pasted).toBe(tap.pasted);
      }
    }, 40000);
  });
  describe('step 168 (27.1): paste2-*, one fix on top of paste', () => {
    const photo = { ...shower, facing: 'front' as const };
    const onHose = (u: number, v: number) => {
      const { x, y } = toCapture(u, v);
      return inHose(x, y);
    };
    const rgbPaint = (w: number, h: number, value: (x: number, y: number) => readonly number[]): Pixels => {
      const data = new Uint8ClampedArray(w * h * 4);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) data.set([...value(x, y), 255], (y * w + x) * 4);
      return { width: w, height: h, data };
    };
    // A dark wall (60) with a warm grey photo hose carrying a few 1 px dark specks in the 3D input; the model
    // drew it far brighter and cool, so d3 pastes the render photo back with its specks.
    let specks = 0;
    const speck = (x: number, y: number) => inHose(x, y) && (x * 7 + y * 13) % 41 === 0;
    const darkScene = {
      ...base,
      capture: rgbPaint(CW, CH, (x, y) =>
        speck(x, y) ? (specks++, [10, 10, 10]) : inHose(x, y) ? [170, 160, 150] : [60, 60, 60],
      ),
      behind: paint(CW, CH, () => 60),
    };
    const cool = rgbPaint(RW, RH, (u, v) => (onHose(u, v) ? [235, 242, 255] : [60, 60, 60]));

    it('c2 / c2b change only pasted pixels, and c2b no fewer than c2', () => {
      expect(specks).toBeGreaterThan(0);
      const input = { ...darkScene, shown: cool, raw: cool, fixtures: [photo] };
      const paste = finishHoses({ ...input, mode: 'paste', trace: true });
      const pasted = new Set(paste.pastedAt);
      expect(pasted.size).toBeGreaterThan(100);
      const changed: Record<string, number> = {};
      for (const mode of ['paste2-c2', 'paste2-c2b'] as const) {
        const out = finishHoses({ ...input, mode });
        changed[mode] = 0;
        for (let i = 0; i < RW * RH; i++) {
          if ([0, 1, 2].every((c) => out.image.data[i * 4 + c] === paste.image.data[i * 4 + c])) continue;
          changed[mode]++;
          expect(pasted.has(i)).toBe(true);
        }
      }
      expect(changed['paste2-c2']).toBeGreaterThan(0);
      expect(changed['paste2-c2b']).toBeGreaterThanOrEqual(changed['paste2-c2']);
    }, 40000);

    it('paste2 changes only what e1 or e2 change; paste2-full is c2b on a dark wall', () => {
      const wide = paint(RW, RH, (u, v) =>
        onHose(u, v) || onHose(u - 2, v) || onHose(u + 2, v) ? 110 : 228,
      );
      const light = { ...base, raw: wide, fixtures: [photo] };
      const paste = finishHoses({ ...light, mode: 'paste' }).image.data;
      const p2 = finishHoses({ ...light, mode: 'paste2' }).image.data;
      const e1 = finishHoses({ ...light, mode: 'paste2-e1' }).image.data;
      const e2 = finishHoses({ ...light, mode: 'paste2-e2' }).image.data;
      const diff = (x: ArrayLike<number>, i: number) =>
        [0, 1, 2].some((c) => x[i * 4 + c] !== paste[i * 4 + c]);
      for (let i = 0; i < RW * RH; i++) if (diff(p2, i)) expect(diff(e1, i) || diff(e2, i)).toBe(true);
      const dark = { ...darkScene, shown: cool, raw: cool, fixtures: [photo] };
      expect(finishHoses({ ...dark, mode: 'paste2-full' }).image.data).toEqual(
        finishHoses({ ...dark, mode: 'paste2-c2b' }).image.data,
      );
    }, 60000);

    // One test per scene (step 169): all four in one test took over 60 s beside fixture-outline in parallel.
    const darkWall = paint(RW, RH, () => 60);
    it.each([
      [
        'a dark-wall photo shower',
        () => ({ ...darkScene, shown: cool, raw: cool, fixtures: [photo] }),
        ['paste2-e1', 'paste2-e2', 'paste2'],
      ],
      [
        'a light-wall standard shower',
        () => ({ ...base, raw: drawn, fixtures: [shower] }),
        ['paste2-c2', 'paste2-c2b', 'paste2-e1', 'paste2-e2', 'paste2', 'paste2-full'],
      ],
      [
        'a dark-wall standard shower',
        () => ({ ...darkScene, shown: darkWall, raw: darkWall, fixtures: [shower] }),
        ['paste2-c2', 'paste2-c2b', 'paste2'],
      ],
      [
        'no shower',
        () => ({ ...base, raw: drawn, fixtures: [] }),
        ['paste2-c2', 'paste2-e1', 'paste2', 'paste2-full'],
      ],
    ] as const)(
      "e1 / e2 leave a dark wall as 'paste'; every paste2 is 'paste' on standard showers and with no shower: %s",
      (_, scene, modes) => {
        const input = scene();
        const paste = finishHoses({ ...input, mode: 'paste' });
        for (const mode of modes) {
          const out = finishHoses({ ...input, mode });
          expect(out.image.data).toEqual(paste.image.data);
          expect(out.pasted).toBe(paste.pasted);
        }
      },
      60000,
    );

    // step 170 (29.1): paste3-* fill dark spots on the render photo's thick part (t1, t2) or its edge (r1) only.
    it('paste3-t1 / t2 / r1 leave the specks in a thin photo hose as paste2 has them', () => {
      const input = { ...darkScene, shown: cool, raw: cool, fixtures: [photo] };
      const p2 = finishHoses({ ...input, mode: 'paste2' }).image.data;
      // c2 does fill them (the specks are there to fill), paste3 does not
      expect(finishHoses({ ...input, mode: 'paste2-c2' }).image.data).not.toEqual(p2);
      for (const mode of ['paste3-t1', 'paste3-t2', 'paste3-r1'] as const)
        expect(finishHoses({ ...input, mode }).image.data).toEqual(p2);
    }, 60000);

    it.each([
      ['a light-wall standard shower', () => ({ ...base, raw: drawn, fixtures: [shower] })],
      [
        'a dark-wall standard shower',
        () => ({ ...darkScene, shown: darkWall, raw: darkWall, fixtures: [shower] }),
      ],
      ['no shower', () => ({ ...base, raw: drawn, fixtures: [] })],
    ] as const)(
      'paste3-* are paste2 on standard showers and with no shower: %s',
      (_, scene) => {
        const input = scene();
        const p2 = finishHoses({ ...input, mode: 'paste2' });
        for (const mode of ['paste3-t1', 'paste3-t2', 'paste3-r1'] as const)
          expect(finishHoses({ ...input, mode }).image.data).toEqual(p2.image.data);
      },
      60000,
    );

    // step 171 (30.1–30.2): paste3 = paste2 + w3, a dark wall dot beside a light-wall photo shower to its wall.
    it('paste3 fills a lone dark wall dot beside a light-wall photo shower and keeps the rest as paste2', () => {
      const wide = paint(RW, RH, (u, v) =>
        onHose(u, v) || onHose(u - 2, v) || onHose(u + 2, v) ? 110 : 228,
      );
      const v = Math.floor(RH / 2);
      let hoseU = -1;
      for (let u = RW - 1; u >= 0 && hoseU < 0; u--) if (onHose(u, v)) hoseU = u;
      expect(hoseU).toBeGreaterThan(0);
      const dotAt = v * RW + hoseU + 6;
      const dotted = paint(RW, RH, (u, y) => (y * RW + u === dotAt ? 100 : 228));
      const input = { ...base, shown: dotted, raw: wide, fixtures: [photo] };
      const p2 = finishHoses({ ...input, mode: 'paste2' }).image.data;
      const p3 = finishHoses({ ...input, mode: 'paste3' }).image.data;
      expect(p2[dotAt * 4]).toBe(100);
      expect(Math.abs(p3[dotAt * 4] - 228)).toBeLessThanOrEqual(3);
      // step 172: 'paste3' was the app default until step 178 ('paste5'); 'paste3-w3' is the same
      expect(finishHoses({ ...input, mode: 'paste3-w3' }).image.data).toEqual(p3);
      for (let i = 0; i < RW * RH; i++)
        if (i !== dotAt)
          expect([p3[i * 4], p3[i * 4 + 1], p3[i * 4 + 2]]).toEqual([
            p2[i * 4],
            p2[i * 4 + 1],
            p2[i * 4 + 2],
          ]);
    }, 60000);

    it.each([
      ['a dark-wall photo shower', () => ({ ...darkScene, shown: cool, raw: cool, fixtures: [photo] })],
      ['a light-wall standard shower', () => ({ ...base, raw: drawn, fixtures: [shower] })],
      [
        'a dark-wall standard shower',
        () => ({ ...darkScene, shown: darkWall, raw: darkWall, fixtures: [shower] }),
      ],
      ['no shower', () => ({ ...base, raw: drawn, fixtures: [] })],
    ] as const)(
      'paste3 and paste3-w1…w4 are paste2 on a dark wall, on standard showers and with no shower: %s',
      (_, scene) => {
        const input = scene();
        const p2 = finishHoses({ ...input, mode: 'paste2' });
        for (const mode of ['paste3', 'paste3-w1', 'paste3-w2', 'paste3-w3', 'paste3-w4'] as const)
          expect(finishHoses({ ...input, mode }).image.data).toEqual(p2.image.data);
      },
      60000,
    );
  });

  // step 177 (34.1): paste3-o1 puts back what the hose step wrote on another fixture beside the shower.
  describe('step 177 (34.1): another fixture in the shower box', () => {
    const photo = { ...shower, facing: 'front' as const };
    const inBasin = (x: number, y: number) => x >= 121 && x < 160 && y >= 100 && y < 120;
    const basin: FluxFixture = {
      ...shower,
      kind: 'basin',
      forms: ['wall-hung'],
      finish: 'glossy',
      color: '#f2f1ec',
      box: [
        (121 * layout.scale + layout.x) / layout.width,
        (100 * layout.scale + layout.y) / layout.height,
        (160 * layout.scale + layout.x) / layout.width,
        (120 * layout.scale + layout.y) / layout.height,
      ],
    };
    const scene = (x: number, y: number) => (inHose(x, y) ? 120 : inBasin(x, y) ? 250 : 230);
    // The model drew a grey patch on the basin's rim, which the refine took away.
    const patch = (x: number, y: number) => x >= 123 && x < 125 && y >= 104 && y < 108;
    const beside = {
      ...base,
      capture: paint(CW, CH, scene),
      mask: {
        ...mask,
        data: grid(CW, CH, (x, y) => inHose(x, y) || inBasin(x, y)).map((v) => (v ? FIXTURE_REGION : 1)),
      },
      shown: paint(RW, RH, (u, v) => {
        const { x, y } = toCapture(u, v);
        return inBasin(x, y) ? 250 : 228;
      }),
      raw: paint(RW, RH, (u, v) => {
        const { x, y } = toCapture(u, v);
        return inHose(x, y) ? 110 : patch(x, y) ? 180 : inBasin(x, y) ? 250 : 228;
      }),
      fixtures: [photo, basin],
    };
    const compare = (input: typeof beside, mode: 'paste3-o1' | 'paste5') => {
      const app = finishHoses({ ...input, mode: 'paste3' }).image.data;
      const o1 = finishHoses({ ...input, mode }).image.data;
      let onApp = 0,
        onO1 = 0,
        off = 0,
        hose = 0;
      for (let v = 0; v < RH; v++)
        for (let u = 0; u < RW; u++) {
          const { x, y } = toCapture(u, v);
          const i = (v * RW + u) * 4;
          if (x >= 122 && x < 159 && y >= 101 && y < 119) {
            if (app[i] !== input.shown.data[i]) onApp++;
            if (o1[i] !== input.shown.data[i]) onO1++;
          } else if (!(x >= 120 && x < 161 && y >= 99 && y < 121) && app[i] !== o1[i]) off++;
          if (inHose(x, y) && o1[i] !== input.shown.data[i]) hose++;
        }
      return { onApp, onO1, off, hose };
    };

    it.each(['paste3-o1', 'paste5'] as const)(
      '%s leaves the basin as it was before the hose step and the hose as paste3 has it',
      (mode) => {
        const { onApp, onO1, off, hose } = compare(beside, mode);
        expect(onApp).toBeGreaterThan(0);
        expect(onO1).toBe(0);
        expect(off).toBe(0);
        expect(hose).toBeGreaterThan(0);
      },
      60000,
    );

    it.each(['paste3-o1', 'paste3-o2', 'paste5'] as const)(
      '%s is paste3 with no other fixture and with one apart from the shower',
      (mode) => {
        const far = { ...basin, box: [0.8, 0.8, 0.9, 0.9] as FluxFixture['box'] };
        for (const input of [
          { ...base, raw: drawn, fixtures: [photo] },
          { ...base, raw: drawn, fixtures: [shower] },
          { ...base, raw: drawn, fixtures: [photo, far] },
        ])
          expect(finishHoses({ ...input, mode }).image.data).toEqual(
            finishHoses({ ...input, mode: 'paste3' }).image.data,
          );
      },
      60000,
    );

    it('splits a hose running down onto a basin by the nearest sure pixel; a piece in both boxes stays', () => {
      const W = 30,
        H = 30;
      // The hose x 10–11, y 0–14; the basin x 8–27, y 15–24; a dot in both boxes, touching neither.
      const set = grid(
        W,
        H,
        (x, y) =>
          (x >= 10 && x <= 11 && y <= 14) ||
          (x >= 8 && x <= 27 && y >= 15 && y <= 24) ||
          (x === 14 && y === 12),
      );
      const got = otherFixtures(set, W, H, [[8, 0, 14, 17]], [[8, 10, 27, 24]]);
      expect(got[2 * W + 10]).toBe(0);
      expect(got[20 * W + 20]).toBe(1);
      expect(got[16 * W + 14]).toBe(1);
      expect(got[10 * W + 10]).toBe(0);
      expect(got[12 * W + 14]).toBe(0);
    });

    it('with a longer step across an edge keeps a hose lying along a basin (o3)', () => {
      const W = 40,
        H = 20;
      // The hose x 0–25, y 8–9 along the top of a basin x 10–35, y 10–17: nearer the basin's sure pixels.
      const hose = (x: number, y: number) => x <= 25 && y >= 8 && y <= 9;
      const set = grid(W, H, (x, y) => hose(x, y) || (x >= 10 && x <= 35 && y >= 10 && y <= 17));
      const boxes = [[[0, 0, 25, 9]], [[10, 8, 35, 17]]] as const;
      const at = 9 * W + 22;
      expect(otherFixtures(set, W, H, ...boxes)[at]).toBe(1);
      const is = (i: number) => hose(i % W, (i / W) | 0);
      const got = otherFixtures(set, W, H, ...boxes, (a, b) => (is(a) === is(b) ? 0 : 100));
      expect(got[at]).toBe(0);
      expect(got[12 * W + 22]).toBe(1);
    });
  });
});
