import { describe, expect, it } from 'vitest';
import { outlineOf } from './basin-default-shapes/outline';
import { autoBasinShape, grade, isRound, m3BasinShape } from './basin-default-shapes/rule';

/** Item 11-2's M2 rule (docs/basin-default-shapes-20261205.md 3절), its table and the dev set's picks. */
describe('basin default shapes: M2 rule', () => {
  it('reads round from the kept form, else the installation default (round)', () => {
    expect(isRound(undefined, 'wall')).toBe(true);
    expect(isRound(undefined, 'floor')).toBe(true);
    expect(isRound('wall-rectangular', 'wall')).toBe(false);
    expect(isRound('pedestal-round', 'floor')).toBe(true);
  });

  it('follows the table', () => {
    expect(autoBasinShape('wall', [600, 130, 420])).toBe('vessel-round');
    expect(autoBasinShape('wall', [600, 130, 420], 'wall-rectangular')).toBe('vessel-rect');
    expect(autoBasinShape('suspended', [1054, 216, 609])).toBe('vessel-rect');
    expect(autoBasinShape('wall', [600, 280, 400])).toBeUndefined();
    expect(autoBasinShape('wall', [450, 400, 415])).toBe('semi-round');
    expect(autoBasinShape('wall', [450, 400, 415], 'wall-rectangular')).toBe('semi-square');
    expect(autoBasinShape('floor', [400, 850, 400])).toBe('column-round');
    expect(autoBasinShape('floor', [400, 850, 400], 'pedestal-rectangular')).toBe('column-rect');
    expect(autoBasinShape('embedded', [515, 810, 390])).toBe('pedestal-oval');
    expect(autoBasinShape('floor', [515, 810, 390], 'pedestal-rectangular')).toBe('pedestal-rect');
    expect(autoBasinShape('floor', [500, 500, 400])).toBeUndefined();
  });

  it('picks for the dev set what the plan wrote before any answer', () => {
    const dev: [string, 'wall' | 'floor', [number, number, number], string | undefined][] = [
      ['B1', 'wall', [600, 130, 420], 'vessel-round'],
      ['B11', 'wall', [1054, 216, 609], 'vessel-rect'],
      ['B12', 'wall', [600, 280, 400], undefined],
      ['B13', 'wall', [450, 380, 450], 'semi-round'],
      ['B14', 'wall', [450, 400, 415], 'semi-round'],
      ['B17', 'wall', [560, 370, 460], 'semi-round'],
      ['B18', 'wall', [520, 360, 455], 'semi-round'],
      ['B19', 'floor', [580, 800, 465], 'pedestal-oval'],
      ['B20', 'floor', [515, 810, 390], 'pedestal-oval'],
      ['B22', 'floor', [400, 850, 400], 'column-round'],
    ];
    for (const [id, installation, size, shape] of dev)
      expect(autoBasinShape(installation, size), id).toBe(shape);
  });
});

/** Step 97's M3 rule (7-3 절): the dev set's ten outline values give the dev shapes. */
describe('basin default shapes: M3 rule', () => {
  // [class, installation, size, top edge pieces, width at 75%, neck, width at 25%, shape]
  const dev: [string, 'wall' | 'floor', [number, number, number], number, number, number, number, string][] =
    [
      ['B1', 'wall', [600, 130, 420], 3, 1, 1, 1, 'vessel-rect'],
      ['B11', 'wall', [1054, 216, 609], 3, 1, 1, 1, 'counter-deck-right'],
      ['B12', 'wall', [600, 280, 400], 3, 1, 1, 1, 'wall-box-under'],
      ['B13', 'wall', [450, 380, 450], 5, 0.95, 1, 1, 'semi-round'],
      ['B14', 'wall', [450, 400, 415], 3, 0.89, 1, 1, 'semi-square'],
      ['B17', 'wall', [560, 370, 460], 4, 0.45, 1, 1, 'semi-skirt-round'],
      ['B18', 'wall', [520, 360, 455], 1, 0.67, 1, 1, 'semi-skirt-rect'],
      ['B19', 'floor', [580, 800, 465], 2, 1, 0.22, 0.63, 'pedestal-oval'],
      ['B20', 'floor', [515, 810, 390], 3, 1, 0.21, 0.96, 'pedestal-rect'],
      ['B22', 'floor', [400, 850, 400], 3, 1, 0.85, 1, 'column-rect'],
    ];
  it.each(dev)('%s', (_, installation, size, topSegments, w75, neck, w25, shape) => {
    const widthAt = (f: number) => (f === 0.75 ? w75 : f === 0.25 ? w25 : 1);
    expect(m3BasinShape(installation, size, { topSegments, widthAt, neck })).toBe(shape);
  });

  it('has no shape for a low floor basin', () => {
    expect(
      m3BasinShape('floor', [405, 540, 365], { topSegments: 5, widthAt: () => 1, neck: 1 }),
    ).toBeUndefined();
  });

  it('grades exact, same family and wrong', () => {
    expect(grade('vessel-rect', 'vessel-rect')).toBe('exact');
    expect(grade('vessel-oval', 'vessel-round')).toBe('family');
    expect(grade('wall-towelbar', 'wall-round')).toBe('family');
    expect(grade('wall-towelbar', 'vessel-rect')).toBe('wrong');
    expect(grade('cube', 'semi-square')).toBe('family');
    expect(grade('pedestal-oval', 'pedestal-round')).toBe('family');
    expect(grade('utility-sink', 'semi-skirt-round')).toBe('wrong');
  });
});

describe('basin default shapes: outline', () => {
  it('reads a square box as few top pieces and a full width', () => {
    const width = 100,
      height = 60,
      on = new Uint8Array(width * height);
    for (let y = 10; y < 50; y++) for (let x = 10; x < 90; x++) on[y * width + x] = 1;
    const o = outlineOf({ width, height, on });
    expect(o.topSegments).toBe(1);
    expect(o.widthAt(0.75)).toBe(1);
    expect(o.neck).toBe(1);
  });

  it('reads a half disc as many top pieces', () => {
    const width = 120,
      height = 70,
      on = new Uint8Array(width * height);
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        if ((x - 60) ** 2 + (y - 65) ** 2 <= 55 ** 2 && y <= 65) on[y * width + x] = 1;
    expect(outlineOf({ width, height, on }).topSegments).toBeGreaterThanOrEqual(4);
  });
});
