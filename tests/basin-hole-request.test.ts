import { describe, expect, it } from 'vitest';
import { basinRequestForm, type BasinGuideShape } from '../src/lib/direction-photo/basin-shape-names';
import { directionPhotoSpecSchema, type DirectionPhotoSpec } from '../src/lib/direction-photo/contract';
import { BASIN_PLAIN_INSIDE, buildDirectionPhotoPrompt } from '../src/lib/direction-photo/prompt';
import { basinPrompt } from './basin-side/methods';
import { CLASSES } from './sanitary-guides/classes';
import { viewsOf } from './sanitary-guides/prompts';

/**
 * Item 7-a (step 119, docs/basin-hole-20261205.md): the two trial sentences for a guide-shape basin's
 * side (C1: N1 without the hidden-part sentence; C2: "the inside is plain" in its place) are the same,
 * word for word, in the app's request text and in the trial tool that will send them. The app never
 * passes the trial (default off), so its N1 text is unchanged (tests/basin-n1-request.test.ts).
 */
const basins = CLASSES.filter((c) => c.category === 'basin');
const shapeOf = (id: string) => (CLASSES.find((c) => c.id === id)!.model as { shape: BasinGuideShape }).shape;
const appSpec = (
  id: string,
  view: DirectionPhotoSpec['direction'],
  colour: DirectionPhotoSpec['colour'],
): DirectionPhotoSpec => {
  const c = CLASSES.find((k) => k.id === id)!;
  const shape = shapeOf(id);
  return directionPhotoSpecSchema.parse({
    category: 'basin',
    form: basinRequestForm(shape),
    direction: view,
    installation: c.installation,
    sizeMm: c.sizeMm,
    shape,
    colour,
  });
};
const SIDE_HIDDEN = 'In this view the drain hole in the bowl is not visible; do not draw it.';

describe('item 7-a trial sentences (C1, C2)', () => {
  it('are the trial tool’s text, word for word, on every basin class’s side and colour', () => {
    let checked = 0;
    for (const c of basins)
      for (const view of viewsOf(c).filter((v) => v === 'left' || v === 'right'))
        for (const colour of ['white', 'black', 'ivory'] as const) {
          const spec = appSpec(c.id, view, colour);
          const n1 = buildDirectionPhotoPrompt(spec, 0);
          const c1 = buildDirectionPhotoPrompt(spec, 0, undefined, 'C1');
          const c2 = buildDirectionPhotoPrompt(spec, 0, undefined, 'C2');
          expect(c1, `${c.id} ${view} ${colour} C1`).toBe(basinPrompt(c, view, 'N1C1', c.sizeMm, colour));
          expect(c2, `${c.id} ${view} ${colour} C2`).toBe(basinPrompt(c, view, 'N1C2', c.sizeMm, colour));
          // N1R is N1 sent again.
          expect(basinPrompt(c, view, 'N1R', c.sizeMm, colour)).toBe(n1);
          // Only the hidden-part sentence changes; no word for a hole is left.
          expect(n1).toContain(SIDE_HIDDEN);
          expect(c1).toBe(n1.replace(`${SIDE_HIDDEN} `, ''));
          expect(c2).toBe(n1.replace(SIDE_HIDDEN, BASIN_PLAIN_INSIDE));
          for (const text of [c1, c2]) expect(text).not.toMatch(/hole|drain|overflow|tap/i);
          checked++;
        }
    expect(checked).toBeGreaterThanOrEqual(26 * 3);
  });

  it('leaves the back and the photo requests alone', () => {
    const back = appSpec('B19', 'back', 'white');
    expect(buildDirectionPhotoPrompt(back, 0, undefined, 'C2')).toBe(buildDirectionPhotoPrompt(back, 0));
    const photo = directionPhotoSpecSchema.parse({
      category: 'basin',
      form: 'wall-rectangular',
      direction: 'left',
      installation: 'wall',
      sizeMm: [600, 130, 420],
    });
    expect(buildDirectionPhotoPrompt(photo, 1)).toContain(SIDE_HIDDEN);
    expect(() => buildDirectionPhotoPrompt(photo, 1, undefined, 'C1')).toThrow();
    const c = CLASSES.find((k) => k.id === 'B19')!;
    expect(() => basinPrompt(c, 'back', 'N1C1', c.sizeMm, 'white')).toThrow();
  });
});
