import type { RoomDimensions, RoomPlacement } from './room-types';
import type { FixtureInstance, MaterialVersion } from './types';
import { viewDirectionAngle } from './product-direction';
import {
  findFreeSlot,
  fixtureSlotBox,
  floorRect,
  inBlock,
  TOUCH_MM,
  keepBoxInside,
  type FreeSlot,
  type PlacedBox,
  type Rect,
  type SlotBox,
  type SlotMeasure,
} from './room-slot';
import { joinedLedges, type WallFeatureV1 } from './wall-features';

/**
 * How insidePlace measures a photo product: `'shown'` (a new product, or one the user moves: the
 * width its photo shows, room-slot.ts) or `'kept'` (a place saved before, opening a design, another
 * product edited, the 3D drawing): a place inside the room by either the shown or the registered
 * width stays exactly as it is, and one outside both is put inside by the registered width, as
 * before 2026-12-01. Opening a design never moves a product inside by either. `'registered'` is the
 * rule before 2026-12-01 alone (기본 배치 keeps it: its registered layouts were made with it).
 */
export type InsideMeasure = 'shown' | 'kept' | 'registered';

/**
 * A floor product against the wall behind it (docs/size-order-and-contact-results-20261024.md): the
 * back of its footprint on that wall's inner face. The wall behind is the one opposite the way the
 * product faces: its photo's angle name (정면 → the back wall, 오른쪽 → the left wall, 왼쪽 → the right
 * wall), a standard model's turn. A product facing 뒤 has its back to the open front: no wall.
 *
 * `roomPlacement.againstWall` keeps it there: the place across the wall (u or v) stays the user's,
 * the distance from the wall follows the product's depth, its angle and the room's size.
 *
 * Where a ledge (젠다이) stands on that wall, its front is the wall (docs/ledge-place-20261226.md): the
 * same rule against the ledge is `roomPlacement.againstLedge`. `againstWall` always means the wall
 * itself, so a design saved with a product inside a ledge opens as it was.
 */
export type WallSide = 'back' | 'left' | 'right';
/** Dragging a floor product's back within this of its wall (mm) puts it against the wall. */
export const WALL_SNAP_MM = 100;

type Depths = Record<string, Pick<MaterialVersion, 'depthMm' | 'views'> | undefined>;

/** The way a floor product faces (degrees from the room's front, +90 to the right), as drawn. */
function facingDegrees(fixture: FixtureInstance, materials: Depths): number {
  const model = fixture.reconstruction;
  if (model?.version === 2) return model.yawDegrees ?? 0;
  // A retired 위·아래 photo is drawn as the 정면 photo (see room-viewer/fixtures.ts).
  return viewDirectionAngle(materials[fixture.materialVersionId]?.views[fixture.viewIndex]?.direction) ?? 0;
}

/** The wall behind a floor product, or none (not on the floor, or its back to the open front). */
export function behindWall(fixture: FixtureInstance, materials: Depths): WallSide | undefined {
  if (fixture.roomPlacement?.face !== 'floor') return undefined;
  const quarter = (((Math.round(facingDegrees(fixture, materials) / 90) % 4) + 4) % 4) as 0 | 1 | 2 | 3;
  return quarter === 0 ? 'back' : quarter === 1 ? 'left' : quarter === 3 ? 'right' : undefined;
}

/**
 * The product's depth front to back (mm, with its scale): a standard model's own, else its material's
 * (half its width without one, as the free-place search measures it).
 */
export function productDepthMm(fixture: FixtureInstance, materials: Depths): number {
  const placement = fixture.roomPlacement!;
  const scale = Number.isFinite(placement.scale) && placement.scale > 0 ? placement.scale : 1;
  const model = fixture.reconstruction;
  if (model?.version === 2) return model.depthMm * scale;
  const depth = materials[fixture.materialVersionId]?.depthMm ?? 0;
  return (depth > 0 ? depth : placement.widthMm / 2) * scale;
}

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));

/**
 * Where a floor product stands with its back on `wall`: u or v moved (the other kept), or none when
 * it has no wall behind it. The footprint is centred on the place, as the 3D room stands it.
 */
