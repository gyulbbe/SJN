import { describe, expect, it, vi } from 'vitest';
import { Box3, Mesh, Texture, Vector3 } from 'three';
import { DEFAULT_ROOM } from '../src/lib/room-geometry';
import { normalizeRoomScene, reprojectRoomScene } from '../src/lib/room-editing';
import {
  boxesClose,
  findFreeSlot,
  fixtureSlotBox,
  shownWidthMm,
  slotBox,
  slotObstacles,
  type PlacedBox,
} from '../src/lib/room-slot';
import { placeLayout } from '../src/lib/fixture-layouts';
import { freeWallSlot, insidePlace } from '../src/lib/room-wall-contact';
import { buildViewerFixtures, ProductAssetCache } from '../src/lib/room-viewer/fixtures';
import { useEditor } from '../src/lib/editor-store';
import { getActiveDesign, normalizeProjectDocument } from '../src/lib/comparison';
import {
  cameraOn,
  contactFixture,
  contactMaterial,
  contactScene,
  CONTACT_CASES,
} from './helpers/fixture-contact';
import {
  DEFAULT_COLOR,
  type FixtureInstance,
  type LegacyProjectDocument,
  type MaterialVersion,
  type Scene,
} from '../src/lib/types';

/**
 * Backlog item 12 (open issue 10): the two limits left by the keep-inside fix of 2026-11-16 (e720fe0).
 * Limit 1 is fixed (step 54): opening a design puts a photo product saved half through a wall inside
 * the room, in memory only; the next edit saves it. The user's note: saved data is not changed
 * directly, a design is put right when it is opened on screen. Limit 2 is fixed (step 55): the free
 * place of a product is measured with the box the room draws (a photo facing a side wall has its
 * depth across), in the editor, the properties panel copy, 기본 배치 and 벽 붙이기 alike.
 *
 * A toilet 370 wide, 640 deep, with 정면·오른쪽·왼쪽·뒤 photos (tests/helpers/fixture-contact.ts), in the
 * default 2400 × 2400 room.
 */
const toilet = CONTACT_CASES[1];
const materials: Record<string, MaterialVersion> = { m: contactMaterial(toilet) };
const VIEW = { 정면: 0, 오른쪽: 1, 왼쪽: 2, 뒤: 3 } as const;
const room = { ...DEFAULT_ROOM };
function floorToilet(view: keyof typeof VIEW, u: number, v = 0.55, id = 'f'): FixtureInstance {
  const fixture = contactFixture(toilet, u, v);
  fixture.id = id;
  fixture.viewIndex = VIEW[view];
  // Placed with that photo: its visible area, aspect and anchor (as createRoomPlacement reads them).
  const photo = toilet.photos[VIEW[view]];
  fixture.anchor = { ...photo.anchor };
  Object.assign(fixture.roomPlacement!, { contentBounds: { ...photo.bounds }, imageAspect: photo.aspect });
  return fixture;
}
/**
 * The footprint's left edge across the room (mm from the left wall), by the registered width: what
 * opening a design keeps (room-wall-contact.ts 'kept', item 18 leaves opening as it was).
 */
