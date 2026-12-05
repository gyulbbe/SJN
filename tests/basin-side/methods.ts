/**
 * What the basin side-photo trial (docs/basin-side-20261204.md, backlog item 11) sends for a class, a
 * view and a method. Pure: no I/O.
 *
 * - C0G2: the app on main (its closest standard guide, its basin sentences, the photo's angle said).
 * - G2: the 11-07 trial's class guide with the same sentences (tests/sanitary-guides/prompts.ts).
 * - N1: G2's guide and text with no photo: the photo's role and angle sentences out, the material
 *   and colour said in words. The cause found on 11-07 is that the model turns to the photo's angle.
 * - N2: N1's answer as image 0 (already at the view) and the photo as image 1, for the look only:
 *   the model copies an earlier image's shape (11-07 고칠 점 trial).
 * - N3: no AI: the class guide drawn glazed (guide-variants.ts look), see ceramic.ts.
 * - N4: G2's guide and text with a square cut from the photo's surface instead of the whole photo:
 *   the colour and finish without a pose to copy.
 * - Item 7-a (docs/basin-hole-20261205.md), a side only: N1R is N1 sent again (a Cloudflare answer is
 *   not the same at the same seed); N1C1 is N1 without the hidden-part sentence (it names a drain
 *   hole); N1C2 says the inside is plain in its place (PLAIN_INSIDE). Both failed the blind check
 *   (step 120) and were never in the app; kept as the record of what was sent.
 *
 * Every change is found exactly once in the text (`once`) or the prompt is not made.
 */
import { photoAngleSentence } from '../../src/lib/direction-photo/prompt';
import { basinMaterialSentence, type BasinColour } from '../../src/lib/direction-photo/categories/basin';
import type { DirectionPhotoView } from '../../src/lib/direction-photo/contract';
import { once } from '../direction-photo-methods/methods';
import type { SanitaryClass } from '../sanitary-guides/classes';
import { PHOTO_FROM, promptFor } from '../sanitary-guides/prompts';

export const METHODS = ['C0G2', 'G2', 'N1', 'N2', 'N3', 'N4', 'N1R', 'N1C1', 'N1C2'] as const;
export type Method = (typeof METHODS)[number];

/** The app's sentence for one product photo (src/lib/direction-photo/prompt.ts photosSentence). */
export const PHOTO_SENTENCE =
  'Image 1 is a photo of the real product taken from another angle: use it only for the material, colour and small details, never for the shape, the camera angle or the position.';
export const SWATCH_SENTENCE =
  "Image 1 is a close-up of the real product's surface cut from its photo: use it only for the material, colour and finish; it shows no shape and no angle.";
const STUDIO = 'Turn image 0 into a photorealistic studio product photograph of that real washbasin:';
/** N1's sentence on a side (the trial's text as sent on 2026-12-04, held out 21). */
const SIDE_HIDDEN = 'In this view the drain hole in the bowl is not visible; do not draw it.';
/** Item 7-a's C2 sentence (step 120, rejected). */
export const PLAIN_INSIDE = 'The inside walls of the bowl are plain, smooth ceramic.';

/**
 * The colour as words and N1's sentence: the app's since 2026-12-04 (step 90 moved them there,
 * src/lib/direction-photo/categories/basin.ts), so the trial and the app say the same.
 */
export { colourWords } from '../../src/lib/direction-photo/categories/basin';
export const materialSentence = basinMaterialSentence;

const photoSentencesOut = (text: string, c: SanitaryClass, view: DirectionPhotoView) =>
  once(once(text, `${PHOTO_SENTENCE} `, ''), `${photoAngleSentence([PHOTO_FROM[c.id]], view)} `, '');

/** The prompt of a basin class's side or back for a method (N3 sends nothing). */
export function basinPrompt(
  c: SanitaryClass,
  view: DirectionPhotoView,
  method: Exclude<Method, 'N3'>,
  sizeMm: [number, number, number],
  colour: BasinColour,
): string {
  if (c.category !== 'basin' || view === 'front') throw new Error(`${c.id} ${view}: a basin's side or back`);
  if (method === 'C0G2' || method === 'G2') return promptFor(c, view, method, sizeMm);
  if (method === 'N1R') return basinPrompt(c, view, 'N1', sizeMm, colour);
  if (method === 'N1C1' || method === 'N1C2') {
    if (view !== 'left' && view !== 'right') throw new Error(`${c.id} ${view}: ${method} is for a side`);
    return once(
      basinPrompt(c, view, 'N1', sizeMm, colour),
      `${SIDE_HIDDEN} `,
      method === 'N1C1' ? '' : `${PLAIN_INSIDE} `,
    );
  }
  const g2 = promptFor(c, view, 'G2', sizeMm);
  if (method === 'N1')
    return once(photoSentencesOut(g2, c, view), STUDIO, `${materialSentence(colour)} ${STUDIO}`);
  if (method === 'N4')
    // The cut-out square takes the photo's place and its sentence; the angle sentence goes.
    return once(
      once(g2, `${photoAngleSentence([PHOTO_FROM[c.id]], view)} `, ''),
      PHOTO_SENTENCE,
      SWATCH_SENTENCE,
    );
  // N2: image 0 is N1's answer, a photo already at the view; image 1 the photo, for the look only.
  const first = g2.slice(0, g2.indexOf(' It fixes the exact shape'));
  return once(
    once(
      g2,
      first,
      first.replace('Image 0 is a plain grey 3D render of', 'Image 0 is a photo, at the view to make, of'),
    ),
    STUDIO,
    'Keep image 0 as it is and change only its material, colour and small details to those of that real washbasin, as a photorealistic studio product photograph:',
  );
}
