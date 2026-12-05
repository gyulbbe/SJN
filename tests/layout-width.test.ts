import { mkdirSync, writeFileSync } from 'node:fs';
import { afterAll, describe, expect, it, vi } from 'vitest';
import { Mesh, Plane, Ray, Texture, Vector2, Vector3, Raycaster, type PerspectiveCamera } from 'three';
import { createRoomCamera } from '../src/lib/room-geometry';
import { buildViewerFixtures, ProductAssetCache } from '../src/lib/room-viewer/fixtures';
import { createRoomViewCamera, defaultRoomView } from '../src/lib/room-viewer/view-state';
import { DEFAULT_ROOM } from '../src/lib/room-geometry';
import { layoutItemsFromScene, placeLayout, type PreparedItem } from '../src/lib/fixture-layouts';
import { fixtureSlotBox, shownWidthMm, slotObstacles } from '../src/lib/room-slot';
import { freeWallSlot, wallContactPlace } from '../src/lib/room-wall-contact';
import { contactFixture, contactMaterial, type ContactCase } from './helpers/fixture-contact';
import type { FixtureInstance, MaterialVersion, Scene } from '../src/lib/types';
import type { RoomDefinition } from '../src/lib/room-types';

/**
 * Open issue 13-a (docs/layout-width-20261205.md): 기본 배치 measures photo products with their
 * registered width, a new product from the panel with the width its photo shows (since 2026-12-01).
 * A layout is registered from a scene placed from the panel, then pressed in rooms of other sizes,
 * with the app's rule ('registered') and the trial candidates L1 ('shown') and L2 ('between').
 *
 * The products are the local catalog's registered photos (tests/front-photo-width.test.ts):
 * 스마트 변기 정면 shows 489 mm for its registered 400, 사각 욕조 정면 899 mm for 1700.
 */
const SMART: ContactCase = {
  name: '스마트 변기',
  category: 'toilet',
  widthMm: 400,
  heightMm: 520,
  depthMm: 700,
  photos: [
    {
      direction: '정면',
      bounds: { left: 71 / 320, top: 77 / 320, right: 276 / 320, bottom: 295 / 320 },
      aspect: 1,
      anchor: { x: 0.5, y: 0.97 },
    },
  ],
};
const BATH: ContactCase = {
  name: '사각 욕조',
  category: 'bath',
  widthMm: 1700,
  heightMm: 560,
  depthMm: 750,
  photos: [
    {
      direction: '정면',
      bounds: { left: 18 / 320, top: 85 / 320, right: 302 / 320, bottom: 262 / 320 },
      aspect: 1,
      anchor: { x: 0.5, y: 0.97 },
    },
  ],
};
const material = (c: ContactCase, id: string): MaterialVersion => {
  const m = contactMaterial(c);
  return {
    ...m,
    id,
    materialId: `${id}-material`,
    scope: 'shared',
    views: m.views.map((view, i) => ({ ...view, assetId: `${id}-photo-${i}` })),
  };
};
const materials: Record<string, MaterialVersion> = {
  smart: material(SMART, 'smart'),
  bath: material(BATH, 'bath'),
};
const cases: Record<string, ContactCase> = { smart: SMART, bath: BATH };
const room = (widthMm: number): RoomDefinition => ({ ...DEFAULT_ROOM, widthMm });
let next = 0;
function product(id: string): FixtureInstance {
  const fixture = contactFixture(cases[id]!, 0.5, 0.55);
  fixture.id = `f${next++}`;
  fixture.materialVersionId = id;
  return fixture;
}
/** A new floor product from the panel (editor.tsx): against the wall behind, measured as shown. */
function placeNew(r: RoomDefinition, scene: Scene, id: string) {
  const fixture = product(id);
  const box = fixtureSlotBox(fixture, materials, 'shown')!;
  const obstacles = slotObstacles(scene, 'floor', materials, [], 'shown');
  const slot =
    freeWallSlot(r, fixture, materials, box, obstacles, 'shown') ??
    ({ ...wallContactPlace(r, fixture, materials, 'back', 'shown')! } as { u: number; v: number });
  Object.assign(fixture.roomPlacement!, { u: slot.u, v: slot.v, againstWall: true });
  scene.fixtures.push(fixture);
  return fixture;
}
const sceneOf = (r: RoomDefinition, fixtures: FixtureInstance[] = []): Scene =>
  ({ room: r, fixtures }) as unknown as Scene;
