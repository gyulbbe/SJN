import { productFrontSentence, productNoun } from '../product-photo-prompt';
import {
  DIRECTION_PHOTO_FIXES,
  photoFree,
  standsOnFloor,
  tidyFeedbackText,
  type DirectionPhotoFeedback,
  type DirectionPhotoFix,
  type DirectionPhotoForm,
  type DirectionPhotoPhotoAngle,
  type DirectionPhotoSpec,
  type DirectionPhotoView,
} from './contract';
import {
  TOILET_SIDE_ELEVATION,
  toiletColorSentence,
  toiletFrontSentence,
  toiletHiddenParts,
  toiletInImageZero,
  toiletSideSentence,
  toiletViewSentence,
} from './categories/toilet';
import { BASIN_SHAPE_NOUNS, basinMaterialSentence } from './categories/basin';

/**
 * "AI로 방향 사진 만들기": the material form makes the 정면·왼쪽·오른쪽·뒤 photos of a product with
 * FLUX.2 klein 4B. Image 0 is a plain grey 3D render of the product's kind at the registered size,
 * seen from that direction (the guide, src/lib/direction-photo/guide-render.ts); images 1–3 are the
 * person's photos of the real product, on white. A photo and a sentence alone did not turn the
 * product sideways in the 2026-10-13 trial (all three models drew the long side when asked for the
 * end); a guide in image 0 fixed the angle in 8 of 8 answers (docs/direction-photo-results-20261013.md).
 *
 * What travels is a few enums and three numbers (contract.ts); the server writes every
 * sentence here, a toilet's from its own module (categories/toilet.ts). Same spec, same text.
 */

/** The product as image 0 shows it, with its article (a toilet's from its body and lid). */
const FORM_NOUNS: Record<Exclude<DirectionPhotoForm, 'two-piece' | 'one-piece' | 'tankless'>, string> = {
  'oval-freestanding': 'an oval freestanding bathtub with rounded ends',
  rectangular: 'a rectangular built-in bathtub',
  'wall-round': 'a wall-hung washbasin with a round bowl',
  'wall-rectangular': 'a wall-hung washbasin with a rectangular bowl',
  'pedestal-round': 'a pedestal washbasin with a round bowl',
  'pedestal-rectangular': 'a pedestal washbasin with a rectangular bowl',
};

function productInImageZero(spec: DirectionPhotoSpec): string {
  return spec.category === 'toilet'
    ? toiletInImageZero(spec)
    : FORM_NOUNS[spec.form as keyof typeof FORM_NOUNS];
}

/** Where a photo was taken from, in the camera's words. */
const PHOTO_WHERE: Record<DirectionPhotoPhotoAngle, string> = {
  unknown: 'another angle',
  front: 'straight in front of the product',
  'front-right': 'the front right of the product, from above',
  'front-left': 'the front left of the product, from above',
  right: "the product's right side",
  left: "the product's left side",
};
/** The view a photo was taken from, when it is one the app makes. */
const PHOTO_VIEW: Partial<Record<DirectionPhotoPhotoAngle, DirectionPhotoView>> = {
  front: 'front',
  right: 'right',
  left: 'left',
};
const imageList = (indexes: number[]) => {
  const names = indexes.map((index) => `image ${index + 1}`);
  return names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
};
/**
 * Where the photos were taken from, and that their angle is not the one to make. With a guide shaped
 * like the product the model copied the photo's angle in 10 of 12 answers; this sentence, after the
 * photos', brought the view back (the angle known: the one-piece bear toilet's sides 3 of 4, the
 * tankless toilet's front and left 11 of 12; unknown: 2 of 2 and 1 of 4). 2026-10-15 trial.
 */
