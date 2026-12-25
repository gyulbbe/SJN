import { Vector3 } from 'three';
import { describe, expect, it } from 'vitest';
import { FIXTURE_REGION, type Pixels, type RegionMask } from '../src/lib/ai-export/color';
import { farFaces } from '../src/lib/ai-export/joints';
import { buildFluxPrompt, hasMixedWalls, pictureWall, regionShape } from '../src/lib/ai-export/prompt';
import { emptyRoomScene } from '../src/lib/ai-export/scene';
import { FLUX_AZIMUTHS, FLUX_REGION_SHAPES, type FluxScene } from '../src/lib/ai-export/scene-contract';
import { DEFAULT_ROOM } from '../src/lib/room-geometry';
import { FOUR_DIRECTION_VIEWS, roomOrbitRotation } from '../src/lib/room-viewer/view-state';

/** docs/band-wall-20261224.md: the sentences (P3) and far faces (R2) the app has since step 190. */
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

describe('a room with a region or walls of different tiles', () => {
  it('changes no room of one wall tile without a region', () => {
    expect(hasMixedWalls(plain)).toBe(false);
    expect(hasMixedWalls(band)).toBe(true);
    for (const azimuth of FLUX_AZIMUTHS)
      expect(buildFluxPrompt({ ...plain, azimuth })).toBe(buildFluxPrompt(plain));
  });
  it('without the camera’s side (a page opened before) gets the sentences of before, to the letter', () => {
    const text = buildFluxPrompt(band);
    expect(text).toContain(
      'On the back wall, the rectangular area at x 10–90%, y 80–95% of image 0 has black (#151515) matte tiles, ' +
        '600 × 600 mm, grid layout, light grey (#d9d8d2) grout 2 mm; the rest of the back wall keeps its own ' +
        'tiles. Keep this exact black as it appears in image 0; do not warm, yellow or tint it.',
    );
    expect(text).not.toContain('outside that area');
    // The region comes last, as before.
    expect(text.indexOf('On the back wall, the')).toBeGreaterThan(text.indexOf('#ececec'));
    const shaped = band.surfaces.map((s) => (s.box ? { ...s, shape: 'low' as const } : s));
    expect(buildFluxPrompt({ ...band, surfaces: shaped })).toBe(text);
  });
  it('says the region before its wall, whose own colour comes last, and its shape', () => {
    const text = buildFluxPrompt({ ...band, azimuth: 0 });
    const region = text.indexOf('On the back wall, only the rectangle at x 10–90%');
    expect(region).toBeGreaterThan(0);
    expect(text.indexOf('outside that area')).toBeGreaterThan(region);
    const said = FLUX_REGION_SHAPES.map((shape) =>
      buildFluxPrompt({
        ...band,
        azimuth: 0,
        surfaces: band.surfaces.map((s) => (s.box ? { ...s, shape } : s)),
      }),
    );
    expect(said[0]).toContain('only the low horizontal band along the bottom of the wall (x 10–90%');
    expect(new Set(said).size).toBe(FLUX_REGION_SHAPES.length);
  });
  it('names each wall where the camera of the four views shows it', () => {
    expect(FOUR_DIRECTION_VIEWS).toBe(true);
    const { widthMm: w, heightMm: h, depthMm: d } = DEFAULT_ROOM;
    // Each wall's middle from the room's, turned as the viewer turns its camera: x right, z toward the camera.
    const middles = { back: [0, 0, -d / 2], left: [-w / 2, 0, 0], right: [w / 2, 0, 0] } as const;
    expect(h).toBeGreaterThan(0);
    for (const azimuth of FLUX_AZIMUTHS) {
      const camera = roomOrbitRotation({ azimuth, elevation: 0 }).invert();
      const shown = Object.fromEntries(
        Object.entries(middles).map(([face, at]) => {
          const v = new Vector3(...at).applyQuaternion(camera);
          const near = Math.abs(v.x) < 1;
          return [face, near ? (v.z < 0 ? 'back' : undefined) : v.x < 0 ? 'left' : 'right'];
        }),
      );
      for (const face of ['back', 'left', 'right'] as const) {
        expect([azimuth, face, pictureWall(face, azimuth)]).toEqual([azimuth, face, shown[face]]);
        const text = buildFluxPrompt({
          ...band,
          azimuth,
          surfaces: band.surfaces.map((s) => (s.box ? { ...s, faces: [face] } : s)),
        });
        if (shown[face]) expect(text).toContain(`On the ${shown[face]} wall, only`);
        else expect(text).not.toContain('wall, only');
      }
    }
    expect(pictureWall('floor', 90)).toBe('floor');
  });
  it('sends an empty room as before: neither the side nor the shape', () => {
    const now: FluxScene = {
      ...band,
      surfaces: band.surfaces.map((s) => (s.box ? { ...s, shape: 'low' } : s)),
      azimuth: 90,
    };
    for (const mode of ['empty-room', 'placeholders'] as const)
      expect(JSON.stringify(emptyRoomScene(now, mode))).toBe(JSON.stringify({ ...band, fixtures: [], mode }));
    expect(now.azimuth).toBe(90);
    expect(now.surfaces[1].shape).toBe('low');
  });
  it('tells the shapes apart', () => {
    expect(regionShape({ left: 0, right: 1, top: 0.875, bottom: 1 })).toBe('low');
    expect(regionShape({ left: 0, right: 1, top: 0.4, bottom: 0.5 })).toBe('middle');
    expect(regionShape({ left: 0.4, right: 0.6, top: 0, bottom: 1 })).toBe('vertical');
    expect(regionShape({ left: 0.2, right: 0.4, top: 0.3, bottom: 0.5 })).toBe('patch');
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
        { keys: [] },
      ).whole,
    ]).toEqual([1]);
    const soft = run(
      picture((x) => 170 + x / 3),
      { keys: ['face:back'] },
    );
    expect(soft.whole.size).toBe(0);
    expect(soft.places).toBeUndefined();
  });
  it('marks a painted place only on the named walls', () => {
    const patch = picture((x, y) => (x >= 32 && x < 96 && y >= 32 && y < 80 ? 20 : 220));
    expect(run(patch, { keys: [] }).places).toBeUndefined();
    const { whole, places } = run(patch, { keys: ['face:back'] });
    expect(whole.size).toBe(0);
    expect(places?.[50 * W + 60]).toBe(1);
    expect(places?.[140 * W + 140]).toBe(0);
  });
});
