/**
 * Trial-only guide shapes for the basins the app's standard model does not draw (B2 in
 * docs/direction-photo-methods-results-20261105.md): vessel basins, a counter basin with an open shelf,
 * floor columns, a stand with a bowl, semi-pedestal basins and a cube. Since 2026-12-04 (item 11, step
 * 89) the app's direction-photo guide draws them too, so the code lives in
 * src/lib/direction-photo/basin-shapes.ts and the trial draws its shapes from there, unchanged.
 */
import type { Group } from 'three';
import { createBasinGuideShape } from '../../src/lib/direction-photo/basin-shapes';
import type { B2Shape } from './products';

export {
  dShape,
  fitToBox,
  loft,
  openBasin,
  prism,
  roundedRect,
  roundedRectPoints,
  shapeExtent,
  type Outline,
} from '../../src/lib/direction-photo/basin-shapes';

/** A trial shape as a group, in createTemplateModel's frame and box. */
export const createTrialShape = (shape: B2Shape, size: readonly [number, number, number]): Group =>
  createBasinGuideShape(shape, size);
