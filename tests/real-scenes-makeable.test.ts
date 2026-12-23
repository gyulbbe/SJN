import { describe, expect, it } from 'vitest';
import type { MaterialVersion, Scene } from '../src/lib/types';
import type { SceneSpec } from './export-photoreal/scene-builder';
import { assertMakeable, designProblems, specProblems, viewProblems } from './real-scenes/makeable';
import { SCENES, SCENE_SEED } from './real-scenes/scenes';

/** What the After of a design can hold (docs/real-scenes-20261223.md 1절). */
const product = (category: string, directions = ['정면'], over: object = {}) =>
  ({
    category,
    usage: 'both',
    installation: 'floor',
    textureAssetIds: category === 'tile' ? ['t'] : [],
    views:
      category === 'tile'
        ? []
        : directions.map((direction) => ({ assetId: 'a', direction, anchor: { x: 0.5, y: 1 } })),
    ...over,
  }) as unknown as MaterialVersion;
const MATERIALS: Record<string, MaterialVersion> = {
  wall: product('tile', [], { usage: 'wall' }),
  floor: product('tile'),
  toilet: product('toilet'),
  shower: product('shower'),
  glass: product('glassPartition'),
  added: product('k-abcdefghij'),
  curtain: product('showerCurtain'),
  topOnly: product('bath', ['위']),
};
const spec = (over: Partial<SceneSpec> = {}): SceneSpec => ({
  id: 's',
  label: 's',
  room: { widthMm: 2400, depthMm: 2400, heightMm: 2400 },
  wall: 'wall',
  floor: 'floor',
  azimuth: 0,
  ...over,
});
const standard = (id: string, kind: string, extra?: Record<string, unknown>) =>
  ({ id, kind, face: 'back', u: 0.5, v: 0.5, widthMm: 400, heightMm: 400, depthMm: 400, extra }) as const;
const placed = (materialId: string, face: 'floor' | 'back' | 'left' | 'right' = 'floor') => ({
  id: 'p-' + materialId,
  materialId,
  face,
  u: 0.5,
  v: 0.5,
});
const rules = (s: SceneSpec) => specProblems(s, MATERIALS).map((p) => `${p.what}:${p.rule}`);

describe('trial specs', () => {
  it('takes photo products of any listed or added kind on the four faces', () => {
    expect(
      rules(
        spec({
          products: [placed('toilet'), placed('shower', 'right'), placed('glass'), placed('added', 'left')],
        }),
      ),
    ).toEqual([]);
  });
  it('names the standard shower and stops', () => {
    const s = spec({
      standard: [standard('basin', 'basin', { basinVariant: 'wall' }), standard('my-shower', 'shower')],
    });
    const problems = specProblems(s, MATERIALS);
    expect(problems.map((p) => p.what)).toEqual(['my-shower']);
    expect(() => assertMakeable('rail-1', problems)).toThrow(/rail-1[\s\S]*my-shower \(standard-model\)/);
    expect(() => assertMakeable('ok', [])).not.toThrow();
  });
  it('takes the three switchable models with the options the screen has, and no others', () => {
    for (const kind of ['toilet', 'basin', 'bath'])
      expect(rules(spec({ standard: [standard('m', kind)] }))).toEqual([]);
    for (const kind of ['mirror', 'mirrorCabinet', 'wallShelf', 'glassPartition', 'faucet'])
      expect(rules(spec({ standard: [standard('m', kind)] }))).toEqual(['m:standard-model']);
    expect(rules(spec({ standard: [standard('m', 'basin', { colorEvidence: {} })] }))).toEqual([
      'm:standard-model',
    ]);
  });
  it('refuses unlisted kinds, tiles as products, unknown materials and top-only photos', () => {
    expect(
      rules(spec({ products: ['curtain', 'floor', 'gone', 'topOnly'].map((id) => placed(id)) })),
    ).toEqual([
      'p-curtain:photo-product',
      'p-floor:photo-product',
      'p-gone:photo-product',
      'p-topOnly:photo-product',
    ]);
  });
  it('checks tile use, the room, wall features, regions and the view', () => {
    expect(rules(spec({ floor: 'wall' }))).toEqual(['floor:tile']);
    expect(rules(spec({ room: { widthMm: 300, depthMm: 2400, heightMm: 2400 } }))).toEqual(['room:room']);
    const NICHE = '00000000-0000-4000-8000-000000000001';
    const niche = {
      version: 1,
      id: NICHE,
      kind: 'closed-niche',
      face: 'back',
      leftMm: 600,
      topMm: 900,
      widthMm: 600,
      heightMm: 300,
      depthMm: 100,
      source: 'user',
    } as const;
    expect(rules(spec({ features: [niche] }))).toEqual([]);
    expect(rules(spec({ features: [{ ...niche, leftMm: 2300 }] }))).toEqual([NICHE + ':wall-feature']);
    const region = {
      face: 'back',
      materialId: 'floor',
      leftMm: 0,
      topMm: 0,
      widthMm: 600,
      heightMm: 600,
    } as const;
    expect(rules(spec({ regions: [region, { ...region, leftMm: 600 }] }))).toEqual([]);
    expect(rules(spec({ regions: [region, { ...region, leftMm: 300 }] }))).toEqual(['region-2:region']);
    expect(rules(spec({ azimuth: 45 }))).toEqual(['view:view']);
    for (const azimuth of [0, 90, 180, 270, 360, -90]) expect(viewProblems({ azimuth })).toEqual([]);
    expect(viewProblems({ azimuth: 0, elevation: 90 })).toHaveLength(1);
  });
});

