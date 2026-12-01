import { describe, expect, it, vi } from 'vitest';
import { Box3, Mesh, Texture, Vector3 } from 'three';
import { DEFAULT_ROOM } from '../src/lib/room-geometry';
import { reprojectRoomScene } from '../src/lib/room-editing';
import { fixtureSlotBox, slotObstacles } from '../src/lib/room-slot';
import { freeWallSlot, wallContactPlace } from '../src/lib/room-wall-contact';
import { fitPhotoWidth } from '../src/lib/product-photo-size';
import { buildViewerFixtures, ProductAssetCache } from '../src/lib/room-viewer/fixtures';
import { contactFixture, contactMaterial, contactScene, type ContactCase } from './helpers/fixture-contact';
import type { FixtureInstance, MaterialVersion, Scene } from '../src/lib/types';
import type { RoomDefinition } from '../src/lib/room-types';

/**
 * Backlog item 18 (open issue 13), step 58: a front photo is drawn at its registered height, so the
 * width it shows is "height × the photo's visible width ÷ visible height", not the registered width.
 * The free place of a new product is measured with the registered width. The user's two pictures
 * (docs/plans/pictures/keep-inside-rest/step-56/) reproduced; the `it.fails` cases state the wanted
 * behaviour (user decision 12-01: measure with the width shown) and fail today.
 *
 * The products are the local catalog's registered photos, measured 2026-12-01 like
 * productContentBounds (longest side ≤ 1024, alpha > 8; both photos are 320 px, so the bounds are
 * whole pixels): 스마트 변기 정면 shows 489 mm for its
 * registered 400, 사각 욕조 정면 899 mm for 1700.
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
const material = (c: ContactCase, id: string): MaterialVersion => ({ ...contactMaterial(c), id });
const materials: Record<string, MaterialVersion> = {
  smart: material(SMART, 'smart'),
  bath: material(BATH, 'bath'),
};
function product(c: ContactCase, materialId: string, id: string): FixtureInstance {
  const fixture = contactFixture(c, 0.5, 0.55);
  fixture.id = id;
  fixture.materialVersionId = materialId;
  return fixture;
}
/** The width the room shows (mm): the visible part of the photo drawn at the registered height. */
function shownWidth(fixture: FixtureInstance) {
  const p = fixture.roomPlacement!;
  const b = p.contentBounds;
  return fitPhotoWidth(p.heightMm, b, p.imageAspect) * (b.right - b.left) * p.scale;
}
/**
 * A new floor product as the editor places it (editor.tsx): against the wall behind it when that
 * wall has room, its box and the other products' boxes from fixtureSlotBox.
 */
function placeNew(room: RoomDefinition, scene: Scene, fixture: FixtureInstance) {
  const box = fixtureSlotBox(fixture, materials)!;
  const obstacles = slotObstacles(scene, 'floor', materials);
  const slot = freeWallSlot(room, fixture, materials, box, obstacles);
  expect(slot).toBeDefined();
  Object.assign(fixture.roomPlacement!, { u: slot!.u, v: slot!.v, againstWall: true });
  scene.fixtures.push(fixture);
  return fixture;
}
/** The free space between two products along the wall as the room shows them (mm). */
function shownGap(room: RoomDefinition, a: FixtureInstance, b: FixtureInstance) {
  const centre = Math.abs(a.roomPlacement!.u - b.roomPlacement!.u) * room.widthMm;
  return centre - shownWidth(a) / 2 - shownWidth(b) / 2;
}
const room2400: RoomDefinition = { ...DEFAULT_ROOM };
const room3600: RoomDefinition = { ...DEFAULT_ROOM, widthMm: 3600 };
const first = (room: RoomDefinition, c: ContactCase, id: string, fixtureId: string) => {
  const fixture = product(c, id, fixtureId);
  Object.assign(fixture.roomPlacement!, wallContactPlace(room, fixture, materials), { againstWall: true });
  return fixture;
};

describe('the width a front photo shows is not its registered width', () => {
  it('the local 스마트 변기 shows 489 mm (registered 400), the 사각 욕조 899 mm (registered 1700)', () => {
    expect(shownWidth(product(SMART, 'smart', 'a'))).toBeCloseTo(489, 0);
    expect(shownWidth(product(BATH, 'bath', 'a'))).toBeCloseTo(899, 0);
  });

  it('the 3D room (and the AI input drawn from it) shows that width, as the 2D editor sizes it', async () => {
    for (const [c, id, want] of [
      [SMART, 'smart', 489],
      [BATH, 'bath', 899],
    ] as const) {
      const fixture = product(c, id, 'a');
      const box = await viewerBox(contactScene([fixture]), c);
      expect(box.max.x - box.min.x).toBeCloseTo(want, -1);
    }
  });

  it('today: the free place is measured with the registered width (400, 1700)', () => {
    expect(fixtureSlotBox(product(SMART, 'smart', 'a'), materials)!.widthMm).toBe(400);
    expect(fixtureSlotBox(product(BATH, 'bath', 'a'), materials)!.widthMm).toBe(1700);
  });
});