export function wallContactPlace(
  room: RoomDimensions,
  fixture: FixtureInstance,
  materials: Depths,
  wall = behindWall(fixture, materials),
  measure: InsideMeasure = 'kept',
): { u: number; v: number } | undefined {
  const placement = fixture.roomPlacement;
  if (!placement || !wall) return undefined;
  // Exact, not rounded: a rounded place could put the footprint a hair into the wall.
  const half = productDepthMm(fixture, materials) / 2;
  // Along the wall it stays the user's place, kept inside the room (not into the side walls).
  if (wall === 'back')
    return insidePlace(
      room,
      fixture,
      materials,
      { u: placement.u, v: clamp01(half / room.depthMm) },
      measure,
    );
  const u = clamp01(half / room.widthMm);
  return insidePlace(room, fixture, materials, { u: wall === 'left' ? u : 1 - u, v: placement.v }, measure);
}

/**
 * The place nearest `place` (by default the saved one) where a photo product's whole box is inside
 * its face: on the floor its width across and its depth front to back (a product facing a side wall
 * the other way round), on a wall its width and height. A standard model keeps its own fit
 * (fitReconstructionFootprint), and a product whose material is not read yet keeps its place.
 */
export function insidePlace(
  room: RoomDimensions,
  fixture: FixtureInstance,
  materials: Depths,
  place?: { u: number; v: number },
  measure: InsideMeasure = 'kept',
): { u: number; v: number } | undefined {
  const placement = fixture.roomPlacement;
  if (!placement) return undefined;
  const at = place ?? { u: placement.u, v: placement.v };
  if (fixture.reconstruction?.version === 2 || !materials[fixture.materialVersionId]) return at;
  // A product facing a side wall is boxed the other way round (fixtureSlotBox).
  const inside = (by: SlotMeasure) => {
    const box = fixtureSlotBox(fixture, materials, by);
    return box ? keepBoxInside(room, placement.face, box, at) : at;
  };
  if (measure !== 'kept') return inside(measure);
  const registered = inside('registered');
  if (registered.u === at.u && registered.v === at.v) return at;
  const shown = inside('shown');
  return shown.u === at.u && shown.v === at.v ? at : registered;
}

/** How far the back of a floor product's footprint is from the wall behind it (mm; none without one). */
export function wallDistanceMm(room: RoomDimensions, fixture: FixtureInstance, materials: Depths) {
  const placement = fixture.roomPlacement;
  const wall = behindWall(fixture, materials);
  if (!placement || !wall) return undefined;
  const half = productDepthMm(fixture, materials) / 2;
  if (wall === 'back') return placement.v * room.depthMm - half;
  const x = placement.u * room.widthMm;
  return wall === 'left' ? x - half : room.widthMm - x - half;
}

type Features = readonly WallFeatureV1[] | undefined;
/** A ledge as the floor products meet it: its floor plan (mm from the left and back walls) and its underside. */
type FloorLedge = { face: WallSide; rect: Rect; undersideMm: number };

/** The room's ledges as they are built (joined); undefined when its wall features cannot be built. */
function floorLedges(room: RoomDimensions, features: Features): FloorLedge[] | undefined {
  if (!features?.some((feature) => feature.kind === 'ledge')) return [];
  try {
    return joinedLedges(room, features)
      .filter((feature) => feature.protrudes)
      .map(({ face, worldBounds: { min, max } }) => ({
        face,
        rect: { s0: min[0] + room.widthMm / 2, s1: max[0] + room.widthMm / 2, t0: min[2], t1: max[2] },
        undersideMm: min[1],
      }));
  } catch {
    return undefined;
  }
}
/** How far a ledge's front stands into the room from its own wall (mm). */
const protrusionMm = (room: RoomDimensions, { face, rect }: FloorLedge) =>
  face === 'back' ? rect.t1 : face === 'left' ? rect.s1 : room.widthMm - rect.s0;

/** The ledges a product of this height cannot stand under. */
const inTheWay = (ledges: readonly FloorLedge[], heightMm: number) =>
  ledges.filter((ledge) => ledge.undersideMm < heightMm);

/**
 * How far from `wall` (mm) the surface a floor product's back meets stands: the front of the most
 * protruding ledge of that wall beside `rect` (the product's box) and lower than its height, or 0,
 * the wall itself (no ledge, a shelf above the product, a ledge to its side, a niche).
 */
function standoffMm(room: RoomDimensions, ledges: readonly FloorLedge[], wall: WallSide, rect: Rect): number {
  const [low, high] = wall === 'back' ? (['s0', 's1'] as const) : (['t0', 't1'] as const);
  return Math.max(
    0,
    ...ledges
      .filter(
        (ledge) =>
          ledge.face === wall &&
          Math.min(ledge.rect[high], rect[high]) - Math.max(ledge.rect[low], rect[low]) > TOUCH_MM,
      )
      .map((ledge) => protrusionMm(room, ledge)),
  );
}