describe('saved designs', () => {
  const fixture = (materialVersionId: string, kind?: string) => ({
    name: materialVersionId,
    materialVersionId,
    roomPlacement: {
      face: 'floor',
      u: 0.5,
      v: 0.5,
      scale: 1,
      widthMm: 400,
      heightMm: 700,
      imageAspect: 1,
      contentBounds: { left: 0, right: 1, top: 0, bottom: 1 },
    },
    ...(kind ? { reconstruction: { version: 2, kind } } : {}),
  });
  const scene = (...fixtures: ReturnType<typeof fixture>[]) =>
    ({
      room: { kind: 'parametric', version: 1, widthMm: 2400, depthMm: 2400, heightMm: 2400 },
      surfaces: [{ name: '바닥', roomFace: 'floor', kind: 'floor', materialVersionId: 'floor' }],
      fixtures,
    }) as unknown as Scene;
  it('takes a model only as the switch on a photo product of its kind', () => {
    expect(designProblems(scene(fixture('toilet'), fixture('toilet', 'toilet')), MATERIALS)).toEqual([]);
    expect(designProblems(scene(fixture('shower', 'shower')), MATERIALS).map((p) => p.what)).toEqual([
      'shower',
    ]);
    expect(designProblems(scene(fixture('shower', 'basin')), MATERIALS)[0].why).toContain('같은 종류');
  });
});

describe('the 32 scenes of step 187', () => {
  it('has the asked mix, walls, glossy share and views', () => {
    expect(SCENE_SEED).toBe(187187);
    expect(SCENES).toHaveLength(32);
    const count = (of: (s: (typeof SCENES)[number]) => string) =>
      SCENES.reduce<Record<string, number>>((o, s) => ({ ...o, [of(s)]: (o[of(s)] ?? 0) + 1 }), {});
    expect(count((s) => s.group)).toEqual({ layout: 8, pair: 8, shower: 6, bath: 4, model: 3, feature: 3 });
    const views = count((s) => s.view);
    expect(views).toEqual({ front: 20, right: 4, back: 4, left: 4 });
    const walls = count((s) => s.wall);
    for (const n of Object.values(walls)) expect(n).toBeGreaterThanOrEqual(5);
    expect(Object.keys(walls)).toHaveLength(6);
    expect(SCENES.filter((s) => s.wall !== 'natural').length).toBeGreaterThanOrEqual(16);
    expect(new Set(SCENES.map((s) => s.id)).size).toBe(32);
  });
});
