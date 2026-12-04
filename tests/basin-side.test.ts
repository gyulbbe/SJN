import { describe, expect, it } from 'vitest';
import {
  basinPrompt,
  colourWords,
  PHOTO_SENTENCE,
  SWATCH_SENTENCE,
  materialSentence,
} from './basin-side/methods';
import { balancedOrders, BASINS, BLIND, DEV, holdout, isLong, sideViews } from './basin-side/sets';
import { largestOpaqueSquare } from './basin-side/swatch';
import { moveRound, MOVED_TO } from './basin-side/ledger';
import { budgetCheck, counted, DAILY } from './export-photoreal/budget';
import { CLASSES } from './sanitary-guides/classes';
import { promptFor } from './sanitary-guides/prompts';

const cls = (id: string) => CLASSES.find((c) => c.id === id)!;

describe('basin side-photo trial sets', () => {
  it('leaves the long basins out and keeps only the views the app makes', () => {
    expect(BASINS.map((c) => c.id)).not.toContain('B9');
    expect(BASINS.map((c) => c.id)).not.toContain('B10');
    expect(isLong(cls('B6'))).toBe(false);
    for (const p of DEV) expect(sideViews(cls(p.id))).toContain(p.view);
    expect(DEV).toHaveLength(14);
  });

  it('holds the views Cloudflare G2 got wrong on 11-07, and the blind views are dev views', () => {
    const keys = DEV.map((p) => `${p.id}:${p.view}`);
    for (const k of ['B11:right', 'B12:left', 'B17:left', 'B18:left', 'B19:back']) expect(keys).toContain(k);
    for (const p of BLIND) expect(keys).toContain(`${p.id}:${p.view}`);
    expect(BLIND.length * 4).toBeLessThanOrEqual(24);
  });

  it('holds out only another series', () => {
    const places = holdout({
      B17: { other: {} },
      B18: { other: {}, otherNote: '같은 시리즈' },
      B9: { other: {} },
    });
    expect(places).toEqual([{ id: 'B17', view: 'left' }]);
  });
});

describe('basin side-photo trial prompts', () => {
  const b17 = cls('B17');
  const size: [number, number, number] = [560, 370, 460];

  it('keeps the baselines as the sanitary-ware trial sends them', () => {
    expect(basinPrompt(b17, 'left', 'G2', size, 'white')).toBe(promptFor(b17, 'left', 'G2', size));
    expect(basinPrompt(b17, 'left', 'C0G2', size, 'white')).toBe(promptFor(b17, 'left', 'C0G2', size));
  });

  it('N1 says no photo and puts the colour in words', () => {
    const text = basinPrompt(b17, 'left', 'N1', size, 'ivory');
    expect(text).not.toMatch(/Image 1|image 1/);
    expect(text).toContain(materialSentence('ivory'));
    expect(text).toContain('orthographic side elevation');
  });

  it('N2 calls image 0 a photo at the view and keeps the photo for the look', () => {
    const text = basinPrompt(b17, 'left', 'N2', size, 'white');
    expect(text.startsWith('Image 0 is a photo, at the view to make, of a wide wall-hung washbasin')).toBe(
      true,
    );
    expect(text).toContain(PHOTO_SENTENCE);
    expect(text).toContain('Keep image 0 as it is and change only its material, colour and small details');
    expect(text).not.toContain('Turn image 0 into');
  });

  it('N4 sends a surface square, not the photo, and no angle', () => {
    const text = basinPrompt(b17, 'left', 'N4', size, 'white');
    expect(text).toContain(SWATCH_SENTENCE);
    expect(text).not.toContain(PHOTO_SENTENCE);
    expect(text).not.toContain('was taken from');
  });

  it('is only for a basin side or back', () => {
    expect(() => basinPrompt(b17, 'front', 'N1', size, 'white')).toThrow();
    expect(() => basinPrompt(cls('T1'), 'left', 'N1', size, 'white')).toThrow();
  });
});