function leftEdge(fixture: FixtureInstance) {
  const box = fixtureSlotBox(fixture, materials, 'registered')!;
  const share =
    (fixture.anchor.x - box.contentBounds.left) / (box.contentBounds.right - box.contentBounds.left);
  return fixture.roomPlacement!.u * room.widthMm - share * box.widthMm;
}
/** The same fixture at the place insidePlace gives it. */
function insidePlaced(fixture: FixtureInstance) {
  const at = insidePlace(room, fixture, materials)!;
  fixture.roomPlacement = { ...fixture.roomPlacement!, ...at };
  return fixture;
}
/** What shows of the product in the 3D room, seen from the front (the AI input's view). */
async function viewerBox(scene: Scene) {
  const cache = new ProductAssetCache(async () => undefined);
  vi.spyOn(cache, 'image').mockImplementation(async (id: string) => {
    const photo = toilet.photos[Number(id.split('-')[1])];
    return {
      texture: new Texture(),
      bounds: photo.bounds,
      aspect: photo.aspect,
      canvas: { width: 100, height: 100 } as HTMLCanvasElement,
    };
  });
  const result = await buildViewerFixtures(scene, materials, async () => undefined, cache);
  result.updateView(cameraOn(0));
  result.group.updateMatrixWorld(true);
  // The shown photo plane, cut to what is opaque in it (its contentBounds), in room millimetres.
  const fixture = scene.fixtures[0];
  let plane: Mesh | undefined;
  result.group.children[0].traverse((node) => {
    if (node instanceof Mesh && node.visible && node.userData.viewIndex === fixture.viewIndex) plane = node;
  });
  plane!.geometry.computeBoundingBox();
  const local = plane!.geometry.boundingBox!;
  const bounds = fixture.roomPlacement!.contentBounds;
  const w = local.max.x - local.min.x,
    h = local.max.y - local.min.y;
  const box = new Box3().setFromPoints(
    [bounds.left, bounds.right].flatMap((x) =>
      [bounds.top, bounds.bottom].map((y) =>
        new Vector3(local.min.x + x * w, local.max.y - y * h, local.min.z).applyMatrix4(plane!.matrixWorld),
      ),
    ),
  );
  result.dispose();
  cache.dispose();
  return box;
}
/** A saved project with this scene, as the editor loads it. */
function storedProject(scene: Scene) {
  const stamp = '2026-11-27T00:00:00Z';
  const legacy: LegacyProjectDocument = {
    id: crypto.randomUUID(),
    ownerId: 'local',
    name: '방 밖 제품',
    schemaVersion: 2,
    scene,
    editRevision: 8,
    storageRevision: 3,
    history: { past: [], future: [] },
    viewport: { zoom: 1, pan: { x: 0, y: 0 } },
    createdAt: stamp,
    updatedAt: stamp,
  };
  return normalizeProjectDocument(legacy);
}

