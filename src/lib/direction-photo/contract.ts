import { z } from 'zod';
import type { ProductDirection } from '../product-direction';
import type { MaterialInput } from '../types';
import {
  TOILET_BODY_COLORS,
  TOILET_FORMS,
  TOILET_LIDS,
  TOILET_SEAT_COLORS,
  TOILET_SKIRTS,
  toiletIssues,
} from './categories/toilet';
import { BASIN_COLOURS } from './categories/basin';
import { BASIN_GUIDE_SHAPES } from './basin-shape-names';

/**
 * What a direction photo is made of, shared by the guide (guide-render.ts), the prompt (prompt.ts),
 * the server route (server.ts) and the material form: the kinds that have a guide, their shapes, the
 * directions and the request's facts. Enums and numbers only.
 */

export const DIRECTION_PHOTO_CATEGORIES = ['bath', 'toilet', 'basin'] as const;
export type DirectionPhotoCategory = (typeof DIRECTION_PHOTO_CATEGORIES)[number];
export const isDirectionPhotoCategory = (value: unknown): value is DirectionPhotoCategory =>
  (DIRECTION_PHOTO_CATEGORIES as readonly unknown[]).includes(value);

/**
 * The shapes a guide can take, per kind (the standard models' options, plus the oval bath and the
 * toilet's one-piece and tankless bodies). A toilet's form is its body; its lid is said apart (lid).
 * The 2026-10-15 trial: the model draws the guide's shape, so a two-piece guide turned a one-piece or
 * a tankless toilet into a two-piece one (docs/direction-photo-results-20261013.md).
 */
export const DIRECTION_PHOTO_FORMS = {
  bath: ['oval-freestanding', 'rectangular'],
  toilet: TOILET_FORMS,
  basin: ['wall-round', 'wall-rectangular', 'pedestal-round', 'pedestal-rectangular'],
} as const satisfies Record<DirectionPhotoCategory, readonly string[]>;
export type DirectionPhotoForm = (typeof DIRECTION_PHOTO_FORMS)[DirectionPhotoCategory][number];
const FORM_VALUES = Object.values(DIRECTION_PHOTO_FORMS).flat() as [
  DirectionPhotoForm,
  ...DirectionPhotoForm[],
];

/** A toilet's lid and the lids each body can show (categories/toilet.ts). */
export const DIRECTION_PHOTO_LIDS = TOILET_LIDS;
export type DirectionPhotoLid = (typeof DIRECTION_PHOTO_LIDS)[number];
export { toiletLids } from './categories/toilet';

/**
 * Where each photo was taken from, said as the slots name a photo: the way the product's front points
 * in it (front-right: between 정면 and 오른쪽, the product's front and right side seen). Asked for a
 * one-piece or tankless toilet and for a basin (photoAngleTold): with a guide shaped like the product
 * the model copied the photo's angle in 10 of 12 answers, and the sentence brought the view back; the
 * bath's guide held its narrow end without it (2 of 2) and lost it with it (4 of 4, 2026-10-15). A
 * basin's sides and back with this sentence and a flat-elevation one came right in 42 of 52 and 11 of
 * 12 answers against 9 of 52 and 5 of 12 (2026-11-07, docs/sanitary-direction-photos-20261107.md).
 */
export const DIRECTION_PHOTO_PHOTO_ANGLES = [
  'unknown',
  'front',
  'front-right',
  'front-left',
  'right',
  'left',
] as const;
export type DirectionPhotoPhotoAngle = (typeof DIRECTION_PHOTO_PHOTO_ANGLES)[number];
/**
 * Whether the photos' angles are asked for and told to the model: a toilet shaped like the product
 * (required there), and a basin (optional on the wire: a page opened before 2026-11-07 sends none).
 */
export const photoAngleTold = (category: DirectionPhotoCategory, form: DirectionPhotoForm) =>
  category === 'basin' || (category === 'toilet' && form !== 'two-piece');

