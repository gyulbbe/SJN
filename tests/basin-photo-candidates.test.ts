import { describe, expect, it } from 'vitest';
import { BASIN_RESHAPE } from '../src/lib/ai-export/current-refine';
import { buildFluxPrompt, FLUX_PROMPT_MAX_CHARS } from '../src/lib/ai-export/prompt';
import { describeFixture } from '../src/lib/ai-export/scene';
import type { FluxScene } from '../src/lib/ai-export/scene-contract';
import type { FixtureInstance, MaterialVersion } from '../src/lib/types';

/**
 * Backlog item 7, step 67 (docs/basin-photo-20261203.md): the trial options are off by default and
 * leave the app as it is. C1: a photo basin on the floor said "floor-standing", fixture detail kept
 * before the tile sentences. (C3, the basin rim cleared, lost its blind pairs 0 / 2 and was dropped.)
 */
const fixture: FixtureInstance = {
  id: 'f',
  name: 'f',
  materialVersionId: 'm',
  viewIndex: 0,
  position: { x: 0.3, y: 0.8 },
  width: 0.1,
  height: 0.2,
  rotation: 0,
  anchor: { x: 0.5, y: 0.97 },
  locked: false,
  shadow: { x: 0, y: 0, opacity: 0, blur: 0, scale: 1 },
  occlusion: { polygon: [], strokes: [] },
  color: { exposure: 0, contrast: 1, saturation: 1, warmth: 0 },
  roomPlacement: {
    face: 'floor',
    u: 0.1,
    v: 0.5,
    scale: 1,
    widthMm: 400,
    heightMm: 680,
    imageAspect: 1,
    contentBounds: { left: 0.1, right: 0.9, top: 0.1, bottom: 0.9 },
  },
};
const basin = {
  id: 'm',
  materialId: 'm',
  version: 1,
  name: '탑볼스탠드',
  brand: '',
  code: '',
  category: 'basin',
  scope: 'shared',
  description: '',
  color: '',
  finish: '',
  widthMm: 400,
  heightMm: 680,
  depthMm: 400,
  usage: 'floor',
  installation: 'floor',
  textureAssetIds: [],
  views: [{ assetId: 'photo', direction: '정면', anchor: { x: 0.5, y: 0.97 } }],
  defaultGroutWidth: 2,
  defaultGroutColor: '#ffffff',
  defaultPattern: 'grid',
  createdAt: '2026-12-03',
} as unknown as MaterialVersion;
const box: [number, number, number, number] = [0.21, 0.59, 0.43, 0.91];

describe('C1: the words of a photo basin on the floor (scene.ts, off by default)', () => {
  it('says "pedestal" as the app does, and "floor-standing" only with the trial option', () => {
    expect(describeFixture(fixture, basin, box)?.forms).toEqual(['pedestal']);
    expect(describeFixture(fixture, basin, box, 0, {})?.forms).toEqual(['pedestal']);
    expect(describeFixture(fixture, basin, box, 0, { photoFloorBasin: 'floor-standing' })?.forms).toEqual([
      'floor-standing',
    ]);
  });

  it('leaves a standard pedestal model and a wall basin as they are', () => {
    const model: FixtureInstance = {
      ...fixture,
      reconstruction: {
        version: 2,
        kind: 'basin',
        color: '#ffffff',
        widthMm: 500,
        heightMm: 850,
        depthMm: 450,
        basinVariant: 'pedestal',
      },
    };
    const option = { photoFloorBasin: 'floor-standing' as const };
    expect(describeFixture(model, basin, box, 0, option)?.forms[0]).toBe('pedestal');
    const wall: FixtureInstance = { ...fixture, roomPlacement: { ...fixture.roomPlacement!, face: 'left' } };
    expect(describeFixture(wall, basin, box, 0, option)?.forms).toEqual(['wall-hung']);
  });
});

describe('C1: fixture detail before the tile sentences (prompt.ts, off by default)', () => {
  // The scene of z-white-0 (step 65): its prompt is at the length limit and the basin loses its place.
  const scene: FluxScene = {
    version: 1,
    fixtures: [
      {
        kind: 'toilet',
        forms: ['floor-standing'],
        face: 'floor',
        color: '#d3d3d3',
        finish: 'glossy',
        facing: 'front',
        sizeMm: [690, 720, 380],
        box: [0.562, 0.61, 0.72, 0.835],
      },
      {
        kind: 'basin',
        forms: ['pedestal'],
        face: 'floor',
        color: '#d4d4d4',
        finish: 'glossy',
        facing: 'front',
        sizeMm: [400, 680, 400],
        box: [0.214, 0.586, 0.433, 0.909],
      },
    ],
    surfaces: [
      {
        faces: ['floor'],
        color: '#c2c2c0',
        tileMm: [600, 600],
        pattern: 'grid',
        groutColor: '#d5d1c9',
        groutMm: 2,
        finish: 'matte',
      },
      {
        faces: ['left', 'back', 'right'],
        color: '#fbfbfb',
        tileMm: [600, 300],
        pattern: 'grid',
        groutColor: '#d5d1c9',
        groutMm: 2,
        finish: 'glossy',
      },
    ],
    view: 'cutaway',
  } as FluxScene;

  it('is the app as it is without the option', () => {
    expect(buildFluxPrompt(scene, {})).toBe(buildFluxPrompt(scene));
    expect(buildFluxPrompt(scene)).toContain(
      '2. A white semi-gloss pedestal washbasin at the lower left of image 0.',
    );
  });

  it("keeps every fixture's place and size with the option, within the limit", () => {
    const text = buildFluxPrompt(scene, { detailFirst: true });
    expect(text.length).toBeLessThanOrEqual(FLUX_PROMPT_MAX_CHARS);
    expect(text).toMatch(
      /2\. A white semi-gloss pedestal washbasin at the lower left of image 0 \(x 21–43%, y 59–91%\)/,
    );
    expect(text).toContain('about 400 × 680 × 400 mm (W × H × D)');
    // The tile colours stay.
    expect(text).toContain('#c2c2c0');
    expect(text).toContain('#fbfbfb');
  });
});

describe('C2: a basin the model redrew goes back as the render (the app since item 7)', () => {
  it('is on by default: outline score under 0.85, also when the cut-out was not used', () => {
    expect(BASIN_RESHAPE).toEqual({ below: 0.85, fallback: true });
  });
});