export function photoAngleSentence(
  angles: readonly DirectionPhotoPhotoAngle[],
  view: DirectionPhotoView,
): string {
  const where = angles.map(
    (angle, index) =>
      `${index === 0 ? 'Image 1 was taken' : `image ${index + 1}`} from ${PHOTO_WHERE[angle]}`,
  );
  const list = where.length === 1 ? where[0] : `${where.slice(0, -1).join(', ')} and ${where.at(-1)}`;
  const close = angles.flatMap((angle, index) => (PHOTO_VIEW[angle] === view ? [index] : []));
  const others = angles.flatMap((angle, index) => (PHOTO_VIEW[angle] === view ? [] : [index]));
  const keep = 'still keep the outline, the camera angle and the position exactly as in image 0';
  const dontCopy = (indexes: number[]) =>
    `do not copy the angle, the perspective or the framing of ${indexes.length === angles.length && indexes.length > 1 ? `images 1–${angles.length}` : imageList(indexes)}`;
  if (!close.length)
    return angles.length === 1
      ? `${list}: that is not the view to make. Turn the product to the view of image 0 and ${dontCopy(others)}.`
      : `${list}: none of them is the view to make. Turn the product to the view of image 0 and ${dontCopy(others)}.`;
  if (!others.length) return `${list}, close to the view to make: ${keep}.`;
  const closeList = imageList(close);
  return `${list}. ${closeList[0].toUpperCase()}${closeList.slice(1)} ${close.length === 1 ? 'is' : 'are'} close to the view to make; ${keep}, and ${dontCopy(others)}.`;
}

/** What the view shows, said from the camera (the guide shows the same). */
function viewSentence(spec: DirectionPhotoSpec): string {
  const { category, direction } = spec;
  if (category === 'bath') {
    if (direction === 'front') return 'The view shows the long side of the tub.';
    if (direction === 'back') return 'The view shows the long back side of the tub.';
    return spec.form === 'oval-freestanding'
      ? 'The view shows the narrow rounded end of the tub; the long sides are not visible.'
      : 'The view shows the narrow end of the tub; the long sides are not visible.';
  }
  if (category === 'toilet') return toiletViewSentence(spec);
  return {
    front: 'The view shows the washbasin from the front, where a person stands.',
    left: 'The view shows the washbasin from its left side: its front points to the left of the picture and its back, the wall side, is on the right.',
    right:
      'The view shows the washbasin from its right side: its front points to the right of the picture and its back, the wall side, is on the left.',
    back: 'The view shows the back of the washbasin, the side that goes against the wall.',
  }[direction];
}

/**
 * The parts this view cannot show, so the model does not paint them where they are not (the trial
 * drew the overflow and the drain where the view could not see them, 4 of 8 answers). Only what the
 * geometry hides at about 10° above: a tub's or a bowl's bottom, the back of a tank, the pipes.
 */
export function hiddenParts(spec: DirectionPhotoSpec): string[] {
  const { category, direction, form } = spec;
  if (category === 'bath') return ['the drain in the bottom of the tub'];
  if (category === 'toilet') return toiletHiddenParts(spec);
  const wall = form.startsWith('wall-');
  return {
    front: ['the drain hole in the bowl', wall ? 'the waste pipe and the wall fixings' : 'the waste pipe'],
    left: ['the drain hole in the bowl'],
    right: ['the drain hole in the bowl'],
    back: ['the inside of the bowl'],
  }[direction];
}
function hiddenSentence(parts: string[]): string {
  if (!parts.length) return '';
  const list = parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
  return `In this view ${list} ${parts.length === 1 ? 'is' : 'are'} not visible; do not draw ${parts.length === 1 ? 'it' : 'them'}.`;
}
/** Said for a bath whatever the view: the trial drew a drain on its outer wall (1 of 8). */
const BATH_OUTSIDE = 'Draw no hole, drain or overflow on the outside of the tub.';

/**
 * A basin's side or back drawn flat, last, as a toilet's side is (the same side sentence): with the
 * photos' angles said, a basin's sides came right in 42 of 52 answers against 9 of 52 and its back
 * in 11 of 12 against 5 of 12 (2026-11-07, docs/sanitary-direction-photos-20261107.md). Not for a
 * bath: its back did no better (8 of 10 against 10 of 10).
 */
export const BACK_ELEVATION =
  'Draw it as an orthographic back elevation, like a product drawing: no perspective, no turn toward the camera, the outline exactly that of image 0.';
function basinElevation({ category, direction }: DirectionPhotoSpec): string {
  if (category !== 'basin') return '';
  if (direction === 'left' || direction === 'right') return TOILET_SIDE_ELEVATION;
  return direction === 'back' ? BACK_ELEVATION : '';
}

