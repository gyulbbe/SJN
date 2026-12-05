import { describe, expect, it } from 'vitest';
import {
  BASIN_GUIDE_SHAPES,
  BASIN_STANDARD_FORMS,
  basinShapeHint,
  defaultBasinShape,
} from '../src/lib/direction-photo/basin-shape-names';
import { planDirections } from '../src/lib/direction-photo/plan';

/**
 * Item 11-2 A (the user's decision, 2026-12-05, docs/basin-default-shapes-20261205.md 9절): when the
 * direction-photo generator tells a basin that a guide shape makes its side·back photos closer.
 */
const made = (
  installation: 'floor' | 'wall' | 'embedded' | 'suspended',
  sizeMm?: readonly [number, number, number],
  category: 'basin' | 'toilet' | 'bath' = 'basin',
) => planDirections({ category, installation, symmetric: true, sizeMm }).made;

describe('basin shape hint', () => {
  it('shows for a basin with no shape kept: the default of its installation', () => {
    for (const installation of ['wall', 'suspended', 'floor', 'embedded'] as const) {
      const choice = defaultBasinShape(installation);
      expect(basinShapeHint({ category: 'basin', choice, made: made(installation, [520, 360, 455]) })).toBe(
        choice,
      );
    }
  });

  it('shows for each of the four standard forms, naming it', () => {
    for (const choice of BASIN_STANDARD_FORMS)
      expect(basinShapeHint({ category: 'basin', choice, made: made('wall', [520, 360, 455]) })).toBe(choice);
  });

  it('shows before a size is entered (a side photo is planned then)', () => {
    expect(made('wall')).toEqual(['정면', '왼쪽']);
    expect(basinShapeHint({ category: 'basin', choice: 'wall-round', made: made('wall') })).toBe(
      'wall-round',
    );
  });

  it('goes for each of the 23 guide shapes, and comes back with a standard form', () => {
    const plan = made('wall', [520, 360, 455]);
    for (const choice of BASIN_GUIDE_SHAPES)
      expect(basinShapeHint({ category: 'basin', choice, made: plan })).toBeUndefined();
    expect(basinShapeHint({ category: 'basin', choice: 'wall-round', made: plan })).toBe('wall-round');
  });

  it('does not show when only the front is made (a long wall basin)', () => {
    // 900 wide, 400 deep: at least 1.8 times as wide as deep, no sides; on the wall, no back.
    const plan = made('wall', [900, 200, 400]);
    expect(plan).toEqual(['정면']);
    expect(basinShapeHint({ category: 'basin', choice: 'wall-round', made: plan })).toBeUndefined();
  });

  it('shows for a long floor basin: no sides, but a back', () => {
    const plan = made('floor', [900, 850, 400]);
    expect(plan).toEqual(['정면', '뒤']);
    expect(basinShapeHint({ category: 'basin', choice: 'pedestal-round', made: plan })).toBe(
      'pedestal-round',
    );
  });

  it('does not show for another product, or with no choice', () => {
    expect(
      basinShapeHint({
        category: 'toilet',
        choice: 'wall-round',
        made: made('floor', [400, 750, 700], 'toilet'),
      }),
    ).toBeUndefined();
    expect(
      basinShapeHint({ category: 'bath', made: made('floor', [1500, 550, 750], 'bath') }),
    ).toBeUndefined();
    expect(basinShapeHint({ category: undefined, made: ['정면', '왼쪽'] })).toBeUndefined();
    expect(basinShapeHint({ category: 'basin', made: ['정면', '왼쪽'] })).toBeUndefined();
  });
});
