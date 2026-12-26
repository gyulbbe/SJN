// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { layoutItemsFromScene, placeLayout } from '../src/lib/fixture-layouts';
import { normalizeRoomScene, reprojectRoomScene, resizedRoomScene } from '../src/lib/room-editing';
import { DEFAULT_ROOM } from '../src/lib/room-geometry';
import { findFreeSlot, fixtureSlotBox, floorRect, slotObstacles } from '../src/lib/room-slot';
import type { RoomDefinition } from '../src/lib/room-types';
import { roomPlacementSchema } from '../src/lib/room-validation';
import {
  attachToBack,
  freeWallSlot,
  inLedge,
  ledgeBlocks,
  markContact,
  productDepthMm,
  WALL_SNAP_MM,
  type WallSide,
} from '../src/lib/room-wall-contact';
import type { FixtureInstance, MaterialVersion, Scene } from '../src/lib/types';
import { joinedLedges, type WallFeatureV1 } from '../src/lib/wall-features';
import {
  CONTACT_CASES,
  contactFixture,
  contactMaterial,
  contactScene,
  shownCorners,
  SWAPPED_CASES,
  type ContactCase,
} from './helpers/fixture-contact';

/**
 * A floor product goes in front of the ledge (젠다이) behind it, not into it
 * (docs/ledge-place-20261226.md): placed, copied, dragged, and as the ledge changes.
 */
const sides = (l: number, t: number, r: number, b: number) =>
  ['정면', '오른쪽', '왼쪽'].map((direction) => ({
    direction,
    bounds: { left: l, top: t, right: r, bottom: b },
    aspect: 1,
    anchor: { x: 0.5, y: b },
  }));
const PRODUCTS: ContactCase[] = [
  CONTACT_CASES[1],
  {
    name: '욕조',
    category: 'bath',
    widthMm: 1500,
    heightMm: 560,
    depthMm: 700,
    photos: sides(0.05, 0.3, 0.95, 0.8),
  },
  {
    name: '바닥 세면대',
    category: 'basin',
    widthMm: 500,
    heightMm: 850,
    depthMm: 450,
    photos: sides(0.2, 0.05, 0.8, 0.95),
  },
  SWAPPED_CASES[0],
];
const materials: Record<string, MaterialVersion> = Object.fromEntries(
  PRODUCTS.map((c) => [c.name, { ...contactMaterial(c), id: c.name, materialId: c.name, scope: 'shared' }]),
);
const TOILET = PRODUCTS[0],
  BASIN = PRODUCTS[2];
const DIRECTION: Record<WallSide, string> = { back: '정면', left: '오른쪽', right: '왼쪽' };
const WALLS: WallSide[] = ['back', 'left', 'right'];
const ROOM: RoomDefinition = { ...DEFAULT_ROOM, widthMm: 3000, depthMm: 3200, heightMm: 2400 };

let made = 0;
/** `from`, `width`: along the wall as the room's own axes run (from the left wall, or from the back wall). */
function ledge(
  face: WallSide,
  from: number,
  width: number,
  depthMm: number,
  bottomMm = 0,
  heightMm = 300,
): WallFeatureV1 {
  return {
    version: 1,
    id: `${String(++made).padStart(8, '0')}-0000-4000-8000-000000000000`,
    kind: 'ledge',
    face,
    leftMm: face === 'left' ? ROOM.depthMm - from - width : from,
    widthMm: width,
    bottomMm,
    heightMm,
    depthMm,
    source: 'user',
  };
}
const span = (face: WallSide) => (face === 'back' ? ROOM.widthMm : ROOM.depthMm);
function product(c: ContactCase, wall: WallSide): FixtureInstance {
  const index = c.photos.findIndex((photo) => photo.direction === DIRECTION[wall]);
  const fixture = contactFixture(c);
  Object.assign(fixture, {
    id: `f${++made}`,
    materialVersionId: c.name,
    viewIndex: index,
    anchor: { ...c.photos[index].anchor },
  });
  fixture.roomPlacement!.contentBounds = { ...c.photos[index].bounds };
  return fixture;
}
const sceneWith = (features?: WallFeatureV1[], room = ROOM): Scene => ({
  ...contactScene([], room),
  ...(features ? { wallFeatures: features } : {}),
});
function change(scene: Scene, edit: (next: Scene) => void): Scene {
  const next = structuredClone(scene);
  edit(next);
  normalizeRoomScene(scene, next, materials);
  return next;
}
/** A new product from the panel (editor.tsx). */
function place(scene: Scene, fixture: FixtureInstance): Scene {
  return change(scene, (s) => {
    const box = fixtureSlotBox(fixture, materials)!,
      obstacles = slotObstacles(s, 'floor', materials);
    const back = freeWallSlot(s.room!, fixture, materials, box, obstacles, 'shown', s.wallFeatures);
    const slot =
      back ??
      findFreeSlot(s.room!, 'floor', box, obstacles, {
        blocks: ledgeBlocks(s.room!, box.heightMm, s.wallFeatures),
      });
    Object.assign(fixture.roomPlacement!, { u: slot.u, v: slot.v });
    if (back) markContact(fixture.roomPlacement!, back.ledge ? 'ledge' : 'wall');
    s.fixtures.push(fixture);
  });
}
/** A drag on the 3D canvas (room-canvas-workspace.tsx), in millimetres. */
const drag = (scene: Scene, along: number, fromBack: number, wall: WallSide) =>
  change(scene, (s) => {
    const fixture = s.fixtures[0],
      p = fixture.roomPlacement!;
    if (wall === 'back') {
      p.u += along / s.room!.widthMm;
      p.v += fromBack / s.room!.depthMm;
    } else {
      p.v += along / s.room!.depthMm;
      p.u += ((wall === 'left' ? 1 : -1) * fromBack) / s.room!.widthMm;
    }
    const near = { within: WALL_SNAP_MM };
    if (!attachToBack(s.room!, fixture, materials, s.wallFeatures, near)) markContact(p, undefined);
  });