function panel(r: RoomDefinition, ids: string[], kept: FixtureInstance[] = []) {
  const scene = sceneOf(r, [...kept]);
  for (const id of ids) placeNew(r, scene, id);
  return scene.fixtures;
}
/** What the person sees along the back wall: gaps between neighbours and to the side walls (mm). */
function along(r: RoomDefinition, fixtures: FixtureInstance[]) {
  const spans = fixtures
    .map((f) => {
      // The anchor stands at u; its share of the visible part is left of it (room-slot.ts extent).
      const p = f.roomPlacement!;
      const b = p.contentBounds!;
      const share = (f.anchor.x - b.left) / (b.right - b.left);
      const width = shownWidthMm(p)!,
        at = p.u * r.widthMm;
      return { name: f.name, left: at - share * width, right: at + (1 - share) * width };
    })
    .sort((a, b) => a.left - b.left);
  if (!spans.length) return { centres: [], gaps: [], leftWall: NaN, rightWall: NaN };
  const gaps = spans.slice(1).map((s, i) => Math.round(s.left - spans[i]!.right));
  return {
    centres: fixtures.map((f) => Math.round(f.roomPlacement!.u * r.widthMm)),
    gaps,
    leftWall: Math.round(spans[0]!.left),
    rightWall: Math.round(r.widthMm - spans.at(-1)!.right),
  };
}
type Measure = 'registered' | 'shown' | 'between';
function press(
  registered: RoomDefinition,
  scene: FixtureInstance[],
  to: RoomDefinition,
  measure: Measure,
  kept: FixtureInstance[] = [],
) {
  const { items } = layoutItemsFromScene({ fixtures: scene }, materials);
  const byMaterial = Object.fromEntries(Object.values(materials).map((m) => [m.materialId, m]));
  const prepared: PreparedItem[] = items.map((item) => {
    const m = byMaterial[item.materialId]!;
    const c = cases[m.id]!;
    return {
      item,
      material: m,
      viewIndex: 0,
      imageAspect: c.photos[0]!.aspect,
      contentBounds: { ...c.photos[0]!.bounds },
    };
  });
  const result = placeLayout({
    room: to,
    aspect: 1.5,
    registeredRoom: {
      widthMm: registered.widthMm,
      depthMm: registered.depthMm,
      heightMm: registered.heightMm,
    },
    items: prepared,
    kept,
    materials,
    newId: () => `p${next++}`,
    ...(measure === 'registered' ? {} : { measure }),
  });
  return { ...result, view: along(to, [...kept, ...result.fixtures]) };
}

const A1 = { from: room(2400), ids: ['smart', 'smart'] };
const A2 = { from: room(3600), ids: ['bath', 'smart'] };
const rows: Record<string, unknown>[] = [];
function row(name: string, from: RoomDefinition, ids: string[], to: RoomDefinition, kept?: string[]) {
  const registered = panel(from, ids);
  const keptFixtures = kept ? panel(to, kept).map((f) => ({ ...f, locked: true })) : [];
  const out: Record<string, unknown> = { case: name, to: to.widthMm };
  for (const measure of ['registered', 'shown', 'between'] as const) {
    const r = press(from, registered, to, measure, keptFixtures);
    out[measure] = { ...r.view, crowded: r.crowded, tooBig: r.tooBig };
  }
  // The same products placed one after another from the panel in this room (around the kept one).
  out.panel = along(to, panel(to, ids, keptFixtures));
  rows.push(out);
  return out as Record<Measure | 'panel', ReturnType<typeof along> & { crowded: string[] }>;
}
/** Today the photos overlap; both candidates keep the panel's 50 mm, not 100 mm more than the panel. */
function overlapsToday(out: ReturnType<typeof row>) {
  expect(Math.min(...out.registered.gaps)).toBeLessThan(0);
  for (const measure of ['shown', 'between'] as const) {
    expect(Math.min(...out[measure].gaps)).toBeGreaterThanOrEqual(50);
    expect(Math.max(...out[measure].gaps)).toBeLessThanOrEqual(Math.max(...out.panel.gaps) + 100);
    expect(out[measure].leftWall).toBeGreaterThanOrEqual(0);
    expect(out[measure].rightWall).toBeGreaterThanOrEqual(0);
    expect(out[measure].crowded).toEqual([]);
  }
}