/** Each quick fix as the server says it, about the earlier candidate (`image`, e.g. "image 3"). */
const FIX_SENTENCES: Record<DirectionPhotoFix, (image: string, Image: string) => string> = {
  colour: (image) =>
    `The colour or material in ${image} is not the real product's; take the colour, material and finish from the product photos.`,
  background: (_, Image) =>
    `${Image} shows a wall, a floor or a shadow; draw the product alone on pure white, with no wall, no floor and no cast shadow.`,
  extras: (_, Image) =>
    `${Image} has parts the real product does not have; leave out everything that is not on the real product in the photos.`,
};
/** The same with no product photo in the request (a basin's side or back from a guide shape, N1). */
const FIX_SENTENCES_NO_PHOTO: Record<DirectionPhotoFix, (image: string, Image: string) => string> = {
  colour: (image) =>
    `The colour or material in ${image} is not the real product's; use the colour and material said above.`,
  background: FIX_SENTENCES.background,
  extras: (_, Image) =>
    `${Image} has parts the real product does not have; leave out everything that is not part of the product in image 0.`,
};
/**
 * "고칠 점": the earlier candidate is image `index` (after the product photos, if any); the quick fixes
 * in the list's order, then the person's own words, quoted (double quotes made single so the quote
 * holds), then what to keep. Last in the prompt.
 */
export function feedbackSentence(feedback: DirectionPhotoFeedback, index: number, photos = true): string {
  const image = `image ${index}`,
    Image = `Image ${index}`;
  const sentences = photos ? FIX_SENTENCES : FIX_SENTENCES_NO_PHOTO;
  const fixes = DIRECTION_PHOTO_FIXES.filter((fix) => feedback.fixes.includes(fix)).map((fix) =>
    sentences[fix](image, Image),
  );
  const words = tidyFeedbackText(feedback.text).replaceAll('"', "'");
  return [
    `${Image} is an earlier attempt at this photo that the person wants changed.`,
    ...fixes,
    words ? `The person's request about ${image}, in their own words: "${words}".` : '',
    photos
      ? `Make the new photo from image 0 and the product photos as said above, keep what ${image} already got right and change only what is asked.`
      : `Make the new photo from image 0 as said above, keep what ${image} already got right and change only what is asked.`,
  ]
    .filter(Boolean)
    .join(' ');
}

const ONE_PHOTO =
  'Image 1 is a photo of the real product taken from another angle: use it only for the material, colour and small details, never for the shape, the camera angle or the position.';
const BASIN_STUDIO = 'Turn image 0 into a photorealistic studio product photograph of that real washbasin:';
/** Exactly one `from` in `text`, replaced; otherwise the prompt is not made (a sentence moved). */
function once(text: string, from: string, to: string) {
  if (text.split(from).length !== 2) throw new Error(`prompt: not found exactly once: ${from.slice(0, 60)}`);
  return text.replace(from, () => to);
}
/**
 * Item 7-a trial (docs/basin-hole-20261205.md, default off; the server never passes it): with no photo,
 * N1 drew a round hole on the inner wall of a boxy bowl seen from its side (3 of 21 held out, 1 of 14
 * development). C1 drops the side's hidden-part sentence (it names a drain hole); C2 says the inside is
 * plain instead, with no word for a hole. Only a side (left or right); the back's sentence stays.
 */
export type BasinHoleTrial = 'C1' | 'C2';
export const BASIN_PLAIN_INSIDE = 'The inside walls of the bowl are plain, smooth ceramic.';
function basinHoleText(text: string, spec: DirectionPhotoSpec, trial?: BasinHoleTrial): string {
  if (!trial || (spec.direction !== 'left' && spec.direction !== 'right')) return text;
  const hidden = hiddenSentence(hiddenParts(spec));
  return once(text, `${hidden} `, trial === 'C1' ? '' : `${BASIN_PLAIN_INSIDE} `);
}

/**
 * N1, a basin's side or back from a guide shape: the one-photo text of the nearest standard form with
 * the shape's noun, the photo's sentence out and the colour said before the studio sentence, as the
 * trial sent it (tests/basin-side/methods.ts basinPrompt N1, held-out 16 of 21).
 */