/** How far the back of the registered footprint is from its wall (mm). */
function backMm(scene: Scene, wall: WallSide, index = 0) {
  const fixture = scene.fixtures[index],
    p = fixture.roomPlacement!,
    half = productDepthMm(fixture, materials) / 2;
  const x = p.u * scene.room!.widthMm;
  return (wall === 'back' ? p.v * scene.room!.depthMm : wall === 'left' ? x : scene.room!.widthMm - x) - half;
}
const kept = (scene: Scene, index = 0) => {
  const { againstWall, againstLedge } = scene.fixtures[index].roomPlacement!;
  expect(againstWall && againstLedge).toBeFalsy();
  return againstLedge ? 'ledge' : againstWall ? 'wall' : 'free';
};
/** How deep (mm) the registered footprint is in any ledge lower than the product. */
function inside(scene: Scene, index = 0) {
  const fixture = scene.fixtures[index],
    room = scene.room!;
  const box = fixtureSlotBox(fixture, materials, 'registered')!;
  const rect = floorRect(room, box, fixture.roomPlacement!);
  return Math.max(
    0,
    ...joinedLedges(room, scene.wallFeatures).map(({ protrudes, worldBounds: { min, max } }) =>
      protrudes && min[1] < box.heightMm
        ? Math.min(
            Math.min(rect.s1, max[0] + room.widthMm / 2) - Math.max(rect.s0, min[0] + room.widthMm / 2),
            Math.min(rect.t1, max[2]) - Math.max(rect.t0, min[2]),
          )
        : 0,
    ),
  );
}

describe('a new floor product and the ledge behind it', () => {
  const other = (wall: WallSide): WallSide => (wall === 'back' ? 'left' : 'back');
  const shapes: [string, (wall: WallSide) => WallFeatureV1[], number][] = [
    ['the whole wall', (wall) => [ledge(wall, 0, span(wall), 150)], 150],
    ['a part of it, behind the product', (wall) => [ledge(wall, span(wall) / 2 - 400, 800, 200)], 200],
    [
      'two depths',
      (wall) => [ledge(wall, 0, span(wall) / 2, 120), ledge(wall, span(wall) / 2, span(wall) / 2, 220)],
      220,
    ],
    ['ㄱ자', (wall) => [ledge(wall, 0, span(wall), 150), ledge(other(wall), 150, 700, 180)], 150],
    ['raised, lower than the product', (wall) => [ledge(wall, 0, span(wall), 150, 400, 200)], 150],
    ['raised above the product', (wall) => [ledge(wall, 0, span(wall), 150, 1000, 200)], 0],
    ['to its side', (wall) => [ledge(wall, 0, 300, 150)], 0],
  ];
  for (const [name, features, mm] of shapes)
    for (const wall of WALLS)
      for (const c of PRODUCTS)
        it(`${name}, ${wall}, ${c.name}`, () => {
          const scene = place(sceneWith(features(wall)), product(c, wall));
          expect(kept(scene)).toBe(mm ? 'ledge' : 'wall');
          expect(Math.abs(backMm(scene, wall) - mm)).toBeLessThan(1);
          expect(inside(scene)).toBeLessThan(1);
          // Opened again, it is where it was.
          const opened = structuredClone(scene);
          reprojectRoomScene(opened, materials);
          expect(JSON.stringify(opened)).toBe(JSON.stringify(scene));
        });

  it('keeps out of the ledge of another wall, and 50 mm from another product along the front', () => {
    const features = [ledge('back', 0, 3000, 200), ledge('left', 200, 2000, 1000)];
    let scene = place(sceneWith(features), product(TOILET, 'back'));
    scene = place(scene, product(TOILET, 'back'));
    scene = place(scene, product(BASIN, 'back'));
    for (const i of [0, 1, 2]) {
      expect(kept(scene, i)).toBe('ledge');
      expect(backMm(scene, 'back', i)).toBeCloseTo(200, 3);
      expect(inside(scene, i)).toBeLessThan(1);
    }
    const rects = scene.fixtures.map((f) => floorRect(ROOM, fixtureSlotBox(f, materials)!, f.roomPlacement!));
    rects.sort((a, b) => a.s0 - b.s0);
    expect(rects[1].s0 - rects[0].s1).toBeGreaterThan(49);
    expect(rects[2].s0 - rects[1].s1).toBeGreaterThan(49);
  });

  it('a room too narrow in front of the ledge: a free place elsewhere, or overlapping and said so', () => {
    const narrow = { ...ROOM, depthMm: 1000 };
    // A part of the wall is free of the ledge: against the wall there.
    const partly = place(sceneWith([ledge('back', 1000, 2000, 500)], narrow), product(TOILET, 'back'));
    expect(kept(partly)).toBe('wall');
    expect(inside(partly)).toBeLessThan(1);
    // The whole wall: no place against it; the ordinary search finds none either.
    const fixture = product(TOILET, 'back'),
      box = fixtureSlotBox(fixture, materials)!,
      features = [ledge('back', 0, 3000, 500)];
    expect(freeWallSlot(narrow, fixture, materials, box, [], 'shown', features)).toBeUndefined();
    expect(
      findFreeSlot(narrow, 'floor', box, [], { blocks: ledgeBlocks(narrow, 660, features) }).status,
    ).toBe('crowded');
  });
});

