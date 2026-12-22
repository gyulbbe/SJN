import { describe, expect, it } from 'vitest';
import { FIXTURE_REGION, type Pixels, type RegionMask } from '../src/lib/ai-export/color';
import { fluxInputLayout } from '../src/lib/ai-export/contract';
import type { Cut } from '../src/lib/ai-export/fixture-outline';
import {
  METAL_BANDS,
  METAL_RATIO,
  metalCeramics,
  metalScores,
  fillPasteSpecks,
  PASTE_E12,
  PASTE_SPECK,
  pasteRenderFixtures,
  recolouredCeramics,
  TAP_RISE,
  TAP_THIN,
  trimBasinTaps,
  DETACHED_CARRY,
  trimCarried,
  trimProtrusions,
  carriedZone,
} from '../src/lib/ai-export/fixture-shape';
import { fluxResultNotices } from '../src/lib/ai-export/notices';
import { detachedPieces } from './carried-hose/pieces';
import type { FluxFixture } from '../src/lib/ai-export/scene-contract';

/**
 * The fixture-shape fixes of today's method (docs/fixture-shape-20261120.md): T1 takes a thin piece
 * sticking up out of a fixture (an invented tap) out of its cut-out; P1 puts a ceramic the model drew as
 * metal back as the render's.
 */
const regions = [{ key: 'face:back', kind: 'wall' as const }];
const maskOf = (w: number, h: number, label: (x: number, y: number) => number): RegionMask => {
  const data = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) data[y * w + x] = label(x, y);
  return { width: w, height: h, regions, data };
};
const fact = (kind: FluxFixture['kind'], box: [number, number, number, number]): FluxFixture => ({
  kind,
  forms: [],
  face: 'back',
  color: '#ffffff',
  finish: 'glossy',
  sizeMm: [500, 850, 400],
  box,
});

describe('T1: a thin piece sticking up out of a fixture leaves its cut-out', () => {
  // A 200 × 120 result (far: 4 px); the render's basin at x 80–120, y 60–100.
  const W = 200,
    H = 120;
  const inBasin = (x: number, y: number) => x >= 80 && x < 120 && y >= 60 && y < 100;
  const renderMask = maskOf(W, H, (x, y) => (inBasin(x, y) ? FIXTURE_REGION : 1));
  const basin = fact('basin', [80 / W, 60 / H, 120 / W, 100 / H]);
  // The model's cut-out: the basin and what `extra` adds.
  const cut = (extra: (x: number, y: number) => boolean): Cut => {
    const crop = { fixture: 0, left: 60, top: 10, width: 80, height: 100 };
    const alpha = new Uint8Array(crop.width * crop.height);
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++) {
        const px = crop.left + x,
          py = crop.top + y;
        if (inBasin(px, py) || extra(px, py)) alpha[y * crop.width + x] = 255;
      }
    return { ...crop, alpha };
  };
  const held = (c: Cut, x: number, y: number) => c.alpha[(y - c.top) * c.width + x - c.left] >= 128;

  it('takes out a tap 4 px wide and 30 px tall over the basin, down to its rim', () => {
    const tap = (x: number, y: number) => x >= 98 && x < 102 && y >= 30 && y < 60;
    const { cuts, trimmed } = trimProtrusions({ cuts: [cut(tap)], renderMask, fixtures: [basin] });
    expect(trimmed).toEqual([expect.objectContaining({ fixture: 0, width: 4 })]);
    for (let y = 30; y < 60; y++) expect(held(cuts[0], 100, y)).toBe(false);
    // The basin itself stays.
    expect(held(cuts[0], 100, 60)).toBe(true);
    expect(held(cuts[0], 81, 99)).toBe(true);
  });

  it('keeps a wide bump, a flush button of a few px and a piece beside the fixture', () => {
    const wide = (x: number, y: number) => x >= 85 && x < 115 && y >= 40 && y < 60;
    const button = (x: number, y: number) => x >= 90 && x < 93 && y >= 57 && y < 60;
    const beside = (x: number, y: number) => x >= 120 && x < 135 && y >= 70 && y < 73;
    for (const extra of [wide, button, beside]) {
      const original = cut(extra);
      const { cuts, trimmed } = trimProtrusions({ cuts: [original], renderMask, fixtures: [basin] });
      expect(trimmed).toEqual([]);
      expect(cuts[0]).toBe(original);
    }
  });

  it('keeps a piece too short to be a tap (under 1% of the width tall)', () => {
    const short = (x: number, y: number) => x >= 98 && x < 102 && y >= 54 && y < 60;
    // Reaches 6 px from the basin, but its far part (more than 4 px away) is 2 px tall.
    const { trimmed } = trimProtrusions({ cuts: [cut(short)], renderMask, fixtures: [basin] });
    expect(trimmed).toEqual([]);
  });
});

