import { describe, expect, it } from 'vitest';
import { autoBasinShape, isRound } from './basin-default-shapes/rule';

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
