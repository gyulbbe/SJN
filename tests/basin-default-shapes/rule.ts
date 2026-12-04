/**
 * Item 11-2 (docs/basin-default-shapes-20261205.md 3절), fixed before any answer was made: the
 * standard form the app draws for a basin with no shape (as installed) and M2, a guide shape picked
 * from what the app already keeps (installation, registered width × height × depth, round or
 * rectangular), never from the photo. Pure.
 */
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
