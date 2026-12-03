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
 *
 * Every change is found exactly once in the text (`once`) or the prompt is not made.
 */
import { photoAngleSentence } from '../../src/lib/direction-photo/prompt';
import type { DirectionPhotoView } from '../../src/lib/direction-photo/contract';
import { once } from '../direction-photo-methods/methods';
import type { SanitaryClass } from '../sanitary-guides/classes';
import { PHOTO_FROM, promptFor } from '../sanitary-guides/prompts';

export const METHODS = ['C0G2', 'G2', 'N1', 'N2', 'N3', 'N4'] as const;
export type Method = (typeof METHODS)[number];

/** The app's sentence for one product photo (src/lib/direction-photo/prompt.ts photosSentence). */
export const PHOTO_SENTENCE =
  'Image 1 is a photo of the real product taken from another angle: use it only for the material, colour and small details, never for the shape, the camera angle or the position.';
export const SWATCH_SENTENCE =
  "Image 1 is a close-up of the real product's surface cut from its photo: use it only for the material, colour and finish; it shows no shape and no angle.";
const STUDIO = 'Turn image 0 into a photorealistic studio product photograph of that real washbasin:';

type Rgb = [number, number, number];
/**
 * A colour as words, from the product's median sRGB (0–255): neutral by lightness, else a hue name.
 * Light warm near-neutrals are "ivory" (the site's beige basins).
 */
export function colourWords([r, g, b]: Rgb): string {
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  const light = (max + min) / 2 / 255,
    chroma = (max - min) / 255;
  if (chroma < 0.06)
    return light >= 0.7 ? 'white' : light >= 0.5 ? 'light grey' : light >= 0.25 ? 'grey' : 'black';
  const d = max - min;
  const sector = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const hue = sector * 60;
  if (light >= 0.7 && chroma < 0.16 && hue < 70) return 'ivory';
  const name =
    hue < 15 || hue >= 345
      ? 'red'
      : hue < 45
        ? 'orange-brown'
        : hue < 70
          ? 'beige'
          : hue < 160
            ? 'green'
            : hue < 200
              ? 'teal'
              : hue < 260
                ? 'blue'
                : hue < 300
                  ? 'purple'
                  : 'pink';
  return `${light >= 0.65 ? 'light ' : light < 0.35 ? 'dark ' : ''}${name}`;
}

/** N1's sentence: what the photo would have given, in words. */
export const materialSentence = (colour: string) =>
  `The washbasin is glazed ${colour} ceramic with a smooth glossy finish, like a new sanitary-ware product.`;

const photoSentencesOut = (text: string, c: SanitaryClass, view: DirectionPhotoView) =>
  once(once(text, `${PHOTO_SENTENCE} `, ''), `${photoAngleSentence([PHOTO_FROM[c.id]], view)} `, '');

/** The prompt of a basin class's side or back for a method (N3 sends nothing). */
export function basinPrompt(
  c: SanitaryClass,
  view: DirectionPhotoView,
  method: Exclude<Method, 'N3'>,
  sizeMm: [number, number, number],
  colour: string,
): string {
  if (c.category !== 'basin' || view === 'front') throw new Error(`${c.id} ${view}: a basin's side or back`);
  if (method === 'C0G2' || method === 'G2') return promptFor(c, view, method, sizeMm);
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