/** What a floor product's back meets on the wall behind it, `mm` from that wall (0: the wall itself). */
export type BackSurface = { wall: WallSide; mm: number };

/**
 * The surface behind a floor product where it stands along its wall, and its place against it. The
 * product is always as wide as its photo shows here, whatever `measure` keeps it inside the room by,
 * so that opening a design finds the same ledge. None without a wall behind it, a material read or
 * wall features that can be built.
 */
export function backContact(
  room: RoomDimensions,
  fixture: FixtureInstance,
  materials: Depths,
  features: Features,
  measure: InsideMeasure = 'kept',
): (BackSurface & { place: { u: number; v: number } }) | undefined {
  const wall = behindWall(fixture, materials);
  const atWall = wall && wallContactPlace(room, fixture, materials, wall, measure);
  const box = fixtureSlotBox(fixture, materials);
  const ledges = floorLedges(room, features);
  if (!wall || !atWall || !box || !ledges) return undefined;
  const mm = standoffMm(room, inTheWay(ledges, box.heightMm), wall, floorRect(room, box, atWall));
  if (!mm) return { wall, mm, place: atWall };
  const place = offWall(room, wall, mm + productDepthMm(fixture, materials) / 2, atWall);
  // A room too narrow in front of the ledge: whole inside the room comes first, as against a wall.
  return { wall, mm, place: insidePlace(room, fixture, materials, place, measure) ?? place };
}
/** `place` with the product's centre `centre` mm from `wall`. */
function offWall(room: RoomDimensions, wall: WallSide, centre: number, place: { u: number; v: number }) {
  if (wall === 'back') return { u: place.u, v: clamp01(centre / room.depthMm) };
  const u = clamp01(centre / room.widthMm);
  return { u: wall === 'left' ? u : 1 - u, v: place.v };
}

/** Whether a floor product stands inside a ledge (one touching it, or under one, does not). */
export function inLedge(
  room: RoomDimensions,
  fixture: FixtureInstance,
  materials: Depths,
  features: Features,
): boolean {
  const placement = fixture.roomPlacement;
  if (placement?.face !== 'floor') return false;
  const box = fixtureSlotBox(fixture, materials);
  if (!box) return false;
  const rect = floorRect(room, box, placement);
  return inTheWay(floorLedges(room, features) ?? [], box.heightMm).some((ledge) => inBlock(rect, ledge.rect));
}
/** The floor a new product of this height cannot stand on (findFreeSlot's `blocks`): every such ledge. */
export function ledgeBlocks(room: RoomDimensions, heightMm: number, features: Features): Rect[] {
  return inTheWay(floorLedges(room, features) ?? [], heightMm).map((ledge) => ledge.rect);
}

/** Whether a floor product is kept against what is behind it, wall or ledge. */
export const keptAgainst = (placement: RoomPlacement | undefined) =>
  !!(placement?.againstWall || placement?.againstLedge);
/** Marks what a floor product is kept against: the wall, a ledge, or nothing. */
export function markContact(placement: RoomPlacement, against: 'wall' | 'ledge' | undefined): void {
  if (against !== 'wall') delete placement.againstWall;
  if (against !== 'ledge') delete placement.againstLedge;
  if (against === 'wall') placement.againstWall = true;
  if (against === 'ledge') placement.againstLedge = true;
}

/**
 * Puts a floor product against what is behind it where it stands: the ledge there, or the wall.
 * `within`: only when its back is that near (mm) or already past it. Returns whether it is against
 * it, or undefined when it has no wall behind it.
 */
export function attachToBack(
  room: RoomDimensions,
  fixture: FixtureInstance,
  materials: Depths,
  features: Features,
  options: { within?: number; measure?: InsideMeasure } = {},
): boolean | undefined {
  const placement = fixture.roomPlacement;
  if (!placement) return undefined;
  const { within, measure = 'shown' } = options;
  const contact = backContact(room, fixture, materials, features, measure);
  const distance = wallDistanceMm(room, fixture, materials);
  if (within !== undefined && distance === undefined) return undefined;
  if (within !== undefined && distance! - (contact?.mm ?? 0) > within) {
    markContact(placement, undefined);
    return false;
  }
  markContact(placement, contact?.mm ? 'ledge' : 'wall');
  applyWallContact(room, fixture, materials, measure, features);
  return true;
}