describe('a product in front of a ledge, afterwards', () => {
  for (const wall of WALLS) {
    const start = () => place(sceneWith([ledge(wall, 0, span(wall), 200)]), product(TOILET, wall));
    it(`${wall}: dragged along it stays, pushed 50 mm in it stays, pulled away it lets go`, () => {
      const scene = start();
      for (const [along, away] of [
        [300, 0],
        [-250, -50],
        [0, -200],
        [100, 90],
      ]) {
        const moved = drag(scene, along, away, wall);
        expect(kept(moved)).toBe('ledge');
        expect(backMm(moved, wall)).toBeCloseTo(200, 3);
      }
      const pulled = drag(scene, 0, 150, wall);
      expect(kept(pulled)).toBe('free');
      expect(backMm(pulled, wall)).toBeCloseTo(350, 3);
      expect(kept(drag(pulled, 0, -80, wall))).toBe('ledge');
    });
    it(`${wall}: follows the ledge's depth, the room and its own size; without the ledge it is on the wall`, () => {
      const scene = start();
      const deeper = change(scene, (s) => (s.wallFeatures![0].depthMm = 350));
      expect(kept(deeper)).toBe('ledge');
      expect(backMm(deeper, wall)).toBeCloseTo(350, 3);
      const bigger = change(deeper, (s) => (s.fixtures[0].roomPlacement!.scale = 1.2));
      expect(backMm(bigger, wall)).toBeCloseTo(350, 3);
      const aside = change(scene, (s) => Object.assign(s.wallFeatures![0], { leftMm: 0, widthMm: 200 }));
      expect(kept(aside)).toBe('wall');
      expect(backMm(aside, wall)).toBeCloseTo(0, 3);
      const removed = change(scene, (s) => delete s.wallFeatures);
      expect(kept(removed)).toBe('wall');
      expect(backMm(removed, wall)).toBeCloseTo(0, 3);
      const room = { ...ROOM, widthMm: 3600, depthMm: 3700 };
      const assets = { originalAssetId: 'o', previewAssetId: 'p', imageWidth: 1536, imageHeight: 1024 };
      const resized = resizedRoomScene(scene, room, assets, materials);
      expect(kept(resized)).toBe('ledge');
      expect(backMm(resized, wall)).toBeCloseTo(200, 3);
    });
  }

  it('turned to a wall with another ledge, or to one without, its back follows', () => {
    const turn = (scene: Scene, to: WallSide) =>
      change(scene, (s) => {
        const turned = product(TOILET, to);
        s.fixtures[0].viewIndex = turned.viewIndex;
        s.fixtures[0].anchor = turned.anchor;
        s.fixtures[0].roomPlacement!.contentBounds = turned.roomPlacement!.contentBounds;
      });
    const scene = place(sceneWith([ledge('back', 0, 3000, 200)]), product(TOILET, 'back'));
    const left = turn(scene, 'left');
    expect([kept(left), Math.round(backMm(left, 'left'))]).toEqual(['wall', 0]);
    const again = turn(left, 'back');
    expect([kept(again), Math.round(backMm(again, 'back'))]).toEqual(['ledge', 200]);
  });

  it('a product saved inside a ledge stays until the user moves it, then goes in front', () => {
    const plain = place(sceneWith(), product(TOILET, 'back'));
    const saved = { ...plain, wallFeatures: [ledge('back', 0, 3000, 200)] };
    const recoloured = change(saved, (s) => (s.color.exposure = 0.1));
    expect(recoloured.fixtures).toEqual(saved.fixtures);
    expect(inLedge(ROOM, saved.fixtures[0], materials, saved.wallFeatures)).toBe(true);
    const moved = drag(saved, 100, 0, 'back');
    expect([kept(moved), Math.round(backMm(moved, 'back'))]).toEqual(['ledge', 200]);
  });
});