describe('13-a: 기본 배치를 다른 크기의 방에 놓으면 (지금 = 등록 가로)', () => {
  it('A1 스마트 변기 둘(2.4m에서 등록)', () => {
    const same = row('A1', A1.from, A1.ids, room(2400));
    // The registered room: exactly where registered, whatever the measure.
    expect(same.registered.centres).toEqual(same.shown.centres);
    expect(same.between.centres).toEqual(same.shown.centres);
    // 31 and 26 mm overlapping today (centres 458 and 463 mm apart for photos 489 mm wide).
    overlapsToday(row('A1', A1.from, A1.ids, room(2000)));
    overlapsToday(row('A1', A1.from, A1.ids, room(1800)));
  });
  it('A2 사각 욕조 + 스마트 변기(3.6m에서 등록)', () => {
    const same = row('A2', A2.from, A2.ids, room(3600));
    expect(same.registered.centres).toEqual(same.shown.centres);
    // The bath's registered 1700 mm keeps the toilet only 850 mm from its centre: 37 and 162 mm into it.
    overlapsToday(row('A2', A2.from, A2.ids, room(3000)));
    overlapsToday(row('A2', A2.from, A2.ids, room(2400)));
  });
  it('A3 A1 배치를 잠근 스마트 변기가 있는 2.4m 방에', () => {
    // Around the kept one by its registered 400 mm: one 39 mm into it, one 11 mm from it.
    overlapsToday(row('A3', A1.from, A1.ids, room(2400), ['smart']));
  });
  it('A4 왼쪽 벽 가까이 등록한 스마트 변기(2.4m) → 1.8m', () => {
    // Placed from the panel, then dragged left until its visible left edge is 20 mm from the wall.
    const from = room(2400);
    const [toilet] = panel(from, ['smart']);
    const p = toilet!.roomPlacement!;
    const share =
      (toilet!.anchor.x - p.contentBounds!.left) / (p.contentBounds!.right - p.contentBounds!.left);
    p.u = (20 + share * shownWidthMm(p)!) / from.widthMm;
    for (const to of [room(1800), room(1600)]) {
      const out: Record<string, unknown> = { case: 'A4', to: to.widthMm };
      for (const measure of ['registered', 'shown', 'between'] as const) {
        const r = press(from, [toilet!], to, measure);
        out[measure] = { ...r.view, crowded: r.crowded, tooBig: r.tooBig };
      }
      rows.push(out);
      const view = out as Record<Measure, ReturnType<typeof along>>;
      // Today (and L2, the walls by the registered width) its photo stands 38–39 mm past the wall.
      expect(view.registered.leftWall).toBeLessThan(-30);
      expect(view.between.leftWall).toBe(view.registered.leftWall);
      expect(view.shown.leftWall).toBeGreaterThanOrEqual(0);
    }
  });
  it('A5 사각 욕조 하나(3.6m) → 1.6m 방(등록 가로 1700은 넘고 보이는 폭 899는 들어감)', () => {
    const from = room(3600);
    const registered = panel(from, ['bath']);
    const out: Record<string, unknown> = { case: 'A5', to: 1600 };
    for (const measure of ['registered', 'shown', 'between'] as const) {
      const r = press(from, registered, room(1600), measure);
      out[measure] = r.fixtures.length ? { ...r.view, tooBig: r.tooBig } : { tooBig: r.tooBig };
    }
    out.panel = along(room(1600), panel(room(1600), ['bath']));
    rows.push(out);
    // Today (and L2) it is left out as bigger than the room; the panel places it, and so does L1.
    expect((out.registered as { tooBig: string[] }).tooBig).toEqual(['사각 욕조']);
    expect((out.between as { tooBig: string[] }).tooBig).toEqual(['사각 욕조']);
    expect((out.shown as ReturnType<typeof along>).centres).toEqual(
      (out.panel as ReturnType<typeof along>).centres,
    );
  });
});