/**
 * The quick fixes a person may pick for an earlier candidate, each a sentence the server writes
 * (prompt.ts feedbackSentence): a colour unlike the photo, a wall or a shadow, parts the product does
 * not have. Not the view or the shape: with the earlier candidate in the request Cloudflare drew its
 * angle and outline again, asked or not (2026-11-07, docs/direction-photo-feedback-20261107.md); those
 * are for "다시 만들기" (the user's decision, 11-07).
 */
export const DIRECTION_PHOTO_FIXES = ['colour', 'background', 'extras'] as const;
export type DirectionPhotoFix = (typeof DIRECTION_PHOTO_FIXES)[number];
/** A person's own words about an earlier candidate: at most this many characters. */
export const DIRECTION_PHOTO_FEEDBACK_MAX_CHARS = 200;
/**
 * The product photos sent with an earlier candidate: Workers AI's klein 4B takes four images (the
 * guide, two photos and the earlier candidate; docs/direction-photo-explore-results-20261021.md).
 */
export const DIRECTION_PHOTO_MAX_REFS_WITH_FEEDBACK = 2;
export const DIRECTION_PHOTO_MAX_FEEDBACK_BYTES = 2048;
/** No control characters, one space between words, none at the ends (as sent and as quoted). */
export const tidyFeedbackText = (text: string) =>
  text
    .replace(/[\u0000-\u001f\u007f-\u009f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
/**
 * "고칠 점": what to change in an earlier candidate, sent with it. The fixes are enums; the text is the
 * only free text the route takes: tidy, without control characters, at most 200 characters, quoted to
 * the model as the person's words and never logged.
 */
export const directionPhotoFeedbackSchema = z
  .strictObject({
    fixes: z.array(z.enum(DIRECTION_PHOTO_FIXES)).max(DIRECTION_PHOTO_FIXES.length),
    text: z.string().max(DIRECTION_PHOTO_FEEDBACK_MAX_CHARS),
  })
  .superRefine((feedback, context) => {
    if (new Set(feedback.fixes).size !== feedback.fixes.length)
      context.addIssue({ code: 'custom', message: '같은 고칠 점이 두 번 있어요.', path: ['fixes'] });
    // Sent tidy (no control characters, single spaces): anything else was not typed in the form.
    if (feedback.text !== tidyFeedbackText(feedback.text))
      context.addIssue({ code: 'custom', message: '고칠 점 글을 확인해 주세요.', path: ['text'] });
    if (!feedback.fixes.length && !feedback.text)
      context.addIssue({ code: 'custom', message: '고칠 점을 고르거나 써 주세요.', path: ['fixes'] });
  });
export type DirectionPhotoFeedback = z.infer<typeof directionPhotoFeedbackSchema>;

/** The direction on the wire (the app's names, in the camera's words). */
export const DIRECTION_PHOTO_VIEWS = ['front', 'left', 'right', 'back'] as const;
export type DirectionPhotoView = (typeof DIRECTION_PHOTO_VIEWS)[number];
const VIEW_OF: Record<ProductDirection, DirectionPhotoView> = {
  정면: 'front',
  왼쪽: 'left',
  오른쪽: 'right',
  뒤: 'back',
};
export const directionPhotoView = (direction: ProductDirection): DirectionPhotoView => VIEW_OF[direction];

const INSTALLATIONS = [
  'floor',
  'wall',
  'embedded',
  'suspended',
] as const satisfies readonly MaterialInput['installation'][];
/** A product that stands on the floor (its back can be seen in a room; it gets a contact shadow). */
export const standsOnFloor = (installation: MaterialInput['installation']) =>
  installation === 'floor' || installation === 'embedded';

/** The sizes the route takes, in whole mm (the form checks the same before drawing a guide). */
export const DIRECTION_PHOTO_MIN_MM = 10;
export const DIRECTION_PHOTO_MAX_MM = 10000;
export const directionPhotoSizeOk = (sizeMm: readonly number[]) =>
  sizeMm.every(
    (value) =>
      Number.isFinite(value) &&
      Math.round(value) >= DIRECTION_PHOTO_MIN_MM &&
      Math.round(value) <= DIRECTION_PHOTO_MAX_MM,
  );
const mm = z.number().int().min(DIRECTION_PHOTO_MIN_MM).max(DIRECTION_PHOTO_MAX_MM);
/**
 * The request's facts: the kind and its shape (a toilet's lid too), the direction, how it is
 * installed, its size (width × height × depth, mm) and, for a one-piece or tankless toilet only,
 * where each photo was taken from in the photos' order. A toilet's finer choices
 * (categories/toilet.ts): a two-piece's skirt, and the body's and the seat's colours when said.
 * Nothing else, and no free text.
 */
export const directionPhotoSpecSchema = z
  .strictObject({
    category: z.enum(DIRECTION_PHOTO_CATEGORIES),
    form: z.enum(FORM_VALUES),
    lid: z.enum(DIRECTION_PHOTO_LIDS).optional(),
    direction: z.enum(DIRECTION_PHOTO_VIEWS),
    installation: z.enum(INSTALLATIONS),
    sizeMm: z.tuple([mm, mm, mm]),
    photoAngles: z.array(z.enum(DIRECTION_PHOTO_PHOTO_ANGLES)).min(1).max(3).optional(),
    skirt: z.enum(TOILET_SKIRTS).optional(),
    bodyColor: z.enum(TOILET_BODY_COLORS).optional(),
    seatColor: z.enum(TOILET_SEAT_COLORS).optional(),
    // A basin's side or back from a guide shape (N1, categories/basin.ts): the shape and the colour
    // said in words, and no photo with it.
    shape: z.enum(BASIN_GUIDE_SHAPES).optional(),
    colour: z.enum(BASIN_COLOURS).optional(),
  })
  .superRefine((spec, context) => {
    if (!(DIRECTION_PHOTO_FORMS[spec.category] as readonly string[]).includes(spec.form))
      context.addIssue({ code: 'custom', message: '제품 종류에 없는 형태예요.', path: ['form'] });
    if (spec.category === 'toilet' ? !spec.lid : spec.lid)
      context.addIssue({ code: 'custom', message: '뚜껑은 변기에만 정해요.', path: ['lid'] });
    // Asked for a toilet shaped like the product (always sent) and a basin (sent by pages since
    // 2026-11-07); never for anything else.
    const told = photoAngleTold(spec.category, spec.form);
    if (told ? spec.category === 'toilet' && !spec.photoAngles : spec.photoAngles)
      context.addIssue({
        code: 'custom',
        message: '찍은 각도는 일체형·비데 일체형 변기와 세면대에만 보내요.',
        path: ['photoAngles'],
      });
    if (spec.category !== 'toilet' && (spec.skirt || spec.bodyColor || spec.seatColor))
      context.addIssue({ code: 'custom', message: '아래 모양과 색은 변기에만 정해요.', path: ['category'] });
    if ((spec.shape || spec.colour) && !photoFree(spec))
      context.addIssue({
        code: 'custom',
        message: '세면대 옆·뒤의 가이드 모양과 색은 함께, 찍은 각도 없이 보내요.',
        path: ['shape'],
      });
    if (spec.category === 'toilet')
      for (const issue of toiletIssues({ ...spec, wall: !standsOnFloor(spec.installation) }))
        context.addIssue({ code: 'custom', message: issue.message, path: [issue.path] });
    // A wall product's back is against the wall: no room view shows it, so none is made.
    if (spec.direction === 'back' && !standsOnFloor(spec.installation))
      context.addIssue({
        code: 'custom',
        message: '벽에 거는 제품의 뒤 사진은 만들지 않아요.',
        path: ['direction'],
      });
  });
export type DirectionPhotoSpec = z.infer<typeof directionPhotoSpecSchema>;
/**
 * A request with no product photo: a basin's side or back from a guide shape, its colour in words
 * (N1, docs/basin-side-20261204.md; categories/basin.ts). Everything else sends one to three photos.
 */
export function photoFree(
  spec: Pick<DirectionPhotoSpec, 'category' | 'direction' | 'shape' | 'colour' | 'photoAngles'>,
): boolean {
  return (
    spec.category === 'basin' &&
    spec.direction !== 'front' &&
    !!spec.shape &&
    !!spec.colour &&
    !spec.photoAngles
  );
}
export const DIRECTION_PHOTO_MAX_SPEC_BYTES = 1024;
