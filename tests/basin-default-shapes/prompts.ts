/**
 * Item 11-2's three texts (docs/basin-default-shapes-20261205.md 3절), from the app's own prompt
 * builder so the trial says what the app would. Pure.
 *
 * - C0G2: the app today for a basin with no shape: its standard form's guide, the photo, the photo's
 *   angle (the 11번 trial's PHOTO_FROM).
 * - M1: the same guide with no photo: the photo's sentence out and the colour said before the studio
 *   sentence, as the app's N1 does for a guide shape (prompt.ts basinGuideShapePrompt), the standard
 *   form's own noun kept.
 * - M2: the app's N1 text for the guide shape the rule picked (rule.ts autoBasinShape).
 */
import {
  basinRequestForm,
  type BasinGuideShape,
  type BasinStandardForm,
} from '../../src/lib/direction-photo/basin-shape-names';
import { basinMaterialSentence, type BasinColour } from '../../src/lib/direction-photo/categories/basin';
import {
  directionPhotoSpecSchema,
  type DirectionPhotoPhotoAngle,
  type DirectionPhotoSpec,
  type DirectionPhotoView,
} from '../../src/lib/direction-photo/contract';
import { buildDirectionPhotoPrompt } from '../../src/lib/direction-photo/prompt';
import { PHOTO_SENTENCE } from '../basin-side/methods';
import type { Installation } from './rule';

const STUDIO = 'Turn image 0 into a photorealistic studio product photograph of that real washbasin:';
function once(text: string, from: string, to: string) {
  if (text.split(from).length !== 2) throw new Error(`not found exactly once: ${from.slice(0, 60)}`);
  return text.replace(from, () => to);
}

export type Basin = {
  view: Exclude<DirectionPhotoView, 'front'>;
  installation: Installation;
  sizeMm: [number, number, number];
  form: BasinStandardForm;
};
const spec = (b: Basin, extra: Partial<DirectionPhotoSpec> = {}): DirectionPhotoSpec =>
  directionPhotoSpecSchema.parse({
    category: 'basin',
    form: b.form,
    direction: b.view,
    installation: b.installation,
    sizeMm: b.sizeMm.map(Math.round),
    ...extra,
  });

export const c0g2Prompt = (b: Basin, photoFrom: DirectionPhotoPhotoAngle) =>
  buildDirectionPhotoPrompt(spec(b, { photoAngles: [photoFrom] }), 1);

export const m1Prompt = (b: Basin, colour: BasinColour) =>
  once(
    once(buildDirectionPhotoPrompt(spec(b), 1), `${PHOTO_SENTENCE} `, ''),
    STUDIO,
    `${basinMaterialSentence(colour)} ${STUDIO}`,
  );

export const m2Prompt = (b: Basin, shape: BasinGuideShape, colour: BasinColour) =>
  buildDirectionPhotoPrompt(spec({ ...b, form: basinRequestForm(shape) }, { shape, colour }), 0);
