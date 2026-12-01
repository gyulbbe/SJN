import { describe, expect, it, vi } from 'vitest';
import { Box3, Mesh, Texture, Vector3 } from 'three';
import { DEFAULT_ROOM } from '../src/lib/room-geometry';
import { normalizeRoomScene, reprojectRoomScene } from '../src/lib/room-editing';
import { fixtureSlotBox, shownWidthMm, slotObstacles } from '../src/lib/room-slot';
import { freeWallSlot, insidePlace, wallContactPlace } from '../src/lib/room-wall-contact';
import { fitPhotoWidth } from '../src/lib/product-photo-size';
import { buildViewerFixtures, ProductAssetCache } from '../src/lib/room-viewer/fixtures';
import { contactFixture, contactMaterial, contactScene, type ContactCase } from './helpers/fixture-contact';
import type { FixtureInstance, MaterialVersion, Scene } from '../src/lib/types';
import type { RoomDefinition } from '../src/lib/room-types';

/**
 * Backlog item 18 (open issue 13): a photo is drawn at its registered height, so the width it shows
 * is "height × the photo's visible width ÷ visible height", not the registered width. Until step 59
 * the free place of a new product was measured with the registered width: the user's two pictures
 * (docs/plans/pictures/keep-inside-rest/step-56/), kept below with the measure 'registered'. Since
 * step 59 (user decision 12-01) a new product and one the user moves are measured with the width shown;
 * opening a design, another product edited and 기본 배치 keep places as they were.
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
function placeNew(
  room: RoomDefinition,
  scene: Scene,
  fixture: FixtureInstance,
  measure: 'shown' | 'registered' = 'shown',
) {
  const box = fixtureSlotBox(fixture, materials, measure)!;
  const obstacles = slotObstacles(scene, 'floor', materials, [], measure);
  const slot = freeWallSlot(room, fixture, materials, box, obstacles, measure);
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

  it('the free place is measured with the width shown (489, 899); before step 59 registered (400, 1700)', () => {
    expect(fixtureSlotBox(product(SMART, 'smart', 'a'), materials)!.widthMm).toBeCloseTo(489, 0);
    expect(fixtureSlotBox(product(BATH, 'bath', 'a'), materials)!.widthMm).toBeCloseTo(899, 0);
    expect(fixtureSlotBox(product(SMART, 'smart', 'a'), materials, 'registered')!.widthMm).toBe(400);
    expect(fixtureSlotBox(product(BATH, 'bath', 'a'), materials, 'registered')!.widthMm).toBe(1700);
  });
});

describe('picture 1: two 스마트 변기 placed one after the other (2.4 m room)', () => {
  function two(measure: 'shown' | 'registered' = 'shown') {
    const a = first(room2400, SMART, 'smart', 'a');
    const scene = contactScene([a], room2400);
    const b = placeNew(room2400, scene, product(SMART, 'smart', 'b'), measure);
    return { a, b, scene };
  }
  it('before step 59 (registered): 500 mm apart centre to centre, about 11 mm between them as shown', () => {
    const { a, b } = two('registered');
    expect(Math.abs(a.roomPlacement!.u - b.roomPlacement!.u) * room2400.widthMm).toBeCloseTo(500, 0);
    expect(shownGap(room2400, a, b)).toBeCloseTo(11, 0);
  });
  it('now: at least 50 mm between them as shown (550 mm apart, 61 mm between)', () => {
    const { a, b } = two();
    expect(shownGap(room2400, a, b)).toBeGreaterThanOrEqual(50 - 1e-6);
    expect(Math.abs(a.roomPlacement!.u - b.roomPlacement!.u) * room2400.widthMm).toBeCloseTo(550, 0);
  });
});

describe('picture 2: a 스마트 변기 placed next to a 사각 욕조 (3.6 m room)', () => {
  function pair(measure: 'shown' | 'registered' = 'shown') {
    const bath = first(room3600, BATH, 'bath', 'bath');
    const scene = contactScene([bath], room3600);
    const toilet = placeNew(room3600, scene, product(SMART, 'smart', 'toilet'), measure);
    return { bath, toilet };
  }
  it('before step 59 (registered): 1100 mm apart centre to centre, about 406 mm between them as shown', () => {
    const { bath, toilet } = pair('registered');
    expect(Math.abs(bath.roomPlacement!.u - toilet.roomPlacement!.u) * room3600.widthMm).toBeCloseTo(1100, 0);
    expect(shownGap(room3600, bath, toilet)).toBeCloseTo(406, 0);
  });
  it('now: the nearest free place, at most 50 mm + one 50 mm step between them as shown', () => {
    const { bath, toilet } = pair();
    const gap = shownGap(room3600, bath, toilet);
    expect(gap).toBeGreaterThanOrEqual(50 - 1e-6);
    expect(gap).toBeLessThan(100 + 1e-6);
  });
});

describe('what must not change', () => {
  /** Two 스마트 변기 against the back wall saved 500 mm apart (11 mm as shown), one at the left wall. */
  function saved() {
    const a = first(room2400, SMART, 'smart', 'a');
    const b = product(SMART, 'smart', 'b');
    Object.assign(b.roomPlacement!, {
      u: a.roomPlacement!.u - 500 / room2400.widthMm,
      v: a.roomPlacement!.v,
      againstWall: true,
    });
    // At the left wall by the registered width: 200 mm in, its shown width (489) reaches 44 mm past it.
    const c = product(SMART, 'smart', 'c');
    Object.assign(c.roomPlacement!, { u: 0, v: 0.6 });
    Object.assign(c.roomPlacement!, insidePlace(room2400, c, materials, undefined, 'registered'));
    return contactScene([a, b, c], room2400);
  }
  const places = (s: Scene) => s.fixtures.map((f) => ({ ...f.roomPlacement! }));

  it('another product edited keeps every saved place (the drawing again on each edit)', () => {
    const scene = saved();
    const before = places(scene);
    const next = structuredClone(scene);
    next.color.exposure = 0.3;
    normalizeRoomScene(scene, next, materials);
    expect(places(next)).toEqual(before);
  });

  it('a product the user moves to the left wall stops as its photo shows (212 mm in, not 174)', () => {
    const scene = saved();
    const next = structuredClone(scene);
    next.fixtures[2].roomPlacement!.u = 0;
    normalizeRoomScene(scene, next, materials);
    const c = next.fixtures[2];
    const share =
      (c.anchor.x - c.roomPlacement!.contentBounds.left) /
      (c.roomPlacement!.contentBounds.right - c.roomPlacement!.contentBounds.left);
    expect(c.roomPlacement!.u * room2400.widthMm).toBeCloseTo(share * shownWidth(c), 6);
    // The others stay.
    expect(places(next).slice(0, 2)).toEqual(places(scene).slice(0, 2));
  });

  it('the 3D room draws a product kept against its wall where it was (wallContactPlace kept)', () => {
    const scene = saved();
    for (const f of scene.fixtures) {
      const kept = wallContactPlace(room2400, f, materials);
      if (kept) expect(kept).toEqual({ u: f.roomPlacement!.u, v: kept.v });
    }
  });

  it('a standard model and a product without a readable photo area keep the registered box', () => {
    const model = product(SMART, 'smart', 'm');
    model.reconstruction = {
      version: 2,
      kind: 'toilet',
      color: '#fff',
      widthMm: 400,
      heightMm: 520,
      depthMm: 700,
    };
    expect(fixtureSlotBox(model, materials)).toEqual(fixtureSlotBox(model, materials, 'registered'));
    const blank = product(SMART, 'smart', 'x');
    blank.roomPlacement!.contentBounds = { left: 0.5, top: 0.5, right: 0.5, bottom: 0.5 };
    expect(fixtureSlotBox(blank, materials)!.widthMm).toBe(400);
    expect(shownWidthMm({ ...blank.roomPlacement!, imageAspect: 0 })).toBeUndefined();
  });

  it('opening a design keeps every product where it was saved (11 mm apart, 44 mm past a wall as shown)', () => {
    const scene = saved();
    const before = places(scene);
    reprojectRoomScene(scene, materials);
    expect(places(scene)).toEqual(before);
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