describe('an object the cut-out took along beside the fixture (DETACHED_CARRY, 2026-11-26)', () => {
  // The T1 scene: a 200 × 120 result, the render's basin at x 80–120, y 60–100, its crop x 60–140, y 10–110.
  const W = 200,
    H = 120;
  const inBasin = (x: number, y: number) => x >= 80 && x < 120 && y >= 60 && y < 100;
  const renderMask = maskOf(W, H, (x, y) => (inBasin(x, y) ? FIXTURE_REGION : 1));
  const basin = fact('basin', [80 / W, 60 / H, 120 / W, 100 / H]);
  const cut = (extra: (x: number, y: number) => boolean): Cut => {
    const crop = { fixture: 0, left: 60, top: 10, width: 80, height: 100 };
    const alpha = new Uint8Array(crop.width * crop.height);
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++)
        if (inBasin(crop.left + x, crop.top + y) || extra(crop.left + x, crop.top + y))
          alpha[y * crop.width + x] = 255;
    return { ...crop, alpha };
  };
  const held = (c: Cut, x: number, y: number) => c.alpha[(y - c.top) * c.width + x - c.left] >= 128;
  const detached = { ...DETACHED_CARRY };

  it('takes a piece standing apart (a brush) off the cut-out and keeps the fixture', () => {
    // 10 × 30 px, 5 px left of the basin.
    const brush = (x: number, y: number) => x >= 65 && x < 75 && y >= 70 && y < 100;
    const { cuts, trimmed } = trimCarried({ cuts: [cut(brush)], renderMask, fixtures: [basin], detached });
    expect(trimmed).toEqual([expect.objectContaining({ fixture: 0, why: 'detached', pixels: 300 })]);
    expect(held(cuts[0], 70, 85)).toBe(false);
    expect(held(cuts[0], 100, 80)).toBe(true);
  });

  it('keeps a piece that touches the fixture or lies within 3 px, and small or hairline pieces', () => {
    const touching = (x: number, y: number) => x >= 70 && x < 80 && y >= 70 && y < 100;
    const near = (x: number, y: number) => x >= 67 && x < 78 && y >= 70 && y < 100; // 3 px from the basin
    const small = (x: number, y: number) => x >= 62 && x < 72 && y >= 70 && y < 80; // 100 px
    const hairline = (x: number, y: number) => x >= 61 && x < 75 && y === 22; // 14 × 1
    for (const extra of [touching, near, small, hairline]) {
      const original = cut(extra);
      const { cuts, trimmed } = trimCarried({ cuts: [original], renderMask, fixtures: [basin], detached });
      expect(trimmed).toEqual([]);
      expect(cuts[0]).toBe(original);
    }
  });

  it('does nothing when switched off', () => {
    const brush = (x: number, y: number) => x >= 65 && x < 75 && y >= 70 && y < 100;
    const original = cut(brush);
    expect(trimCarried({ cuts: [original], renderMask, fixtures: [basin] }).cuts[0]).toBe(original);
  });

  // Step 173 (backlog 42, docs/carried-hose-20261220.md): a hose loop the model drew beside the fixture, one
  // pixel wide on a diagonal (8-connected only: 4-connected it is 1 px bits), 20 px long, 5 px off the basin.
  const loop = (x: number, y: number) => x - 55 === y - 15 && x >= 60 && x < 75; // (60,20) … (74,34)
  const joined = (x: number, y: number) => x >= 76 && x < 80 && y >= 70 && y < 72; // a valve on the basin

  it('counts the diagonal loop as one detached piece (8-connected) and not a piece within 3 px', () => {
    const { out } = detachedPieces([cut((x, y) => loop(x, y) || joined(x, y))], renderMask, [basin]);
    expect(out[0].pieces.map((p) => p.length)).toEqual([15]);
  });

  it("today's rule keeps the loop; 'thin' and 'all' take it off and keep the fixture and what touches it", () => {
    const original = cut((x, y) => loop(x, y) || joined(x, y));
    expect(trimCarried({ cuts: [original], renderMask, fixtures: [basin], detached }).cuts[0]).toBe(original);
    for (const extra of ['thin', 'all'] as const) {
      const { cuts, trimmed } = trimCarried({
        cuts: [original],
        renderMask,
        fixtures: [basin],
        detached,
        extra,
      });
      expect(trimmed).toEqual([expect.objectContaining({ fixture: 0, why: extra, pixels: 15 })]);
      for (let x = 60; x < 75; x++) expect(held(cuts[0], x, x - 40)).toBe(false);
      expect(held(cuts[0], 77, 70)).toBe(true);
      for (let y = 57; y < 103; y++)
        for (let x = 77; x < 123; x++) expect(held(cuts[0], x, y)).toBe(held(original, x, y));
    }
    // 'thin' keeps a thick detached block (a brush under 200 px: 8 × 12, 8 px thick).
    const block = cut((x, y) => x >= 62 && x < 70 && y >= 20 && y < 32);
    expect(
      trimCarried({ cuts: [block], renderMask, fixtures: [basin], detached, extra: 'thin' }).cuts[0],
    ).toBe(block);
  });

  it("'carried2' finds the loop without taking it off; its zone is the loop + 3 px, off the fixture + 3 px", () => {
    const original = cut((x, y) => loop(x, y) || joined(x, y));
    const { cuts, trimmed, found } = trimCarried({
      cuts: [original],
      renderMask,
      fixtures: [basin],
      detached,
      extra: 'thin',
      find: true,
    });
    expect(cuts[0]).toBe(original);
    expect(trimmed).toEqual([]);
    expect(found).toEqual([{ fixture: 0, at: expect.any(Array) }]);
    expect(found![0].at).toHaveLength(15);
    const zone = carriedZone(
      found!.map((p) => p.at),
      renderMask,
    );
    const { width } = renderMask;
    expect(zone[20 * width + 60]).toBe(1);
    expect(zone[20 * width + 57]).toBe(1); // 3 px left of the loop's top
    expect(zone[20 * width + 56]).toBe(0);
    // Nothing within 3 px of a render fixture, though the loop's end + 3 px reaches it.
    for (let i = 0; i < zone.length; i++) {
      if (!zone[i]) continue;
      const x = i % width,
        y = Math.floor(i / width);
      for (let dy = -3; dy <= 3; dy++)
        for (let dx = -3; dx <= 3; dx++) {
          const j = (y + dy) * width + x + dx;
          if (j >= 0 && j < zone.length) expect(renderMask.data[j]).not.toBe(FIXTURE_REGION);
        }
    }
    // No piece: nothing found.
    expect(
      trimCarried({ cuts: [cut(joined)], renderMask, fixtures: [basin], detached, extra: 'thin', find: true })
        .found,
    ).toBeUndefined();
  });

  it("with no detached piece 'thin' and 'all' leave the cut-out as it is", () => {
    const original = cut(joined);
    for (const extra of ['thin', 'all'] as const)
      expect(trimCarried({ cuts: [original], renderMask, fixtures: [basin], detached, extra }).cuts[0]).toBe(
        original,
      );
  });
});