/**
 * 13-b: the gap the 3D room shows between two photo planes. Each plane's visible part (its content
 * bounds) in world millimetres, then the left product's right edge carried along the camera's ray to
 * the right product's plane: the gap there, in millimetres, against the number the editor keeps.
 */
async function visibleParts(scene: Scene) {
  const cache = new ProductAssetCache(async () => undefined);
  vi.spyOn(cache, 'image').mockImplementation(async (id: string) => {
    const [material, , index] = id.split('-');
    const photo = cases[material!]!.photos[Number(index)]!;
    return {
      texture: new Texture(),
      bounds: photo.bounds,
      aspect: photo.aspect,
      canvas: { width: 100, height: 100 } as HTMLCanvasElement,
    };
  });
  const result = await buildViewerFixtures(scene, materials, async () => undefined, cache);
  result.group.updateMatrixWorld(true);
  const parts = scene.fixtures.map((fixture, i) => {
    let plane: Mesh | undefined;
    result.group.children[i]!.traverse((node) => {
      if (node instanceof Mesh && node.visible && node.userData.viewIndex === fixture.viewIndex) plane = node;
    });
    plane!.geometry.computeBoundingBox();
    const local = plane!.geometry.boundingBox!;
    const b = fixture.roomPlacement!.contentBounds!;
    const w = local.max.x - local.min.x,
      h = local.max.y - local.min.y;
    const at = (x: number, y: number) =>
      new Vector3(local.min.x + x * w, local.max.y - y * h, local.min.z).applyMatrix4(plane!.matrixWorld);
    return {
      name: fixture.name,
      leftTop: at(b.left, b.top),
      leftBottom: at(b.left, b.bottom),
      rightTop: at(b.right, b.top),
      rightBottom: at(b.right, b.bottom),
    };
  });
  result.dispose();
  return parts;
}
/** The gap (mm) between `a`'s right edge and `b`'s left edge as `camera` shows it, at `b`'s plane. */
function seenGap(
  camera: PerspectiveCamera,
  a: Awaited<ReturnType<typeof visibleParts>>[number],
  b: typeof a,
) {
  camera.updateMatrixWorld(true);
  const caster = new Raycaster();
  return Math.min(
    ...(['Top', 'Bottom'] as const).map((side) => {
      const edge = a[`right${side}`].clone().project(camera);
      caster.setFromCamera(new Vector2(edge.x, edge.y), camera);
      const plane = new Plane(new Vector3(0, 0, 1), -b[`left${side}`].z);
      const hit = (caster.ray as Ray).intersectPlane(plane, new Vector3())!;
      return b[`left${side}`].x - hit.x;
    }),
  );
}
describe('13-b: 비스듬히 찍힌 사각 욕조 옆 변기(3.6m 방, 패널로)', () => {
  it('3D 정면에서 보이는 틈과 숫자 틈', async () => {
    const r = room(3600);
    const fixtures = panel(r, ['bath', 'smart']);
    const numeric = along(r, fixtures).gaps[0]!;
    const [bath, toilet] = await visibleParts(sceneOf(r, fixtures));
    const viewer = createRoomViewCamera(r, 16 / 9, defaultRoomView());
    const editor = createRoomCamera(r);
    const out = {
      case: 'B',
      numeric,
      planesZ: [Math.round(bath!.rightBottom.z), Math.round(toilet!.leftBottom.z)],
      planeGapAtOwnDepth: Math.round(toilet!.leftBottom.x - bath!.rightBottom.x),
      viewer: Math.round(seenGap(viewer, bath!, toilet!)),
      editor3d: Math.round(seenGap(editor, bath!, toilet!)),
    };
    rows.push(out);
    console.log(JSON.stringify(out));
    // Both photos stand against the back wall: the 3D room shows the gap the editor keeps.
    expect(Math.abs(out.viewer - numeric)).toBeLessThanOrEqual(1);
    expect(Math.abs(out.editor3d - numeric)).toBeLessThanOrEqual(1);
  });
});

// The numbers of every case (docs/layout-width-20261205.md 5절).
afterAll(() => {
  mkdirSync('test-results/layout-width', { recursive: true });
  writeFileSync('test-results/layout-width/repro.json', JSON.stringify(rows, null, 1));
});