describe('picture 1: two 스마트 변기 placed one after the other (2.4 m room)', () => {
  function two() {
    const a = first(room2400, SMART, 'smart', 'a');
    const scene = contactScene([a], room2400);
    const b = placeNew(room2400, scene, product(SMART, 'smart', 'b'));
    return { a, b, scene };
  }
  it('today: 500 mm apart centre to centre, about 11 mm between them as shown', () => {
    const { a, b } = two();
    expect(Math.abs(a.roomPlacement!.u - b.roomPlacement!.u) * room2400.widthMm).toBeCloseTo(500, 0);
    expect(shownGap(room2400, a, b)).toBeCloseTo(11, 0);
  });
  it.fails('wanted: at least 50 mm between them as shown', () => {
    const { a, b } = two();
    expect(shownGap(room2400, a, b)).toBeGreaterThanOrEqual(50 - 1e-6);
  });
});

describe('picture 2: a 스마트 변기 placed next to a 사각 욕조 (3.6 m room)', () => {
  function pair() {
    const bath = first(room3600, BATH, 'bath', 'bath');
    const scene = contactScene([bath], room3600);
    const toilet = placeNew(room3600, scene, product(SMART, 'smart', 'toilet'));
    return { bath, toilet };
  }
  it('today: 1100 mm apart centre to centre, about 406 mm between them as shown', () => {
    const { bath, toilet } = pair();
    expect(Math.abs(bath.roomPlacement!.u - toilet.roomPlacement!.u) * room3600.widthMm).toBeCloseTo(1100, 0);
    expect(shownGap(room3600, bath, toilet)).toBeCloseTo(406, 0);
  });
  it.fails('wanted: the nearest free place, at most 50 mm + one 50 mm step between them as shown', () => {
    const { bath, toilet } = pair();
    const gap = shownGap(room3600, bath, toilet);
    expect(gap).toBeGreaterThanOrEqual(50 - 1e-6);
    expect(gap).toBeLessThan(100 + 1e-6);
  });
});

describe('what must not change', () => {
  it('opening a design keeps both products where they were saved (even 11 mm apart)', () => {
    const a = first(room2400, SMART, 'smart', 'a');
    const b = product(SMART, 'smart', 'b');
    Object.assign(b.roomPlacement!, {
      u: a.roomPlacement!.u - 500 / room2400.widthMm,
      v: a.roomPlacement!.v,
      againstWall: true,
    });
    const scene = contactScene([a, b], room2400);
    const before = scene.fixtures.map((f) => ({ ...f.roomPlacement! }));
    reprojectRoomScene(scene, materials);
    expect(scene.fixtures.map((f) => ({ ...f.roomPlacement! }))).toEqual(before);
  });
});

/** What shows of the product in the 3D room, seen from the front (mm). */
async function viewerBox(scene: Scene, c: ContactCase) {
  const cache = new ProductAssetCache(async () => undefined);
  vi.spyOn(cache, 'image').mockImplementation(async (id: string) => {
    const photo = c.photos[Number(id.split('-')[1])];
    return {
      texture: new Texture(),
      bounds: photo.bounds,
      aspect: photo.aspect,
      canvas: { width: 100, height: 100 } as HTMLCanvasElement,
    };
  });
  const result = await buildViewerFixtures(scene, materials, async () => undefined, cache);
  result.group.updateMatrixWorld(true);
  const fixture = scene.fixtures[0];
  let plane: Mesh | undefined;
  result.group.children[0].traverse((node) => {
    if (node instanceof Mesh && node.visible && node.userData.viewIndex === fixture.viewIndex) plane = node;
  });
  plane!.geometry.computeBoundingBox();
  const local = plane!.geometry.boundingBox!;
  const b = fixture.roomPlacement!.contentBounds;
  const w = local.max.x - local.min.x,
    h = local.max.y - local.min.y;
  const box = new Box3().setFromPoints(
    [b.left, b.right].flatMap((x) =>
      [b.top, b.bottom].map((y) =>
        new Vector3(local.min.x + x * w, local.max.y - y * h, local.min.z).applyMatrix4(plane!.matrixWorld),
      ),
    ),
  );
  result.dispose();
  cache.dispose();
  return box;
}