describe('기본 배치 and ledges', () => {
  const prepared = (scene: Scene) =>
    layoutItemsFromScene(scene, materials).items.map((item) => {
      const c = PRODUCTS.find((p) => p.name === item.materialId)!;
      const viewIndex = c.photos.findIndex((photo) => photo.direction === item.direction);
      return {
        item,
        material: materials[c.name],
        viewIndex,
        imageAspect: 1,
        contentBounds: c.photos[viewIndex].bounds,
      };
    });
  const press = (from: Scene, features?: WallFeatureV1[]) =>
    change(sceneWith(features), (s) => {
      s.fixtures = placeLayout({
        room: ROOM,
        aspect: 1.5,
        registeredRoom: from.room!,
        items: prepared(from),
        kept: [],
        materials,
        newId: () => `l${++made}`,
        wallFeatures: features,
      }).fixtures;
    });
  it('registers a product against a ledge as against its wall: the contract is as it was', () => {
    const scene = place(sceneWith([ledge('back', 0, 3000, 200)]), product(TOILET, 'back'));
    const [item] = layoutItemsFromScene(scene, materials).items;
    expect(item.againstWall).toBe(true);
    expect(item).not.toHaveProperty('againstLedge');
    expect([kept(press(scene)), Math.round(backMm(press(scene), 'back'))]).toEqual(['wall', 0]);
  });
  it('the same room: exactly where registered, except a product that would stand in a ledge', () => {
    const plain = place(place(sceneWith(), product(TOILET, 'back')), product(BASIN, 'left'));
    const same = press(plain);
    expect(same.fixtures.map((f) => f.roomPlacement)).toEqual(plain.fixtures.map((f) => f.roomPlacement));
    const pressed = press(plain, [ledge('back', 0, 3000, 200)]);
    expect([kept(pressed), Math.round(backMm(pressed, 'back'))]).toEqual(['ledge', 200]);
    expect(kept(pressed, 1)).toBe('wall');
    expect(pressed.fixtures[1].roomPlacement).toEqual(plain.fixtures[1].roomPlacement);
  });
});

describe('the saved field', () => {
  it('an older app drops it and keeps the place; saved there, it opens here where it was', () => {
    const scene = place(sceneWith([ledge('back', 0, 3000, 200)]), product(TOILET, 'back'));
    const placement = scene.fixtures[0].roomPlacement!;
    expect(roomPlacementSchema.parse(placement)).toEqual(placement);
    // The schema before this change, which strips what it does not know.
    const { againstLedge, ...older } = roomPlacementSchema
      .omit({ againstLedge: true })
      .parse(placement) as typeof placement;
    expect(againstLedge).toBeUndefined();
    expect(older).toEqual({ ...placement, againstLedge: undefined });
    const back = structuredClone(scene);
    back.fixtures[0].roomPlacement = older;
    reprojectRoomScene(back, materials);
    expect(back.fixtures[0].roomPlacement).toEqual(older);
  });
});

describe('the 3D room', () => {
  for (const c of PRODUCTS)
    for (const wall of WALLS)
      it(`${c.name}, ${wall}: 1 mm in front of the ledge, in the first picture of a view as in the second`, async () => {
        const scene = place(sceneWith([ledge(wall, 0, span(wall), 200)]), product(c, wall));
        for (const view of [0, 90, 180, -90]) {
          const [first, second] = await shownCorners(scene, materials[c.name], c.photos, [view, view]);
          expect(Math.max(...first.map((corner, i) => corner.distanceTo(second[i])))).toBeLessThan(0.01);
          const from = first.map((corner) =>
            wall === 'back' ? corner.z : wall === 'left' ? corner.x + 1500 : 1500 - corner.x,
          );
          const gap = Math.min(...from) - 200;
          expect(gap).toBeGreaterThan(0.99);
          // Where the view shows its depth, its back is on the front of the ledge.
          if (Math.max(...from) - Math.min(...from) > 1) expect(gap).toBeCloseTo(1, 3);
        }
      });
});