describe('limit 1: a product saved half through a wall is put inside the room when the design opens', () => {
  it('opening a design (the read migration) keeps a product inside the room where it was', () => {
    const scene = contactScene([floorToilet('정면', 0.4)]);
    reprojectRoomScene(scene, materials);
    expect(scene.fixtures[0].roomPlacement!.u).toBe(0.4);
    expect(scene.fixtures[0].roomPlacement!.v).toBe(0.55);
  });

  it('a product saved at u 0 is half through the left wall as saved', () => {
    // Its footprint starts 185 mm (half its width) beyond the wall: a place saved before 11-16.
    expect(leftEdge(floorToilet('정면', 0))).toBeLessThan(-100);
  });

  it('opening the design puts it whole inside the room, its edge on the wall', () => {
    const scene = contactScene([floorToilet('정면', 0)]);
    reprojectRoomScene(scene, materials);
    expect(leftEdge(scene.fixtures[0])).toBeGreaterThanOrEqual(-1e-6);
    expect(leftEdge(scene.fixtures[0])).toBeLessThan(1);
    // Front to back it was inside already: unchanged.
    expect(scene.fixtures[0].roomPlacement!.v).toBe(0.55);
  });

  it('one facing a side wall goes in by its depth; one at the right wall and one on a wall go in too', () => {
    const side = contactScene([floorToilet('오른쪽', 0)]);
    reprojectRoomScene(side, materials);
    expect(side.fixtures[0].roomPlacement!.u * room.widthMm).toBeCloseTo(320, 6);
    const right = contactScene([floorToilet('정면', 1)]);
    reprojectRoomScene(right, materials);
    expect(right.fixtures[0].roomPlacement!.u).toBeLessThan(1);
    expect(right.fixtures[0].roomPlacement!.u).toBe(insidePlaced(floorToilet('정면', 1)).roomPlacement!.u);
    const wall = floorToilet('정면', 0, 0.5);
    wall.roomPlacement!.face = 'back';
    const onWall = contactScene([wall]);
    reprojectRoomScene(onWall, materials);
    expect(onWall.fixtures[0].roomPlacement!.u).toBeGreaterThan(0);
  });

  it('a standard model and a product whose material is not read yet keep their place', () => {
    const model = floorToilet('정면', 0);
    model.reconstruction = {
      version: 2,
      kind: 'toilet',
      color: '#fff',
      widthMm: 400,
      heightMm: 750,
      depthMm: 680,
    };
    const standard = contactScene([model]);
    reprojectRoomScene(standard, materials);
    // Its own fit (fitReconstructionFootprint) as before step 54, checked against the old migration.
    expect(standard.fixtures[0].roomPlacement!.u * room.widthMm).toBeCloseTo(185, 6);
    const inRoom = contactScene([
      { ...structuredClone(model), roomPlacement: { ...model.roomPlacement!, u: 0.4 } },
    ]);
    reprojectRoomScene(inRoom, materials);
    expect(inRoom.fixtures[0].roomPlacement!.u).toBe(0.4);
    const unread = contactScene([floorToilet('정면', 0)]);
    reprojectRoomScene(unread, {});
    expect(unread.fixtures[0].roomPlacement!.u).toBe(0);
    // Its material arrives: then it goes in.
    reprojectRoomScene(unread, materials);
    expect(leftEdge(unread.fixtures[0])).toBeGreaterThanOrEqual(-1e-6);
  });

  it('the 2D drawing is that of the new place, and the 3D room (the AI input) stands it where it did', async () => {
    const opened = contactScene([floorToilet('정면', 0)]);
    reprojectRoomScene(opened, materials);
    // 2D: drawn exactly as a product placed there and drawn again.
    const fresh = contactScene([insidePlaced(floorToilet('정면', 0))]);
    reprojectRoomScene(fresh, materials);
    expect(opened.fixtures[0].position).toEqual(fresh.fixtures[0].position);
    expect(opened.fixtures[0].width).toBe(fresh.fixtures[0].width);
    // 3D: the viewer already moved the old place in when it drew it; now it needs no move, same spot.
    const [before, after] = [
      await viewerBox(contactScene([floorToilet('정면', 0)])),
      await viewerBox(opened),
    ];
    expect(after.min.x).toBeCloseTo(before.min.x, 3);
    expect(after.max.x).toBeCloseTo(before.max.x, 3);
    expect(after.min.z).toBeCloseTo(before.min.z, 3);
    expect(after.min.x).toBeGreaterThanOrEqual(-room.widthMm / 2 - 1);
  });

  it('opening saves nothing (no new revision, still "saved"); the next edit saves the place inside', () => {
    const raw = storedProject(contactScene([floorToilet('정면', 0)])),
      kept = structuredClone(raw);
    const st = useEditor.getState();
    st.load(raw);
    st.initializeUsage(materials);
    expect(raw).toEqual(kept);
    const project = () => useEditor.getState().project!;
    const opened = () => getActiveDesign(project())!.scene.fixtures[0];
    expect(project().editRevision).toBe(8);
    expect(useEditor.getState().saveStatus).toBe('saved');
    expect(getActiveDesign(project())!.history.past).toHaveLength(0);
    expect(leftEdge(opened())).toBeGreaterThanOrEqual(-1e-6);
    // An ordinary edit elsewhere: the place inside goes with it.
    useEditor.getState().change((s) => (s.color.exposure = 0.4));
    expect(project().editRevision).toBeGreaterThan(8);
    expect(useEditor.getState().saveStatus).not.toBe('saved');
    expect(leftEdge(opened())).toBeGreaterThanOrEqual(-1e-6);
  });
});