function basinGuideShapePrompt(
  spec: DirectionPhotoSpec,
  feedback?: DirectionPhotoFeedback,
  holeTrial?: BasinHoleTrial,
): string {
  const { shape, colour, ...standard } = spec;
  let text = buildDirectionPhotoPrompt(standard, 1);
  text = once(text, `of ${productInImageZero(standard)}.`, `of ${BASIN_SHAPE_NOUNS[shape!]}.`);
  text = once(text, `${ONE_PHOTO} `, '');
  text = once(text, BASIN_STUDIO, `${basinMaterialSentence(colour!)} ${BASIN_STUDIO}`);
  text = basinHoleText(text, spec, holeTrial);
  return feedback ? `${text} ${feedbackSentence(feedback, 1, false)}` : text;
}

/**
 * The prompt for one direction. Deterministic: the same spec, number of photos and feedback give the
 * same text. The frame, the order and the photo-only role of images 1–n are the trial's (8 of 8 kept
 * the guide's angle, shape and proportions). With `feedback` an earlier candidate follows the photos
 * as image n+1 (the model takes four images: the guide, two photos and it).
 */
export function buildDirectionPhotoPrompt(
  spec: DirectionPhotoSpec,
  photos: number,
  feedback?: DirectionPhotoFeedback,
  /** Item 7-a trial only (basinHoleText); the app never passes it. */
  holeTrial?: BasinHoleTrial,
): string {
  if (photoFree(spec)) {
    if (photos !== 0) throw new Error('세면대 옆·뒤를 가이드 모양으로 만들 때는 사진을 보내지 않아요.');
    return basinGuideShapePrompt(spec, feedback, holeTrial);
  }
  if (holeTrial) throw new Error('구멍 시험 문장은 가이드 모양 세면대 옆에만 써요.');
  if (spec.shape || spec.colour) throw new Error('가이드 모양과 색은 세면대 옆·뒤에만 보내요.');
  if (!Number.isInteger(photos) || photos < 1 || photos > 3) throw new Error('참고 사진은 1~3장이에요.');
  if (feedback && photos > 2) throw new Error('고칠 때는 참고 사진을 2장까지 보내요.');
  if (spec.photoAngles && spec.photoAngles.length !== photos)
    throw new Error('참고 사진마다 찍은 각도가 있어야 해요.');
  const noun = productNoun(spec.category);
  const [w, h, d] = spec.sizeMm;
  const shadow = standsOnFloor(spec.installation)
    ? 'at most a very faint soft contact shadow directly under it'
    : 'no cast shadow';
  const photosSentence =
    photos === 1
      ? ONE_PHOTO
      : `Images 1–${photos} are photos of the real product taken from other angles: use them only for the material, colour and small details, never for the shape, the camera angle or the position.`;
  return [
    `Image 0 is a plain grey 3D render of ${productInImageZero(spec)}. It fixes the exact shape, outline, proportions, camera angle, size and position in the frame: keep all of these exactly as in image 0.`,
    spec.category === 'toilet' ? toiletFrontSentence(spec) : productFrontSentence(spec.category),
    viewSentence(spec),
    hiddenSentence(hiddenParts(spec)),
    spec.category === 'bath' ? BATH_OUTSIDE : '',
    `The real ${noun} is about ${w} × ${h} × ${d} mm (width × height × depth).`,
    photosSentence,
    // The colours a person said for a toilet, after the photos' role (the 2026-10-18 trial's place).
    spec.category === 'toilet' ? toiletColorSentence(spec) : '',
    spec.photoAngles ? photoAngleSentence(spec.photoAngles, spec.direction) : '',
    `Turn image 0 into a photorealistic studio product photograph of that real ${noun}: pure white seamless background (#FFFFFF), soft even studio lighting, ${shadow}, no props, no floor texture, no text, no watermark.`,
    // A toilet's side drawn flat, last (the 2026-10-21 trial's place); a basin's side and back too.
    spec.category === 'toilet' ? toiletSideSentence(spec) : basinElevation(spec),
    feedback ? feedbackSentence(feedback, photos + 1) : '',
  ]
    .filter(Boolean)
    .join(' ');
}
