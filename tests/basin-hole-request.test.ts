import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { basinRequestForm, type BasinGuideShape } from '../src/lib/direction-photo/basin-shape-names';
import { directionPhotoSpecSchema, type DirectionPhotoSpec } from '../src/lib/direction-photo/contract';
import { buildDirectionPhotoPrompt } from '../src/lib/direction-photo/prompt';
import { basinPrompt, PLAIN_INSIDE } from './basin-side/methods';
import { CLASSES } from './sanitary-guides/classes';
import { viewsOf } from './sanitary-guides/prompts';

/**
 * Item 7-a (steps 119–121, docs/basin-hole-20261205.md): the trial sentences C1 (N1 without the
 * hidden-part sentence) and C2 ("the inside is plain" in its place) failed the blind check (step 120) and
 * were taken out of the app (step 121). The app's guide-shape basin side and back text is again the text
 * before step 119, letter for letter (the hash below, made from main 36ec338); the trial tool keeps
 * N1R / N1C1 / N1C2 as the record of what was sent.
 */
const basins = CLASSES.filter((c) => c.category === 'basin');
const COLOURS = ['white', 'black', 'ivory'] as const;
const appSpec = (
  c: (typeof CLASSES)[number],
  view: DirectionPhotoSpec['direction'],
  colour: DirectionPhotoSpec['colour'],
): DirectionPhotoSpec => {
  const shape = (c.model as { shape: BasinGuideShape }).shape;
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
/** sha256 over every basin class's side and back × white, black, ivory, each text + '\n' (main 36ec338). */
const BEFORE_119 = '2abc5d6c65648cd0f4cc3df51bb72c32abc5578e8d89dc0aa104b464d2461208';

describe('item 7-a closed: the app request text', () => {
  it('is the text before step 119, letter for letter, on every basin class’s side and back', () => {
    const hash = createHash('sha256');
    let n = 0;
    for (const c of basins)
      for (const view of viewsOf(c).filter((v) => v !== 'front'))
        for (const colour of COLOURS) {
          const text = buildDirectionPhotoPrompt(appSpec(c, view, colour), 0);
          expect(text, `${c.id} ${view} ${colour}`).toBe(basinPrompt(c, view, 'N1', c.sizeMm, colour));
          if (view !== 'back') expect(text).toContain(SIDE_HIDDEN);
          hash.update(text + '\n');
          n++;
        }
    expect(n).toBe(108);
    expect(hash.digest('hex')).toBe(BEFORE_119);
  });

  it('takes no trial argument', () => {
    expect(buildDirectionPhotoPrompt.length).toBeLessThanOrEqual(3);
  });
});

describe('item 7-a trial tool (record of step 120)', () => {
  it('keeps N1R = N1 and C1 / C2 as only the hidden-part sentence changed', () => {
    let checked = 0;
    for (const c of basins)
      for (const view of viewsOf(c).filter((v) => v === 'left' || v === 'right'))
        for (const colour of COLOURS) {
          const n1 = basinPrompt(c, view, 'N1', c.sizeMm, colour);
          expect(basinPrompt(c, view, 'N1R', c.sizeMm, colour)).toBe(n1);
          expect(basinPrompt(c, view, 'N1C1', c.sizeMm, colour)).toBe(n1.replace(`${SIDE_HIDDEN} `, ''));
          expect(basinPrompt(c, view, 'N1C2', c.sizeMm, colour)).toBe(n1.replace(SIDE_HIDDEN, PLAIN_INSIDE));
          checked++;
        }
    expect(checked).toBeGreaterThanOrEqual(26 * 3);
    const c = CLASSES.find((k) => k.id === 'B19')!;
    expect(() => basinPrompt(c, 'back', 'N1C1', c.sizeMm, 'white')).toThrow();
  });
});