describe('T2: a tap the model drew on a basin leaves its cut-out with its stem', () => {
  // A 200 × 120 result (rise: 4 px); the render's basin at x 80–120, y 60–100 (thin: 8 px).
  // The model drew its basin a little lower (from y 66), so a tap's stem shows between y 60 and 66.
  const W = 200,
    H = 120;
  const renderMask = maskOf(W, H, (x, y) => (x >= 80 && x < 120 && y >= 60 && y < 100 ? FIXTURE_REGION : 1));
  const basin = fact('basin', [80 / W, 60 / H, 120 / W, 100 / H]);
  const toilet = fact('toilet', [80 / W, 60 / H, 120 / W, 100 / H]);
  const modelBasin = (x: number, y: number) => x >= 80 && x < 120 && y >= 66 && y < 100;
  const cut = (extra: (x: number, y: number) => boolean): Cut => {
    const crop = { fixture: 0, left: 60, top: 10, width: 80, height: 100 };
    const alpha = new Uint8Array(crop.width * crop.height);
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++) {
        const px = crop.left + x,
          py = crop.top + y;
        if (modelBasin(px, py) || extra(px, py)) alpha[y * crop.width + x] = 255;
      }
    return { ...crop, alpha };
  };
  const held = (c: Cut, x: number, y: number) => c.alpha[(y - c.top) * c.width + x - c.left] >= 128;
  const limits = { rise: TAP_RISE, thin: TAP_THIN };

  it('takes out a short tap T1 leaves (rises 6 px) and its stem down to the model rim', () => {
    const tap = (x: number, y: number) => x >= 98 && x < 102 && y >= 54 && y < 66;
    const original = cut(tap);
    expect(trimProtrusions({ cuts: [original], renderMask, fixtures: [basin] }).trimmed).toEqual([]);
    const { cuts, trimmed } = trimBasinTaps({ cuts: [original], renderMask, fixtures: [basin], ...limits });
    expect(trimmed).toEqual([expect.objectContaining({ fixture: 0, width: 4, height: 6 })]);
    for (let y = 54; y < 66; y++) expect(held(cuts[0], 100, y)).toBe(false);
    // The model's basin stays.
    expect(held(cuts[0], 100, 66)).toBe(true);
    expect(held(cuts[0], 81, 99)).toBe(true);
  });

  it('keeps a wide bump, a piece under the rise and a tap on another kind of fixture', () => {
    const wide = (x: number, y: number) => x >= 85 && x < 115 && y >= 50 && y < 66;
    const low = (x: number, y: number) => x >= 98 && x < 102 && y >= 57 && y < 66;
    for (const extra of [wide, low]) {
      const original = cut(extra);
      const { cuts, trimmed } = trimBasinTaps({ cuts: [original], renderMask, fixtures: [basin], ...limits });
      expect(trimmed).toEqual([]);
      expect(cuts[0]).toBe(original);
    }
    const tap = cut((x, y) => x >= 98 && x < 102 && y >= 54 && y < 66);
    expect(trimBasinTaps({ cuts: [tap], renderMask, fixtures: [toilet], ...limits }).trimmed).toEqual([]);
  });
});

