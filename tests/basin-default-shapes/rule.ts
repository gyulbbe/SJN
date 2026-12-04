/**
 * Item 11-2 (docs/basin-default-shapes-20261205.md 3절), fixed before any answer was made: the
 * standard form the app draws for a basin with no shape (as installed) and M2, a guide shape picked
 * from what the app already keeps (installation, registered width × height × depth, round or
 * rectangular), never from the photo. Pure.
 */
import type { Outline } from './outline';
import {
  defaultBasinShape,
  type BasinGuideShape,
  type BasinStandardForm,
} from '../../src/lib/direction-photo/basin-shape-names';

export type Installation = 'floor' | 'wall' | 'embedded' | 'suspended';

/** Round unless a rectangular standard form is kept (a basin with no value draws the round default). */
export const isRound = (kept: BasinStandardForm | undefined, installation: Installation) =>
  !(kept ?? defaultBasinShape(installation)).endsWith('rectangular');

/**
 * M2: the guide shape for a basin with only a standard form (or none). Undefined when none of the 23
 * fits (a plain wall basin, a low floor one): the basin keeps its standard form.
 */
export function autoBasinShape(
  installation: Installation,
  [w, h, d]: readonly [number, number, number],
  kept?: BasinStandardForm,
): BasinGuideShape | undefined {
  const round = isRound(kept, installation);
  if (installation === 'wall' || installation === 'suspended') {
    if (h < 250) return w >= 1.5 * d ? 'vessel-rect' : round ? 'vessel-round' : 'vessel-rect';
    if (h < 330) return undefined;
    return round ? 'semi-round' : 'semi-square';
  }
  if (h < 600) return undefined;
  if (d >= 0.9 * w) return round ? 'column-round' : 'column-rect';
  return round ? 'pedestal-oval' : 'pedestal-rect';
}

/**
 * M3 (step 97, docs/basin-default-shapes-20261205.md 7절): M2's families by the registered values, the
 * shape inside a family from the registered photo's cut-out outline (outline.ts). Its numbers were set
 * on the dev set's ten products only, before any other product was measured.
 *
 * - Wall, under 250 mm high: 1.5–1.8 times as wide as deep is a countertop slab with a deck (B11);
 *   wider still a long rectangular one; else a vessel, round when its top edge is 4 or more pieces.
 * - Wall, 250–330 mm: a basin over an open box (B12).
 * - Wall, 330 mm or more: a half pedestal; narrower below (the width at 75% of the body under 0.8 of
 *   the widest) is the wide-bowl kind (B17, B18); round by the top edge as above.
 * - Floor, 600 mm or more: as wide in its middle as at its top (the narrowest row 30–85% down at
 *   least 0.7) is a column, round by the top edge; else a long pedestal, round when its bowl narrows
 *   a quarter of the way down (under 0.8: B19 0.63, B20 0.96).
 * - Lower floor basins: none (the standard form).
 */
export function m3BasinShape(
  installation: Installation,
  [w, h, d]: readonly [number, number, number],
  o: Pick<Outline, 'topSegments' | 'widthAt' | 'neck'>,
): BasinGuideShape | undefined {
  const round = o.topSegments >= 4;
  if (installation === 'wall' || installation === 'suspended') {
    if (h < 250) {
      if (w >= 1.8 * d) return 'vessel-rect';
      if (w >= 1.5 * d) return 'counter-deck-right';
      return round ? 'vessel-round' : 'vessel-rect';
    }
    if (h < 330) return 'wall-box-under';
    if (o.widthAt(0.75) < 0.8) return round ? 'semi-skirt-round' : 'semi-skirt-rect';
    return round ? 'semi-round' : 'semi-square';
  }
  if (h < 600) return undefined;
  if (o.neck >= 0.7) return round ? 'column-round' : 'column-rect';
  return o.widthAt(0.25) < 0.8 ? 'pedestal-oval' : 'pedestal-rect';
}

/** A pick: one of the 23 shapes or a standard form (no shape picked). */
export type Picked = BasinGuideShape | BasinStandardForm;
/** The family (installation kind) of a shape or a standard form (7-2). */
export function familyOf(s: Picked): 'vessel' | 'wall' | 'semi' | 'floor' {
  if (s.startsWith('vessel-') || s === 'undermount') return 'vessel';
  if (s.startsWith('semi-') || s === 'cube') return 'semi';
  if (s.startsWith('pedestal-') || s.startsWith('column-') || s === 'stand-bowl') return 'floor';
  return 'wall';
}
export type Grade = 'exact' | 'family' | 'wrong';
/** Step 97's grade of a pick against a product's own shape. */
export const grade = (truth: BasinGuideShape, picked: Picked): Grade =>
  picked === truth ? 'exact' : familyOf(picked) === familyOf(truth) ? 'family' : 'wrong';
