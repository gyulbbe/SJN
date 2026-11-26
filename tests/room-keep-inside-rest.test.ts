import { describe, expect, it, vi } from 'vitest';
import { Box3, Mesh, Texture, Vector3 } from 'three';
import { DEFAULT_ROOM } from '../src/lib/room-geometry';
import { reprojectRoomScene } from '../src/lib/room-editing';
import { boxesClose, findFreeSlot, fixtureSlotBox, slotBox, slotObstacles } from '../src/lib/room-slot';
import { insidePlace } from '../src/lib/room-wall-contact';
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
import type { FixtureInstance, LegacyProjectDocument, MaterialVersion, Scene } from '../src/lib/types';

/**
 * Backlog item 12 (open issue 10): the two limits left by the keep-inside fix of 2026-11-16 (e720fe0).
 * Limit 1 is fixed (step 54): opening a design puts a photo product saved half through a wall inside
 * the room, in memory only; the next edit saves it. The user's note: saved data is not changed
 * directly, a design is put right when it is opened on screen. The `it.fails` case of limit 2 states
 * the behaviour wanted and fails today; it turns into an ordinary case when that limit is fixed.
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
  return fixture;
}
/** The footprint's left edge across the room (mm from the left wall), as the slot box has it. */
function leftEdge(fixture: FixtureInstance) {
  const box = fixtureSlotBox(fixture, materials)!;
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

describe('limit 2: the free place of a new product is measured with its registered width', () => {
  // The editor places a new floor product like this (editor.tsx, a product added from the panel): its box
  // from the placement and the material's depth, the other products' boxes, the nearest free place.
  function editorSlot(fixture: FixtureInstance, others: FixtureInstance[]) {
    const scene = contactScene([...others, fixture]);
    const box = slotBox(fixture.roomPlacement!, fixture.anchor, toilet.depthMm);
    const obstacles = slotObstacles(scene, 'floor', materials, [fixture.id]);
    return { slot: findFreeSlot(room, 'floor', box, obstacles), obstacles };
  }
  // A front toilet 480 mm right of the default place: free for a 370-wide box (185 + 185 + 50 = 420),
  // not for a box 640 across (320 + 185 + 50 = 555).
  const neighbour = () => floorToilet('정면', 0.5 + 480 / room.widthMm, 0.55, 'other');

  it('today: a new front-facing toilet takes the default place, clear of the neighbour', () => {
    const { slot, obstacles } = editorSlot(floorToilet('정면', 0.5, 0.55, 'new'), [neighbour()]);
    expect(slot.status).toBe('default');
    const box = fixtureSlotBox(floorToilet('정면', slot.u, slot.v, 'new'), materials)!;
    expect(boxesClose(room, 'floor', { ...box, u: slot.u, v: slot.v }, obstacles[0])).toBe(false);
  });

  it('today: a new toilet facing a side wall (its 오른쪽 photo) is measured 370 across, not its 640 depth', () => {
    const side = floorToilet('오른쪽', 0.5, 0.55, 'new');
    expect(fixtureSlotBox(side, materials)!.widthMm).toBe(toilet.widthMm);
    // insidePlace already turns it: at the left wall its anchor stops 320 mm (half its depth) in.
    expect(insidePlace(room, floorToilet('오른쪽', 0), materials)!.u * room.widthMm).toBeCloseTo(320, 6);
  });

  it.fails(
    'wanted: a new toilet facing a side wall keeps 50 mm from the neighbour with its depth across',
    () => {
      const { slot, obstacles } = editorSlot(floorToilet('오른쪽', 0.5, 0.55, 'new'), [neighbour()]);
      // Its footprint as the room draws it: 640 across, 370 front to back.
      const turned = { ...fixtureSlotBox(floorToilet('오른쪽', slot.u, slot.v, 'new'), materials)! };
      [turned.widthMm, turned.depthMm] = [turned.depthMm, turned.widthMm];
      turned.anchor = { x: 0.5, y: 0.5 };
      turned.contentBounds = { left: 0, top: 0, right: 1, bottom: 1 };
      expect(boxesClose(room, 'floor', { ...turned, u: slot.u, v: slot.v }, obstacles[0])).toBe(false);
    },
  );
});