describe('limit 2: the free place of a product is measured with the box the room draws', () => {
  // The editor places a new floor product like this (editor.tsx, a product added from the panel): its
  // box (fixtureSlotBox), the other products' boxes, the nearest free place.
  function editorSlot(fixture: FixtureInstance, others: FixtureInstance[]) {
    const scene = contactScene([...others, fixture]);
    const box = fixtureSlotBox(fixture, materials)!;
    const obstacles = slotObstacles(scene, 'floor', materials, [fixture.id]);
    return { slot: findFreeSlot(room, 'floor', box, obstacles), obstacles, box };
  }
  // A front toilet 480 mm right of the default place: free for a 370-wide box (185 + 185 + 50 = 420),
  // not for a box 640 across (320 + 185 + 50 = 555).
  const neighbour = () => floorToilet('정면', 0.5 + 480 / room.widthMm, 0.55, 'other');
  /** The footprint as the 3D room stands it: a side-facing photo has its depth across, centred. */
  function drawn(fixture: FixtureInstance, measure: 'shown' | 'registered' = 'shown'): PlacedBox {
    const box = slotBox(fixture.roomPlacement!, fixture.anchor, toilet.depthMm);
    const p = fixture.roomPlacement!;
    // Across: as wide as its photo shows (item 18), or the registered width (depth for a side photo).
    const shown = measure === 'shown' ? shownWidthMm(p)! : undefined;
    if (fixture.viewIndex % 3 === 0) return { ...box, widthMm: shown ?? box.widthMm, u: p.u, v: p.v };
    return {
      ...box,
      widthMm: shown ?? box.depthMm,
      depthMm: box.widthMm,
      anchor: { x: 0.5, y: 0.5 },
      contentBounds: { left: 0, top: 0, right: 1, bottom: 1 },
      u: p.u,
      v: p.v,
    };
  }

  it('a new front-facing toilet takes the default place, clear of the neighbour (unchanged)', () => {
    const { slot, obstacles } = editorSlot(floorToilet('정면', 0.5, 0.55, 'new'), [neighbour()]);
    expect(slot.status).toBe('default');
    const box = fixtureSlotBox(floorToilet('정면', slot.u, slot.v, 'new'), materials)!;
    expect(boxesClose(room, 'floor', { ...box, u: slot.u, v: slot.v }, obstacles[0])).toBe(false);
  });

  it('a toilet facing a side wall is boxed across as its side photo shows, 370 front to back', () => {
    // Registered (before item 18): its 640 depth across.
    for (const view of ['오른쪽', '왼쪽'] as const) {
      const box = fixtureSlotBox(floorToilet(view, 0.5), materials, 'registered')!;
      expect([box.widthMm, box.depthMm]).toEqual([toilet.depthMm, toilet.widthMm]);
      expect(box.anchor).toEqual({ x: 0.5, y: 0.5 });
    }
    // Shown (item 18, the default): its side photo drawn 660 mm tall shows 612 (오른쪽) and 614 (왼쪽).
    for (const [view, across] of [
      ['오른쪽', 612.3],
      ['왼쪽', 613.8],
    ] as const) {
      const box = fixtureSlotBox(floorToilet(view, 0.5), materials)!;
      expect(box.widthMm).toBeCloseTo(across, 1);
      expect(box.depthMm).toBe(toilet.widthMm);
      expect(box.anchor).toEqual({ x: 0.5, y: 0.5 });
    }
    // 정면·뒤: as wide as they show (387, 388), the registered depth front to back.
    for (const [view, across] of [
      ['정면', 387.0],
      ['뒤', 388.3],
    ] as const) {
      const box = fixtureSlotBox(floorToilet(view, 0.5), materials)!;
      expect(box.widthMm).toBeCloseTo(across, 1);
      expect(box.depthMm).toBe(toilet.depthMm);
    }
    // Kept places (opening) at the left wall: 320 mm (half its depth) in; moved by the user: 306.
    expect(insidePlace(room, floorToilet('오른쪽', 0), materials)!.u * room.widthMm).toBeCloseTo(320, 6);
    const shown = insidePlace(room, floorToilet('오른쪽', 0), materials, undefined, 'shown')!;
    expect(shown.u * room.widthMm).toBeCloseTo(612.3 / 2, 1);
    // A product whose material is not read yet is not turned (its photo's angle unknown).
    expect(fixtureSlotBox(floorToilet('오른쪽', 0.5), {})!.depthMm).toBe(toilet.widthMm / 2);
  });

  it('a new toilet facing a side wall keeps 50 mm from the neighbour with its depth across', () => {
    const { slot, obstacles } = editorSlot(floorToilet('오른쪽', 0.5, 0.55, 'new'), [neighbour()]);
    expect(slot.status).toBe('moved');
    const at = drawn(floorToilet('오른쪽', slot.u, slot.v, 'new'));
    expect(boxesClose(room, 'floor', at, obstacles[0])).toBe(false);
  });

  it('a new front toilet keeps 50 mm from a neighbour facing a side wall (its box as drawn)', () => {
    const side = floorToilet('오른쪽', 0.5 + 480 / room.widthMm, 0.55, 'other');
    const { slot } = editorSlot(floorToilet('정면', 0.5, 0.55, 'new'), [side]);
    expect(slot.status).toBe('moved');
    const at = drawn(floorToilet('정면', slot.u, slot.v, 'new'));
    expect(boxesClose(room, 'floor', at, drawn(side))).toBe(false);
  });

  it('a copy in the properties panel goes clear of the original as drawn (inspector.tsx)', () => {
    const original = floorToilet('오른쪽', 0.5, 0.55, 'a');
    const scene = contactScene([original]);
    const box = fixtureSlotBox(original, materials)!;
    const slot = findFreeSlot(room, 'floor', box, slotObstacles(scene, 'floor', materials), {
      defaultSlot: { u: 0.5, v: 0.55 },
    });
    expect(slot.status).toBe('moved');
    const at = drawn(floorToilet('오른쪽', slot.u, slot.v, 'b'));
    expect(boxesClose(room, 'floor', at, drawn(original))).toBe(false);
  });

  it('기본 배치 keeps a new product clear of a kept product facing a side wall (fixture-layouts.ts)', () => {
    const side = floorToilet('오른쪽', 0.5, 0.55, 'kept');
    const material = materials.m;
    const result = placeLayout({
      room,
      aspect: 1.5,
      registeredRoom: { ...room },
      items: [
        {
          item: {
            materialId: material.materialId,
            face: 'floor',
            u: 0.5 + 480 / room.widthMm,
            v: 0.55,
            scale: 1,
            rotation: 0,
            direction: '정면',
            color: { ...DEFAULT_COLOR },
            shadow: { x: 0, y: 0, opacity: 0, blur: 0, scale: 1 },
          },
          material,
          viewIndex: 0,
          imageAspect: toilet.photos[0].aspect,
          contentBounds: { ...toilet.photos[0].bounds },
        },
      ],
      kept: [side],
      materials,
      newId: () => 'new',
    });
    const placed = result.fixtures[0]!;
    expect(placed.roomPlacement!.u).not.toBe(0.5 + 480 / room.widthMm);
    // 기본 배치 keeps the registered width (item 18: the registered layouts were made with it).
    expect(boxesClose(room, 'floor', drawn(placed, 'registered'), drawn(side, 'registered'))).toBe(false);
  });

  it('벽 붙이기: side toilets along the left wall are spaced by their 370 mm front to back', () => {
    // A toilet facing 오른쪽 has its back on the left wall. One stands there at v 0.5; a new one is
    // wanted 450 mm in front of it: free for 370 front to back (185 + 185 + 50 = 420), not for 640.
    const kept = floorToilet('오른쪽', 320 / room.widthMm, 0.5, 'kept');
    kept.roomPlacement!.againstWall = true;
    const scene = contactScene([kept]);
    const fresh = floorToilet('오른쪽', 0.5, 0.5 + 450 / room.depthMm, 'new');
    const box = fixtureSlotBox(fresh, materials)!;
    const slot = freeWallSlot(room, fresh, materials, box, slotObstacles(scene, 'floor', materials))!;
    expect(slot.status).toBe('default');
    expect(slot.u * room.widthMm).toBeCloseTo(320, 6);
    expect(slot.v).toBeCloseTo(0.5 + 450 / room.depthMm, 6);
  });

  it('products already placed keep their place when the design opens or another product is edited', () => {
    // Two toilets saved closer than the new measure allows (the side one is 640 across).
    const side = floorToilet('오른쪽', 0.5, 0.55, 'side');
    const scene = contactScene([side, neighbour()]);
    const places = (s: Scene) => s.fixtures.map((f) => [f.roomPlacement!.u, f.roomPlacement!.v]);
    const before = places(scene);
    reprojectRoomScene(scene, materials);
    expect(places(scene)).toEqual(before);
    const next = structuredClone(scene);
    next.color.exposure = 0.3;
    normalizeRoomScene(scene, next, materials);
    expect(places(next)).toEqual(before);
  });
});
