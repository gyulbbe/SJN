import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOM } from '../src/lib/room-geometry';
import { reprojectRoomScene } from '../src/lib/room-editing';
import { boxesClose, findFreeSlot, fixtureSlotBox, slotBox, slotObstacles } from '../src/lib/room-slot';
import { insidePlace } from '../src/lib/room-wall-contact';
import { contactFixture, contactMaterial, contactScene, CONTACT_CASES } from './helpers/fixture-contact';
import type { FixtureInstance, MaterialVersion } from '../src/lib/types';

/**
 * Backlog item 12 (open issue 10), step 53: the two limits left by the keep-inside fix of 2026-11-16
 * (e720fe0), reproduced. The `it.fails` cases state the behaviour wanted and fail today; they turn into
 * ordinary cases when the limit is fixed. The user's note: saved data is not changed directly, a design
 * is put right when it is opened on screen.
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

describe('limit 1: a product saved half through a wall is put right only when it is moved', () => {
  it('today: opening a design (the read migration) keeps a product inside the room where it was', () => {
    const scene = contactScene([floorToilet('정면', 0.4)]);
    reprojectRoomScene(scene, materials);
    expect(scene.fixtures[0].roomPlacement!.u).toBe(0.4);
  });

  it('today: the read migration leaves a product saved at u 0 half through the left wall', () => {
    const scene = contactScene([floorToilet('정면', 0)]);
    reprojectRoomScene(scene, materials);
    // Its footprint starts 185 mm (half its width) beyond the wall, in the editor's drawing and its save.
    expect(leftEdge(scene.fixtures[0])).toBeLessThan(-100);
  });

  it.fails('wanted: opening the design puts it whole inside the room (not saved until the next edit)', () => {
    const scene = contactScene([floorToilet('정면', 0)]);
    reprojectRoomScene(scene, materials);
    expect(leftEdge(scene.fixtures[0])).toBeGreaterThanOrEqual(-1e-6);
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
