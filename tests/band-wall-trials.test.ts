import { describe, expect, it } from 'vitest';
import { FIXTURE_REGION, type Pixels, type RegionMask } from '../src/lib/ai-export/color';
import { farFaces } from '../src/lib/ai-export/joints';
import { buildFluxPrompt, hasMixedWalls, pictureWall, regionShapeWords } from '../src/lib/ai-export/prompt';
import type { FluxScene } from '../src/lib/ai-export/scene-contract';

/** Step 188's switches (docs/band-wall-20261224.md): off in the app. */
const tile = {
  tileMm: [600, 600] as [number, number],
  pattern: 'grid' as const,
  groutColor: '#d9d8d2',
  groutMm: 2,
  finish: 'matte' as const,
};
const plain: FluxScene = {
  version: 1,
  fixtures: [
    {
      kind: 'toilet',
      forms: ['floor-standing'],
      face: 'floor',
      color: '#ffffff',
      finish: 'glossy',
      sizeMm: [380, 720, 700],
      box: [0.62, 0.7, 0.71, 0.93],
    },
  ],
  surfaces: [{ faces: ['back', 'left', 'right'], color: '#ececec', ...tile }],
};
const band: FluxScene = {
  ...plain,
  surfaces: [...plain.surfaces, { faces: ['back'], color: '#151515', ...tile, box: [0.1, 0.8, 0.9, 0.95] }],
};
const plans = ['P0', 'P1', 'P2', 'P3'] as const;

describe('regionText', () => {
  it('changes no room of one wall tile without a region', () => {
    expect(hasMixedWalls(plain)).toBe(false);
    expect(hasMixedWalls(band)).toBe(true);
    for (const regionText of plans)
      for (const azimuth of [0, 90, 180, -90])
        expect(buildFluxPrompt(plain, { regionText, azimuth })).toBe(buildFluxPrompt(plain));
  });
  it('leaves the region out (P0), or says it before its wall, whose own colour comes last', () => {
    expect(buildFluxPrompt(band, { regionText: 'P0' })).toBe(buildFluxPrompt(plain));
    const text = buildFluxPrompt(band, { regionText: 'P1' });
    const region = text.indexOf('On the back wall, only the rectangle at x 10–90%');
    expect(region).toBeGreaterThan(0);
    expect(text.indexOf('outside that area')).toBeGreaterThan(region);
    expect(text.lastIndexOf('Keep this exact')).toBeGreaterThan(text.indexOf('outside that area'));
  });
  it('names the walls where a side view shows them, and says the shape (P3)', () => {
    const shapes = band.surfaces.map((s) =>
      s.box ? regionShapeWords({ left: 0, right: 1, top: 0.875, bottom: 1 }) : undefined,
    );
    expect(buildFluxPrompt(band, { regionText: 'P2', azimuth: 90 })).toContain('On the right wall, only');
    expect(buildFluxPrompt(band, { regionText: 'P2', azimuth: -90 })).toContain('On the left wall, only');
    expect(buildFluxPrompt(band, { regionText: 'P3', azimuth: 0, shapes })).toContain(
      'only the low horizontal band along the bottom of the wall (x 10–90%',
    );
  });
  it('turns the walls with the view', () => {
    expect([0, 90, 180, -90].map((a) => pictureWall('back', a))).toEqual([
      'back',
      'right',
      undefined,
      'left',
    ]);
    expect(pictureWall('left', 90)).toBe('back');
    expect(pictureWall('right', -90)).toBe('back');
    expect(pictureWall('floor', 90)).toBe('floor');
  });
  it('tells the four shapes apart', () => {
    expect(regionShapeWords({ left: 0, right: 1, top: 0.4, bottom: 0.5 })).toContain('across the middle');
    expect(regionShapeWords({ left: 0.4, right: 0.6, top: 0, bottom: 1 })).toContain('vertical band');
    expect(regionShapeWords({ left: 0.2, right: 0.4, top: 0.3, bottom: 0.5 })).toContain('small rectangle');
  });
});

describe('farFaces', () => {
  const W = 160,
    H = 160;
  const picture = (value: (x: number, y: number) => number): Pixels => {
    const data = new Uint8ClampedArray(W * H * 4);
    for (let i = 0; i < W * H; i++) {
      const v = value(i % W, Math.floor(i / W));
      data.set([v, v, v, 255], i * 4);
    }
    return { width: W, height: H, data };
  };
  const mask: RegionMask = {
    width: W,
    height: H,
    regions: [{ key: 'face:back', kind: 'wall' }],
    data: new Uint8Array(W * H).map((_, i) => (i % W < 8 ? FIXTURE_REGION : 1)),
  };
  const white = picture(() => 230);
  const run = (result: Pixels, far: Parameters<typeof farFaces>[4]) =>
    farFaces(white, result, mask, { dx: 0, dy: 0 }, far);

  it('takes a face painted with another tile whole, and leaves an ordinary light alone', () => {
    expect([
      ...run(
        picture(() => 20),
        { mode: 'R1' },
      ).whole,
    ]).toEqual([1]);
    const soft = run(
      picture((x) => 170 + x / 3),
      { mode: 'R2', keys: ['face:back'] },
    );
    expect(soft.whole.size).toBe(0);
    expect(soft.places).toBeUndefined();
  });
  it('marks a painted place only for R2 and only on the named walls', () => {
    const patch = picture((x, y) => (x >= 32 && x < 96 && y >= 32 && y < 80 ? 20 : 220));
    expect(run(patch, { mode: 'R1' }).places).toBeUndefined();
    expect(run(patch, { mode: 'R2' }).places).toBeUndefined();
    const { whole, places } = run(patch, { mode: 'R2', keys: ['face:back'] });
    expect(whole.size).toBe(0);
    expect(places?.[50 * W + 60]).toBe(1);
    expect(places?.[140 * W + 140]).toBe(0);
  });
});