describe("item 11's own Cloudflare ledger (step 85)", () => {
  const at = '2026-12-04T07:00:00.000Z';
  const sent = (neurons: number, round = 'r', when = at) => ({
    at: when,
    model: 'x',
    neurons,
    round,
    status: 200,
  });

  it('has no trial total but shares the day with the export-photoreal ledger', () => {
    // 60 rows of 100 (corrected 170) already passed the export-photoreal total (90% of 10,000).
    const exportRows = Array.from({ length: 60 }, () => sent(100, 'r', '2026-11-20T00:00:00.000Z'));
    const own = Array.from({ length: 20 }, () => sent(100, 'basin-side'));
    const ownLimits = { budget: Infinity, daily: DAILY };
    expect(budgetCheck(exportRows, { at, model: 'x', cost: 100 }).ok).toBe(false);
    expect(budgetCheck(own, { at, model: 'x', cost: 100 }, new Set(), ownLimits, exportRows).ok).toBe(true);
    // Today: 30 rows here + 20 there = 50 × 170 = 8,500; one more (8,670) passes, four more do not.
    const today = Array.from({ length: 30 }, () => sent(100));
    expect(budgetCheck(own, { at, model: 'x', cost: 100 }, new Set(), ownLimits, today).ok).toBe(true);
    expect(budgetCheck(own, { at, model: 'x', cost: 400 }, new Set(), ownLimits, today)).toEqual({
      ok: false,
      reason: '2026-12-04 9180 (corrected ×1.7) > 9000',
    });
    // The other side sees the same day: the export-photoreal ledger counts item 11's rows today.
    expect(
      budgetCheck(today, { at, model: 'x', cost: 400 }, new Set(), { budget: Infinity, daily: DAILY }, own)
        .ok,
    ).toBe(false);
  });

  it('moves step 84 rows once, keeps and marks the originals, and counts them once', () => {
    const rows = [
      sent(100, 'other'),
      sent(96, 'basin-side'),
      { ...sent(0, 'basin-side'), status: 'refused' },
    ];
    const { kept, moved } = moveRound(rows, 'basin-side');
    expect(kept).toHaveLength(3);
    expect(kept.map((row) => (row as { movedTo?: string }).movedTo)).toEqual([
      undefined,
      MOVED_TO,
      undefined,
    ]);
    expect(moved).toEqual([{ ...sent(96, 'basin-side'), movedFrom: 'export-photoreal' }]);
    expect(moveRound(kept, 'basin-side').moved).toEqual([]);
    // Counted once for the day: the marked original is skipped, the copy counts.
    expect(kept.filter(counted)).toHaveLength(1);
    const day = (own: typeof rows, other: typeof rows, cost: number) =>
      budgetCheck(own, { at, model: 'x', cost }, new Set(), { budget: Infinity, daily: DAILY }, other).ok;
    // 96 × 1.7 = 163.2 and 100 × 1.7 = 170: 9,000 − 333.2 left, i.e. a cost up to 5,098 price-list.
    expect(day(moved, kept, 5098)).toBe(true);
    expect(day(moved, kept, 5099)).toBe(false);
  });
});

describe('basin side-photo trial helpers', () => {
  it('orders three answers on 21 sheets with every method in every position 7 times', () => {
    let seed = 7;
    const rand = () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;
    const orders = balancedOrders(21, ['G2', 'N1', 'N3'], rand);
    expect(orders).toHaveLength(21);
    for (const order of orders) expect([...order].sort()).toEqual(['G2', 'N1', 'N3']);
    for (const m of ['G2', 'N1', 'N3'])
      for (let pos = 0; pos < 3; pos++) expect(orders.filter((o) => o[pos] === m)).toHaveLength(7);
    expect(new Set(orders.map((o) => o.join())).size).toBe(6);
    expect(() => balancedOrders(20, ['G2', 'N1', 'N3'], rand)).toThrow();
  });

  it('names colours', () => {
    expect(colourWords([235, 235, 232])).toBe('white');
    expect(colourWords([30, 30, 32])).toBe('black');
    expect(colourWords([100, 100, 100])).toBe('grey');
    expect(colourWords([238, 228, 205])).toBe('ivory');
    expect(colourWords([40, 60, 150])).toBe('blue');
  });

  it('finds the largest opaque square', () => {
    const w = 10,
      h = 8,
      alpha = new Uint8Array(w * h);
    for (let y = 2; y < 7; y++) for (let x = 3; x < 9; x++) alpha[y * w + x] = 255;
    expect(largestOpaqueSquare(alpha, w, h)).toEqual({ x: 3, y: 2, size: 5 });
  });
});