/**
 * Keeps a fixture marked `againstWall` or `againstLedge` there (after a room resize, a new angle or
 * scale, a changed ledge): writes its u/v. Returns whether it moved. One with no wall behind it any
 * more is left where it is; one whose ledge is gone (removed, or moved aside) goes to the wall.
 */
export function applyWallContact(
  room: RoomDimensions,
  fixture: FixtureInstance,
  materials: Depths,
  measure: InsideMeasure = 'kept',
  features?: Features,
): boolean {
  const placement = fixture.roomPlacement;
  // Without its material (not read yet) the depth is unknown: leave it until it is.
  if (!keptAgainst(placement) || (!materials[fixture.materialVersionId] && !fixture.reconstruction))
    return false;
  let place: { u: number; v: number } | undefined;
  if (placement!.againstLedge) {
    const contact = backContact(room, fixture, materials, features, measure);
    if (contact) markContact(placement!, contact.mm ? 'ledge' : 'wall');
    place = contact?.place;
  } else place = wallContactPlace(room, fixture, materials, undefined, measure);
  if (!place || (place.u === placement!.u && place.v === placement!.v)) return false;
  placement!.u = place.u;
  placement!.v = place.v;
  return true;
}

/**
 * What draws a product kept against its back: the wall behind it, how far off that wall the ledge's
 * front is, and where the product stands against it whatever its saved u/v.
 */
export function drawnAgainst(
  room: RoomDimensions,
  fixture: FixtureInstance,
  materials: Depths,
  features: Features,
): (BackSurface & { place?: { u: number; v: number } }) | undefined {
  const placement = fixture.roomPlacement;
  if (placement?.face !== 'floor' || !keptAgainst(placement)) return undefined;
  if (placement.againstLedge) return backContact(room, fixture, materials, features);
  const wall = behindWall(fixture, materials);
  return wall && { wall, mm: 0, place: wallContactPlace(room, fixture, materials, wall) };
}

/**
 * A free place for a floor product against what is behind it: from its wall place along that wall
 * only, 50 mm from every other product as anywhere (room-slot.ts). Where a ledge stands it goes in
 * front of it (`ledge`), and never into another wall's ledge. Undefined when it has no wall behind it
 * or the wall has no room left: then it goes where the ordinary search puts it.
 */
export function freeWallSlot(
  room: RoomDimensions,
  fixture: FixtureInstance,
  materials: Depths,
  box: SlotBox,
  obstacles: readonly PlacedBox[],
  measure: InsideMeasure = 'shown',
  features?: Features,
): (FreeSlot & { ledge?: true }) | undefined {
  const wall = behindWall(fixture, materials);
  const start = wall && wallContactPlace(room, fixture, materials, wall, measure);
  if (!start) return undefined;
  const along = wall === 'back' ? ('u' as const) : ('v' as const);
  const ledges = inTheWay(floorLedges(room, features) ?? [], box.heightMm);
  if (!ledges.length) {
    const slot = findFreeSlot(room, 'floor', box, obstacles, { defaultSlot: start, along });
    return slot.status === 'crowded' ? undefined : slot;
  }
  // The ledge beside a place is found by the width the photo shows, as everywhere (backContact).
  const shown = fixtureSlotBox(fixture, materials) ?? box;
  // Searched as deep as it is boxed; kept there, it stands by its own depth (applyWallContact).
  const half = Math.max(productDepthMm(fixture, materials), wall === 'back' ? box.depthMm : box.widthMm) / 2;
  const at = (place: { u: number; v: number }) => {
    const mm = standoffMm(room, ledges, wall, floorRect(room, shown, place));
    return { mm, place: mm ? offWall(room, wall, mm + half, place) : place };
  };
  const slot = findFreeSlot(room, 'floor', box, obstacles, {
    defaultSlot: at(start).place,
    along,
    across: (mm) =>
      along === 'u'
        ? at({ u: mm / room.widthMm, v: start.v }).place.v * room.depthMm
        : at({ u: start.u, v: mm / room.depthMm }).place.u * room.widthMm,
    blocks: ledges.map((ledge) => ledge.rect),
  });
  // Also a place whose front would be out of the room ('default' with nowhere better).
  const fits = keepBoxInside(room, 'floor', box, slot);
  const out =
    Math.abs(fits.u - slot.u) * room.widthMm > TOUCH_MM ||
    Math.abs(fits.v - slot.v) * room.depthMm > TOUCH_MM;
  if (slot.status === 'crowded' || out) return undefined;
  return at(slot).mm ? { ...slot, ledge: true } : slot;
}
