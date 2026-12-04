import { describe, expect, it } from 'vitest';
import {
  BASIN_GUIDE_SHAPE_FORM,
  BASIN_GUIDE_SHAPE_LABELS,
  BASIN_GUIDE_SHAPES,
  BASIN_SHAPE_CHOICES,
  BASIN_STANDARD_FORMS,
  basinRequestForm,
  CLASS_SHAPES,
  defaultBasinShape,
  isBasinShapeChoice,
  TRIAL_SHAPES,
} from '../src/lib/direction-photo/basin-shape-names';
import { DIRECTION_PHOTO_FORMS } from '../src/lib/direction-photo/contract';
import { materialInputSchema } from '../src/lib/storage/validation';
import { CLASSES } from './sanitary-guides/classes';
import { APP_FORM } from './sanitary-guides/prompts';
import { SANITARY_SHAPES } from './sanitary-guides/shapes';

/**
 * A basin's guide shape (item 11, 2026-12-04, docs/basin-side-20261204.md 6절): the names the form,
 * the schema and the route read, against the sanitary-ware trial that checked N1 with them.
 */
describe('basin guide shape names', () => {
  it('are the 23 basin shapes of the trial, each once, with a label', () => {
    const trialBasins = new Set(
      CLASSES.filter((c) => c.category === 'basin').map((c) => (c.model as { shape: string }).shape),
    );
    expect(BASIN_GUIDE_SHAPES).toHaveLength(23);
    expect(new Set(BASIN_GUIDE_SHAPES)).toEqual(trialBasins);
    expect(new Set(BASIN_GUIDE_SHAPES)).toEqual(new Set([...TRIAL_SHAPES, ...CLASS_SHAPES]));
    // The sanitary-ware trial's own shapes are its basins now drawn from src, plus its toilets etc.
    for (const shape of CLASS_SHAPES) expect(SANITARY_SHAPES).toContain(shape);
    for (const shape of BASIN_GUIDE_SHAPES) expect(BASIN_GUIDE_SHAPE_LABELS[shape]).toBeTruthy();
    expect(BASIN_SHAPE_CHOICES).toEqual([...BASIN_STANDARD_FORMS, ...BASIN_GUIDE_SHAPES]);
  });

  it('name in the request the standard form the trial compared each class with (C0)', () => {
    expect([...BASIN_STANDARD_FORMS]).toEqual([...DIRECTION_PHOTO_FORMS.basin]);
    // One shape, two trial classes with different C0: the soft vessel is B2's (탑볼 둥근 사각,
    // rectangular), not B8's (round). Every other class agrees.
    const differ: string[] = [];
    for (const c of CLASSES.filter((k) => k.category === 'basin')) {
      const shape = (c.model as { shape: keyof typeof BASIN_GUIDE_SHAPE_FORM }).shape;
      if (basinRequestForm(shape) !== APP_FORM[c.id]) differ.push(c.id);
    }
    expect(differ).toEqual(['B8']);
    for (const form of BASIN_STANDARD_FORMS) expect(basinRequestForm(form)).toBe(form);
  });

  it('default as the form did before a shape was kept', () => {
    expect(defaultBasinShape('wall')).toBe('wall-round');
    expect(defaultBasinShape('suspended')).toBe('wall-round');
    expect(defaultBasinShape('floor')).toBe('pedestal-round');
    expect(defaultBasinShape('embedded')).toBe('pedestal-round');
    expect(isBasinShapeChoice('semi-skirt-rect')).toBe(true);
    expect(isBasinShapeChoice('two-piece')).toBe(false);
    expect(isBasinShapeChoice(undefined)).toBe(false);
  });
});

describe('material schema: basinShape', () => {
  const input = (extra: Record<string, unknown>) => ({
    name: '세면대',
    brand: '',
    code: '',
    category: 'basin',
    scope: 'shared',
    description: '',
    color: '',
    finish: '',
    widthMm: 560,
    heightMm: 370,
    depthMm: 460,
    usage: 'both',
    installation: 'wall',
    textureAssetIds: [],
    views: [{ assetId: crypto.randomUUID(), direction: '정면', anchor: { x: 0.5, y: 0.5 } }],
    defaultGroutWidth: 2,
    defaultGroutColor: '#ffffff',
    defaultPattern: 'grid',
    ...extra,
  });

  it('keeps any of the 27 choices on a basin and adds nothing when there is none', () => {
    for (const shape of BASIN_SHAPE_CHOICES)
      expect(materialInputSchema.parse(input({ basinShape: shape })).basinShape).toBe(shape);
    expect('basinShape' in materialInputSchema.parse(input({}))).toBe(false);
  });

  it('refuses one on another kind, and a name it does not know', () => {
    const toilet = materialInputSchema.safeParse(
      input({ category: 'toilet', basinShape: 'vessel-rect', widthMm: 400, heightMm: 750, depthMm: 680 }),
    );
    expect(toilet.success).toBe(false);
    expect(toilet.error?.issues.map((i) => i.message)).toContain('가이드 모양은 세면대에만 저장해요.');
    expect(materialInputSchema.safeParse(input({ basinShape: 'vessel-triangle' })).success).toBe(false);
    expect(materialInputSchema.safeParse(input({ category: 'toilet' })).success).toBe(true);
  });
});
