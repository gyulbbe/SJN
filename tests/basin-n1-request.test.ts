import { describe, expect, it } from 'vitest';
import {
  BASIN_COLOURS,
  BASIN_SHAPE_NOUNS,
  colourWords,
  medianOpaqueColour,
} from '../src/lib/direction-photo/categories/basin';
import { basinRequestForm, type BasinGuideShape } from '../src/lib/direction-photo/basin-shape-names';
import {
  directionPhotoSpecSchema,
  photoFree,
  type DirectionPhotoSpec,
} from '../src/lib/direction-photo/contract';
import { buildDirectionPhotoPrompt } from '../src/lib/direction-photo/prompt';
import { basinPrompt } from './basin-side/methods';
import { B2_NOUNS } from './direction-photo-methods/methods';
import { CLASSES } from './sanitary-guides/classes';
import { NOUNS, viewsOf } from './sanitary-guides/prompts';

/**
 * N1 in the app (item 11, step 90, docs/basin-side-20261204.md 6절): a basin's side or back from a
 * guide shape is asked with the guide alone and the colour in words. The server's text is the one
 * the trial checked (16 of 21 held out), for every basin class and view the app makes.
 */
const basins = CLASSES.filter((c) => c.category === 'basin');
const shapeOf = (id: string) => (CLASSES.find((c) => c.id === id)!.model as { shape: BasinGuideShape }).shape;
const appSpec = (
  id: string,
  view: DirectionPhotoSpec['direction'],
  colour: DirectionPhotoSpec['colour'],
  sizeMm: [number, number, number],
): DirectionPhotoSpec => {
  const c = CLASSES.find((k) => k.id === id)!;
  const shape = shapeOf(id);
  return directionPhotoSpecSchema.parse({
    category: 'basin',
    form: basinRequestForm(shape),
    direction: view,
    installation: c.installation,
    sizeMm,
    shape,
    colour,
  });
};

describe('N1 request text', () => {
  it('is the trial’s N1, word for word, for every basin class, side and back, and colour', () => {
    let checked = 0;
    for (const c of basins)
      for (const view of viewsOf(c).filter((v) => v !== 'front'))
        for (const colour of ['white', 'black', 'ivory', 'light blue'] as const) {
          const spec = appSpec(c.id, view, colour, c.sizeMm);
          expect(buildDirectionPhotoPrompt(spec, 0), `${c.id} ${view} ${colour}`).toBe(
            basinPrompt(c, view, 'N1', c.sizeMm, colour),
          );
          checked++;
        }
    // Every side and back the app makes of the 26 classes, four colours each.
    expect(checked).toBeGreaterThanOrEqual(26 * 4);
  });

  it('says no photo, the colour once and the shape, and keeps the side and back sentences', () => {
    const text = buildDirectionPhotoPrompt(appSpec('B19', 'back', 'white', [580, 800, 465]), 0);
    expect(text).not.toMatch(/image 1|Image 1|images 1/);
    expect(text).toContain('The washbasin is glazed white ceramic with a smooth glossy finish');
    expect(text).toContain(BASIN_SHAPE_NOUNS['pedestal-oval']);
    expect(text).toContain('orthographic back elevation');
    expect(text).toContain('580 × 800 × 465 mm');
  });

  it('uses the trial’s nouns for the 23 shapes', () => {
    for (const [shape, noun] of Object.entries(BASIN_SHAPE_NOUNS))
      expect(noun).toBe(
        (B2_NOUNS as Record<string, string>)[shape] ?? (NOUNS as Record<string, string>)[shape],
      );
  });

  it('puts an earlier candidate right after the guide, as image 1, with no photo words', () => {
    const text = buildDirectionPhotoPrompt(appSpec('B1', 'left', 'black', [600, 130, 420]), 0, {
      fixes: ['colour', 'background', 'extras'],
      text: '배수구 빼 주세요',
    });
    expect(text).toContain('Image 1 is an earlier attempt at this photo');
    expect(text).toContain('use the colour and material said above');
    expect(text).not.toContain('product photos');
    expect(text).not.toContain('in the photos');
  });
});

describe('N1 request facts', () => {
  const base = { category: 'basin', form: 'wall-rectangular', installation: 'wall', sizeMm: [600, 130, 420] };
  it('takes a shape and a colour together, on a basin’s side or back, with no photo angles', () => {
    expect(
      directionPhotoSpecSchema.safeParse({
        ...base,
        direction: 'left',
        shape: 'vessel-rect',
        colour: 'black',
      }).success,
    ).toBe(true);
    for (const wrong of [
      { direction: 'left', shape: 'vessel-rect' },
      { direction: 'left', colour: 'black' },
      { direction: 'front', shape: 'vessel-rect', colour: 'black' },
      { direction: 'left', shape: 'vessel-rect', colour: 'black', photoAngles: ['front-left'] },
      { direction: 'left', shape: 'vessel-triangle', colour: 'black' },
      { direction: 'left', shape: 'vessel-rect', colour: 'gold' },
    ])
      expect(directionPhotoSpecSchema.safeParse({ ...base, ...wrong }).success, JSON.stringify(wrong)).toBe(
        false,
      );
    expect(
      directionPhotoSpecSchema.safeParse({
        category: 'toilet',
        form: 'one-piece',
        lid: 'closed',
        direction: 'left',
        installation: 'floor',
        sizeMm: [370, 660, 640],
        photoAngles: ['front'],
        shape: 'vessel-rect',
        colour: 'white',
      }).success,
    ).toBe(false);
  });

  it('keeps every other request as before: photos and the standard text', () => {
    const before = { ...base, direction: 'left', photoAngles: ['front-left'] } as DirectionPhotoSpec;
    expect(photoFree(before)).toBe(false);
    expect(() => buildDirectionPhotoPrompt(before, 0)).toThrow();
    expect(buildDirectionPhotoPrompt(before, 1)).toContain('Image 1 is a photo of the real product');
    const n1 = { ...base, direction: 'left', shape: 'vessel-rect', colour: 'black' } as DirectionPhotoSpec;
    expect(photoFree(n1)).toBe(true);
    expect(() => buildDirectionPhotoPrompt(n1, 1)).toThrow();
  });
});

describe('the colour from the cut-out', () => {
  it('is the median of the opaque pixels, named as the trial names it', () => {
    const rgba = new Uint8Array([
      ...[20, 20, 22, 255],
      ...[30, 30, 32, 255],
      ...[250, 250, 250, 0],
      ...[40, 40, 41, 251],
      ...[255, 0, 0, 100],
    ]);
    expect(medianOpaqueColour(rgba)).toEqual([30, 30, 32]);
    expect(medianOpaqueColour(new Uint8Array([1, 2, 3, 0]))).toBeUndefined();
    expect(colourWords([30, 30, 32])).toBe('black');
    for (const colour of [
      [235, 235, 232],
      [100, 100, 100],
      [238, 228, 205],
      [40, 60, 150],
      [200, 80, 90],
      [20, 90, 30],
    ] as const)
      expect(BASIN_COLOURS).toContain(colourWords(colour));
  });
});