describe('P1: a ceramic the model drew as metal goes back as the render', () => {
  // A 496 × 336 capture (its input layout is the result's own grid); a basin at x 200–240, y 100–260.
  const W = 496,
    H = 336;
  const layout = fluxInputLayout(W, H);
  const inBasin = (x: number, y: number) => x >= 200 && x < 240 && y >= 100 && y < 260;
  const mask = maskOf(W, H, (x, y) => (inBasin(x, y) ? FIXTURE_REGION : 1));
  const basin = fact('basin', [200 / W, 100 / H, 240 / W, 260 / H]);
  const image = (value: (x: number, y: number) => number): Pixels => {
    const data = new Uint8ClampedArray(W * H * 4);
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++) {
        const v = value(x, y);
        data.set([v, v, v, 255], (y * W + x) * 4);
      }
    return { width: W, height: H, data };
  };
  // The render: a plain white basin on a grey wall.
  const capture = image((x, y) => (inBasin(x, y) ? 240 : 150));

  it('scores chrome bands only on a ceramic drawn as metal', () => {
    const chrome = image((x, y) => (inBasin(x, y) ? (Math.floor(x / 4) % 2 ? 230 : 60) : 150));
    const plain = image((x, y) => (inBasin(x, y) ? 235 : 150));
    const input = { colourMask: mask, capture, mask, layout, fixtures: [basin] };
    const metal = metalScores({ ...input, shown: chrome });
    expect(metal[0].bands).toBeGreaterThan(METAL_BANDS);
    expect(metal[0].ratio).toBeGreaterThan(METAL_RATIO);
    expect([...metalCeramics(metal)]).toEqual([0]);
    expect([...metalCeramics(metalScores({ ...input, shown: plain }))]).toEqual([]);
  });

  it('finds a white ceramic the model drew black, and not one it only shaded', () => {
    const input = { colourMask: mask, capture, mask, layout, fixtures: [basin] };
    const black = image((x, y) => (inBasin(x, y) ? 20 : 150));
    const shaded = image((x, y) => (inBasin(x, y) ? 140 : 150));
    expect([...recolouredCeramics({ ...input, raw: black })]).toEqual([0]);
    expect([...recolouredCeramics({ ...input, raw: shaded })]).toEqual([]);
    // A ceramic the design has dark (a black basin) is the model's to draw dark.
    const darkDesign = image((x, y) => (inBasin(x, y) ? 30 : 150));
    expect([...recolouredCeramics({ ...input, capture: darkDesign, raw: black })]).toEqual([]);
  });

  it("puts the render's pixels in the model's light at the fixture only", () => {
    // The model's light is 0.8 × the render's on the wall; what it drew in the basin is dark metal.
    const shown = image((x, y) => (inBasin(x, y) ? 70 : 132));
    const out = pasteRenderFixtures({
      shown,
      capture,
      mask,
      layout,
      fixtures: [basin],
      metal: new Set([0]),
      dx: 0,
      dy: 0,
    });
    const at = (x: number, y: number) => out.data[(y * W + x) * 4];
    // 150 → 132 in sRGB is about 0.78 × in linear light; the basin's 240 by the same gain.
    expect(at(220, 180)).toBeGreaterThan(205);
    expect(at(220, 180)).toBeLessThan(225);
    expect(at(100, 50)).toBe(132);
    // Nothing chosen: the picture stays.
    const none = pasteRenderFixtures({
      shown,
      capture,
      mask,
      layout,
      fixtures: [basin],
      metal: new Set(),
      dx: 0,
      dy: 0,
    });
    expect(none.data).toEqual(shown.data);
  });

  it('pastes the basins C2 put back with E12 (2-d, the app since step 126); old: the paste before', () => {
    // The model's light: the wall 132 (0.8 × in linear light) with a bluish cast; its own basin left a
    // bright strip 1–2 px right of the render's outline (x 240–241).
    const tinted = (v: (x: number, y: number) => number[]): Pixels => {
      const data = new Uint8ClampedArray(W * H * 4);
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) data.set([...v(x, y), 255], (y * W + x) * 4);
      return { width: W, height: H, data };
    };
    const shown = tinted((x, y) =>
      inBasin(x, y)
        ? [70, 70, 70]
        : x >= 240 && x < 242 && y >= 100 && y < 260
          ? [230, 230, 230]
          : [128, 132, 145],
    );
    const base = { shown, capture, mask, layout, fixtures: [basin], metal: new Set([0]), dx: 0, dy: 0 };
    const px = (p: Pixels, x: number, y: number) => [...p.data.slice((y * W + x) * 4, (y * W + x) * 4 + 3)];
    expect(PASTE_E12).toEqual({ edge: { reach: 4, diff: 12 }, light: { keep: 0.25 } });
    // A ceramic not put back by C2 (P1 / W1), or `old`: the paste before (one picture).
    const plain = pasteRenderFixtures(base);
    expect(pasteRenderFixtures({ ...base, reshaped: new Set() }).data).toEqual(plain.data);
    expect(pasteRenderFixtures({ ...base, reshaped: new Set([0]), old: true }).data).toEqual(plain.data);
    // Before: the strip stays, the basin takes the wall's blue.
    expect(px(plain, 240, 180)).toEqual([230, 230, 230]);
    const [r, , b] = px(plain, 220, 180);
    expect(b).toBeGreaterThan(r);
    // E12: one grey gain, a quarter of its change from 1 (E2): the basin stays near 240, grey; the strip
    // becomes the render's wall lit by that gain (E1); the wall beyond 4 px stays the model's.
    const e12 = pasteRenderFixtures({ ...base, reshaped: new Set([0]) });
    const [r2, g2, b2] = px(e12, 220, 180);
    expect(r2).toBe(g2);
    expect(g2).toBe(b2);
    expect(r2).toBeGreaterThan(px(plain, 220, 180)[1]);
    expect(r2).toBeLessThan(240);
    for (const x of [240, 241]) {
      const [r3, g3, b3] = px(e12, x, 180);
      expect(r3).toBe(g3);
      expect(g3).toBe(b3);
      expect(Math.abs(g3 - 150)).toBeLessThan(10);
    }
    expect(px(e12, 246, 180)).toEqual([128, 132, 145]);
  }, 30_000);

  it("pastes a basin the model's shift moved down to its last row with boxes 'b1' (step 179)", () => {
    const DY = 8;
    // The model's picture: its own basin (200, bluish) 8 px lower, on the wall 150.
    const shown = image((x, y) => (inBasin(x, y - DY) ? 200 : 150));
    const base = { capture, mask, layout, metal: new Set([0]), dx: 0, reshaped: new Set([0]) };
    const at = (p: Pixels, x: number, y: number) => p.data[(y * W + x) * 4];
    const moved = { ...base, shown, fixtures: [basin], dy: DY };
    const app = pasteRenderFixtures(moved),
      b1 = pasteRenderFixtures({ ...moved, boxes: 'b1' });
    // Without it the rows below the unmoved box (y 260-267) keep the model's basin, but for the edge band.
    expect(at(app, 220, 250)).toBe(240);
    expect(at(app, 220, 266)).toBe(200);
    for (let y = 100 + DY; y < 260 + DY; y++) expect(at(b1, 220, y)).toBe(240);
    // The wall under the basin, and every pixel the unmoved box holds, as before.
    expect(at(b1, 220, 260 + DY + 6)).toBe(150);
    for (let y = 0; y < 256; y++) for (let x = 0; x < W; x += 3) expect(at(b1, x, y)).toBe(at(app, x, y));
    // No shift: byte for byte the same.
    const still = { ...base, shown: image((x, y) => (inBasin(x, y) ? 200 : 150)), fixtures: [basin], dy: 0 };
    expect(pasteRenderFixtures({ ...still, boxes: 'b1' }).data).toEqual(pasteRenderFixtures(still).data);
  }, 30_000);

  it("leaves a pixel another fixture's box holds to that fixture with boxes 'b1'", () => {
    const DY = 8;
    // A toilet right under the basin (its box starts at the basin's last row): the basin's moved rows lie in
    // the toilet's box, so they stay the toilet's.
    const inToilet = (x: number, y: number) => x >= 190 && x < 250 && y >= 260 && y < 300;
    const both = maskOf(W, H, (x, y) => (inBasin(x, y) || inToilet(x, y) ? FIXTURE_REGION : 1));
    const toilet = fact('toilet', [190 / W, 260 / H, 250 / W, 300 / H]);
    const shown = image((x, y) => (inBasin(x, y - DY) ? 200 : inToilet(x, y - DY) ? 90 : 150));
    const input = {
      shown,
      capture,
      mask: both,
      layout,
      fixtures: [basin, toilet],
      metal: new Set([0]),
      dx: 0,
      dy: DY,
    };
    const b1 = pasteRenderFixtures({ ...input, boxes: 'b1' });
    for (let y = 260; y < 300 + DY; y++)
      for (let x = 190; x < 250; x++) {
        const i = (y * W + x) * 4;
        expect(b1.data[i]).toBe(shown.data[i]);
      }
  }, 30_000);

  it("fills the dark points along a pasted basin's underside only (PASTE_SPECK, 2-d, step 134)", () => {
    expect(PASTE_SPECK).toEqual({ drop: 6, grow: 2, row: 3, least: 300 });
    const outline = maskOf(W, H, (x, y) => (inBasin(x, y) ? 255 : 1));
    // After the paste: the basin 240, a light row 200 right under it (y 260) with one dark point at
    // x 220, and the same dark point inside the basin (y 200) and on the wall away from it.
    const dark = new Set(['220,260', '220,200', '100,50']);
    const shown = image((x, y) =>
      dark.has(`${x},${y}`) ? 120 : inBasin(x, y) ? 240 : y === 260 && x >= 190 && x < 250 ? 200 : 150,
    );
    // The paste before differed on the whole basin (the pixels E12 gave).
    const before = image((x, y) => (inBasin(x, y) ? 230 : shown.data[(y * W + x) * 4]));
    const out = fillPasteSpecks({ shown, before, outline });
    const at = (p: Pixels, x: number, y: number) => p.data[(y * W + x) * 4];
    expect(out.filled).toBe(1);
    expect(at(out.image, 220, 260)).toBe(200);
    expect(at(out.image, 220, 200)).toBe(120);
    expect(at(out.image, 100, 50)).toBe(120);
    for (let i = 0; i < W * H; i++)
      if (i !== 260 * W + 220) expect(out.image.data[i * 4]).toBe(shown.data[i * 4]);
    // A paste that changed fewer than `least` pixels, or none, is left alone.
    const small = image((x, y) =>
      x >= 200 && x < 210 && y >= 250 && y < 260 ? 230 : shown.data[(y * W + x) * 4],
    );
    expect(fillPasteSpecks({ shown, before: small, outline })).toEqual({ image: shown, filled: 0 });
    expect(fillPasteSpecks({ shown, before: shown, outline })).toEqual({ image: shown, filled: 0 });
  });
});

describe('the shapes notice', () => {
  const base = {
    products: [],
    colors: { status: 'corrected' as const, warnings: [] },
    showTiles: false,
    joints: 2,
    ceramics: 1,
  };
  it('says what P1 and T1 changed, after the colour, joints and ceramics lines', () => {
    const notices = fluxResultNotices({ ...base, corrected: true, shapes: { metal: 1, trimmed: 2 } });
    const keys = notices.infos.map((info) => info.key);
    expect(keys.indexOf('shapes')).toBe(keys.indexOf('ceramics') + 1);
    expect(notices.infos.find((info) => info.key === 'shapes')?.text).toBe(
      'AI가 금속 물건처럼 그린 도기 1개는 설계 그림의 도기로 되돌렸어요. 제품 위로 가늘게 솟은 것(AI가 지어낸 수전 등) 2개는 지우고 벽으로 되돌렸어요.',
    );
  });
  it('names the basins put back for their shape apart from metal (C2, F9; step 135)', () => {
    const text = (shapes: { metal: number; trimmed: number; reshaped?: number }) =>
      fluxResultNotices({ ...base, corrected: true, shapes }).infos.find((info) => info.key === 'shapes')
        ?.text;
    const METAL = 'AI가 금속 물건처럼 그린 도기 1개는 설계 그림의 도기로 되돌렸어요.';
    const SHAPE = (n: number) =>
      `AI가 설계와 다른 모양으로 그린 세면대 ${n}개는 설계 그림의 세면대로 되돌렸어요.`;
    const TRIM = '제품 위로 가늘게 솟은 것(AI가 지어낸 수전 등) 2개는 지우고 벽으로 되돌렸어요.';
    // Metal only (P1): `metal` counts it, `reshaped` none.
    expect(text({ metal: 1, trimmed: 0, reshaped: 0 })).toBe(METAL);
    // Shape only (C2 or F9): `metal` holds the reshaped basins too; no metal line.
    expect(text({ metal: 2, trimmed: 0, reshaped: 2 })).toBe(SHAPE(2));
    // Both, and the thin pieces: metal → shape → trimmed, in one notice.
    expect(text({ metal: 2, trimmed: 2, reshaped: 1 })).toBe(`${METAL} ${SHAPE(1)} ${TRIM}`);
    // Trimmed only.
    expect(text({ metal: 0, trimmed: 2, reshaped: 0 })).toBe(TRIM);
  });
  it('says nothing with the model picture shown or nothing changed', () => {
    for (const notices of [
      fluxResultNotices({ ...base, corrected: false, shapes: { metal: 1, trimmed: 0 } }),
      fluxResultNotices({ ...base, corrected: true, shapes: { metal: 0, trimmed: 0 } }),
      fluxResultNotices({ ...base, corrected: true }),
    ])
      expect(notices.infos.some((info) => info.key === 'shapes')).toBe(false);
  });
});
