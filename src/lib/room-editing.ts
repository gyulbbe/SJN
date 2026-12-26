import { hasParentGlassSupport } from './reconstruction/raised-glass-support';
import { syncBathRimAttachments } from './reconstruction/bath-rim';
import { reconstructionPositionFromPhoto, syncReconstructionHeight } from './reconstruction/position';
import { applyRoomSurfaceBand } from './room-surface-bands';
import { applyRoomSurfaceRegion, clipRegionToFace } from './room-surface-regions';
import { projectReconstructionFixture } from './reconstruction/projection';
import type { FixtureInstance, MaterialVersion, Scene, Surface } from './types';
import { EMPTY_MASK } from './types';
import type { RoomDefinition, RoomDimensions } from './room-types';
import { createRoomSurfaces, roomFaceSizeMm } from './room-geometry';
import {
  floorShift,
  projectRoomFixture,
  roomPositionFromPhoto,
  shownDirection,
  wallDrawnAt,
} from './room-fixtures';
import {
  applyWallContact,
  attachToBack,
  drawnAgainst,
  insidePlace,
  keptAgainst,
  markContact,
  WALL_SNAP_MM,
  type InsideMeasure,
} from './room-wall-contact';
import { validateWallFeatures, validateWallFeatureResize } from './wall-features';
import type { ProjectDocument } from './types';

function geometry(surface: Surface) {
  return JSON.stringify([surface.widthMm, surface.heightMm, surface.quad, surface.mask]);
}
/** The shape a room face's band or region has when nothing was edited by hand; null for an invalid region. */
function roomShape(original: Surface, surface: Surface): Surface | null {
  if (!surface.region) return applyRoomSurfaceBand(original, surface.reconstructionBand);
  try {
    return applyRoomSurfaceRegion(original, surface.region);
  } catch {
    return null;
  }
}
/**
 * Normalize only generated rooms. Photo projects retain their original editing behavior. `materials`
 * (the scene's versions, as far as they are read) keeps products marked against their wall there.
 */
export function normalizeRoomScene(
  previous: Scene,
  next: Scene,
  materials: Record<string, Pick<MaterialVersion, 'depthMm' | 'views'> | undefined> = {},
): void {
  const featureError = validateWallFeatures(next.room, next.wallFeatures)[0];
  if (featureError) throw new Error(featureError.message);
  if (!next.room) return;
  const aspect = next.imageWidth / next.imageHeight;
  const sameRoom =
    !!previous.room &&
    previous.room.kind === next.room.kind &&
    previous.room.version === next.room.version &&
    previous.room.widthMm === next.room.widthMm &&
    previous.room.depthMm === next.room.depthMm &&
    previous.room.heightMm === next.room.heightMm;
  // Ordinary edits cannot remove a generated face or one of its material bands (a region can
  // be removed). A new source frame or room dimensions deliberately permits replacement during
  // rebuild/resize.
  if (
    sameRoom &&
    previous.originalAssetId === next.originalAssetId &&
    previous.imageWidth === next.imageWidth &&
    previous.imageHeight === next.imageHeight
  ) {
    const retainedIds = new Set(next.surfaces.map((surface) => surface.id));
    previous.surfaces.forEach((surface, index) => {
      if (surface.roomFace && !surface.region && !retainedIds.has(surface.id)) {
        next.surfaces.splice(Math.min(index, next.surfaces.length), 0, structuredClone(surface));
        retainedIds.add(surface.id);
      }
    });
  }
  let canonical: Surface[] | undefined;
  if (sameRoom)
    for (const surface of next.surfaces) {
      const before = previous.surfaces.find((s) => s.id === surface.id);
      if (
        surface.roomFace &&
        surface.geometryMode === 'room' &&
        before &&
        geometry(before) !== geometry(surface)
      ) {
        canonical ??= createRoomSurfaces(next.room, aspect);
        const original = canonical.find((s) => s.roomFace === surface.roomFace);
        const shape = original && roomShape(original, surface);
        // An invalid region is left for validation to report rather than turned into a photo shape.
        if (!original || (shape && geometry(shape) !== geometry(surface))) surface.geometryMode = 'manual';
      }
    }
  for (const fixture of next.fixtures) {
    if (hasParentGlassSupport(fixture.reconstruction?.support)) continue;
    const before = previous.fixtures.find((f) => f.id === fixture.id);
    if (!fixture.roomPlacement) continue;
    // "벽에 붙이기" is a floor product's: a wall product always touches its wall (the next save drops it).
    if (fixture.roomPlacement.face !== 'floor') markContact(fixture.roomPlacement, undefined);
    if (
      sameRoom &&
      before?.roomPlacement &&
      JSON.stringify(before.position) !== JSON.stringify(fixture.position) &&
      before.roomPlacement.u === fixture.roomPlacement.u &&
      before.roomPlacement.v === fixture.roomPlacement.v &&
      before.roomPlacement.face === fixture.roomPlacement.face &&
      !drawnAt(next.room, fixture, aspect, materials, next.wallFeatures)
    ) {
      // The drawn place is the anchor's floor point moved so the product stands on it: undo that first.
      const anchorAt = { x: fixture.position.x, y: fixture.position.y + floorShift(fixture) };
      // A photo on a wall is drawn against it (wallDrawnAt): read its place back there.
      const face = fixture.roomPlacement.face;
      const across =
        face !== 'floor' && !fixture.reconstruction
          ? wallDrawnAt(next.room, fixture, face, !!fixture.projectedQuad)
          : undefined;
      Object.assign(
        fixture.roomPlacement,
        fixture.reconstruction?.version === 2
          ? reconstructionPositionFromPhoto(next.room, fixture, fixture.position, aspect)
          : roomPositionFromPhoto(next.room, face, anchorAt, aspect, across),
      );
      // A floor product moved near the wall (or the ledge) behind it goes against it; moved away, it
      // lets go.
      attachToBack(next.room, fixture, materials, next.wallFeatures, { within: WALL_SNAP_MM });
    } else if (
      sameRoom &&
      before &&
      fixture.roomPlacement.againstWall &&
      next.wallFeatures?.length &&
      shapeOf(before) !== shapeOf(fixture)
    )
      // Turned, scaled or replaced: its back may now meet a ledge.
      attachToBack(next.room, fixture, materials, next.wallFeatures);
    // A photo product whose place, size or angle changed (dragged, typed, scaled, turned, new, or
    // the room resized) stays whole inside the room, not half through a wall at its anchor's limit.
    // One the user moved is measured with the width its photo shows. A new one keeps the place its
    // placing chose (the free place by the shown width, 기본 배치 by the registered width), and the
    // room resized keeps every place inside by either width (room-wall-contact.ts 'kept').
    const moved = !fixture.reconstruction && (!sameRoom || movedOrResized(before, fixture));
    const measure: InsideMeasure = moved && before && sameRoom ? 'shown' : 'kept';
    if (moved) {
      const inside = insidePlace(next.room, fixture, materials, undefined, measure);
      if (inside) {
        fixture.roomPlacement.u = inside.u;
        fixture.roomPlacement.v = inside.v;
      }
    }
    syncReconstructionHeight(next.room, fixture, before);
    reprojectFixture(next.room, fixture, aspect, materials, next.wallFeatures, measure);
  }
  syncBathRimAttachments(next);
}
type Depths = Record<string, Pick<MaterialVersion, 'depthMm' | 'views'> | undefined>;
/** What a product is as it stands in the room, its place aside: which way it looks and its size. */
function shapeOf({ materialVersionId, viewIndex, roomPlacement: p, reconstruction: r }: FixtureInstance) {
  const model = r?.version === 2 ? [r.yawDegrees ?? 0, r.widthMm, r.depthMm, r.heightMm] : [];
  return JSON.stringify([materialVersionId, viewIndex, p?.scale, p?.widthMm, p?.heightMm, ...model]);
}
/** Whether a fixture is new, or its place, size, picture or angle on its face changed. */
function movedOrResized(before: FixtureInstance | undefined, fixture: FixtureInstance) {
  const a = before?.roomPlacement,
    b = fixture.roomPlacement!;
  return (
    !a ||
    a.face !== b.face ||
    a.u !== b.u ||
    a.v !== b.v ||
    a.scale !== b.scale ||
    a.widthMm !== b.widthMm ||
    a.heightMm !== b.heightMm ||
    before!.viewIndex !== fixture.viewIndex ||
    before!.materialVersionId !== fixture.materialVersionId ||
    before!.anchor.x !== fixture.anchor.x ||
    before!.anchor.y !== fixture.anchor.y
  );
}
/**
 * Whether a photo product is drawn where its u/v draws it (a new photo or scale drew it again), so
 * its place is not read back from the drawing: the floor correction would add rounding each time.
 */
function drawnAt(
  room: RoomDefinition,
  fixture: FixtureInstance,
  aspect: number,
  materials: Depths,
  features: Scene['wallFeatures'],
) {
  if (fixture.reconstruction?.version === 2 || !fixture.roomPlacement) return false;
  const drawn = structuredClone(fixture);
  try {
    projectRoomFixture(
      room,
      drawn,
      aspect,
      drawnAgainst(room, fixture, materials, features),
      shownDirection(fixture, materials),
    );
  } catch {
    return false;
  }
  return Math.hypot(drawn.position.x - fixture.position.x, drawn.position.y - fixture.position.y) < 1e-9;
}
/**
 * Draws a fixture's room place again: a product kept against its wall goes there first. One whose
 * material is not read yet keeps the place it was drawn at (its depth and angle are unknown), as does
 * a picture drawn on its wall (its photo's direction is unknown).
 */
function reprojectFixture(
  room: RoomDefinition,
  fixture: FixtureInstance,
  aspect: number,
  materials: Depths,
  features: Scene['wallFeatures'],
  measure: InsideMeasure = 'kept',
) {
  const placement = fixture.roomPlacement;
  if (!placement) return;
  if (
    (keptAgainst(placement) || fixture.projectedQuad) &&
    !fixture.reconstruction &&
    !materials[fixture.materialVersionId]
  )
    return;
  applyWallContact(room, fixture, materials, measure, features);
  projectRoomFixture(
    room,
    fixture,
    aspect,
    drawnAgainst(room, fixture, materials, features),
    shownDirection(fixture, materials),
  );
  projectReconstructionFixture(room, fixture, aspect);
}
/**
 * Read migration when the scene's materials arrive: draws every room product again with today's
 * rules (a floor photo on the floor, a product kept against its wall there, a photo product saved
 * half through a wall whole inside the room, as the 3D room and the AI input already stand it). Not
 * a change of its own: the next ordinary edit saves it, as with the material usage. A product inside
 * the room, a standard model and one whose material is not read yet keep their place (insidePlace).
 */
export function reprojectRoomScene(scene: Scene, materials: Depths): void {
  if (!scene.room) return;
  for (const fixture of scene.fixtures) {
    if (hasParentGlassSupport(fixture.reconstruction?.support)) continue;
    const saved = fixture.roomPlacement && { u: fixture.roomPlacement.u, v: fixture.roomPlacement.v };
    try {
      if (fixture.roomPlacement && !fixture.reconstruction) {
        // Kept: a place inside by the registered or the shown width is not moved (room-wall-contact.ts).
        const inside = insidePlace(scene.room, fixture, materials, undefined, 'kept');
        if (inside) {
          fixture.roomPlacement.u = inside.u;
          fixture.roomPlacement.v = inside.v;
        }
      }
      reprojectFixture(
        scene.room,
        fixture,
        scene.imageWidth / scene.imageHeight,
        materials,
        scene.wallFeatures,
      );
    } catch {
      // A product too big for its room keeps its last drawing and place; editing it reports the problem.
      if (saved) Object.assign(fixture.roomPlacement!, saved);
    }
  }
  syncBathRimAttachments(scene);
}
function hasMask(mask: Scene['protection']) {
  return (
    mask.polygon.length > 0 || !!mask.polygons?.length || !!mask.holes?.length || mask.strokes.length > 0
  );
}
/** Regions kept in millimetres on a resized room: cut to the new face, or gone when nothing is left. */
function resizedRegions(scene: Scene, room: RoomDimensions) {
  const regions = scene.surfaces.filter((s) => s.region && s.roomFace);
  const kept = regions.map((s) => clipRegionToFace(s.region!, roomFaceSizeMm(room, s.roomFace!)));
  return {
    cut: kept.filter((region, i) => region && JSON.stringify(region) !== JSON.stringify(regions[i].region))
      .length,
    removed: kept.filter((region) => !region).length,
  };
}
export function roomResetWarnings(scene: Scene, nextRoom?: RoomDimensions | null): string[] {
  const messages: string[] = [];
  const presentFaces = scene.surfaces.filter((s) => s.roomFace && !s.region).map((s) => s.roomFace!);
  const missing = 4 - new Set(presentFaces).size;
  const faceKeys = scene.surfaces
    .filter((s) => s.roomFace && !s.region)
    .map(
      (s) =>
        s.roomFace +
        (s.reconstructionBand ? ':' + s.reconstructionBand.from + ':' + s.reconstructionBand.to : ''),
    );
  const duplicated = faceKeys.length - new Set(faceKeys).size;
  if (missing > 0) messages.push(`삭제한 기본 면 ${missing}개를 새 크기로 복원해요.`);
  if (duplicated > 0) messages.push(`복제한 기본 면 ${duplicated}개를 정리해요.`);
  const corrected = scene.surfaces.filter((s) => s.roomFace && s.geometryMode !== 'room').length;
  const added = scene.surfaces.filter((s) => !s.roomFace).length;
  const hidden = scene.fixtures.filter((f) => hasMask(f.occlusion)).length;
  if (corrected) messages.push(`수동 보정한 기본 면 ${corrected}개를 방 치수에 다시 맞춰요.`);
  if (added) messages.push(`직접 추가한 면 ${added}개를 제거해요.`);
  if (hasMask(scene.protection)) messages.push('전체 보호 영역을 초기화해요.');
  if (hidden) messages.push(`제품 가림 영역 ${hidden}개를 초기화해요.`);
  if (scene.backgroundAssetId) messages.push('복원한 배경 대신 새 크기의 빈 방을 사용해요.');
  if (nextRoom) {
    const { cut, removed } = resizedRegions(scene, nextRoom);
    if (cut) messages.push(`부분 타일 ${cut}개를 새 면에 맞춰 잘라요.`);
    if (removed) messages.push(`면 밖으로 나간 부분 타일 ${removed}개를 지워요.`);
  }
  if (scene.wallFeatures?.length) {
    messages.push('벽 구조의 거리·폭·깊이는 유지해요. 새 공간 범위를 벗어나면 크기를 변경하지 않아요.');
    if (scene.wallFeatures.some((feature) => feature.kind === 'floor-alcove'))
      messages.push('바닥까지 이어진 벽 홈은 새 바닥 높이까지 이어져 높이가 달라질 수 있어요.');
  }
  return messages;
}
/** Call before creating resize assets. Historical scenes keep their own original room dimensions. */
export function projectWallFeatureResizeError(project: ProjectDocument, room: RoomDefinition): string | null {
  const scenes = [
    { name: '기본 공간', scene: project.shared.baseline },
    ...(project.shared.comparison ? [{ name: 'Before', scene: project.shared.comparison.before }] : []),
    ...project.designs.map((design) => ({ name: design.name, scene: design.scene })),
  ];
  for (const { name, scene } of scenes) {
    const issue = validateWallFeatureResize(scene, room)[0];
    if (issue) return `${name}: ${issue.message}`;
  }
  return null;
}
export function resizedRoomScene(
  scene: Scene,
  room: RoomDefinition,
  assets: {
    originalAssetId: string;
    previewAssetId: string;
    imageWidth: number;
    imageHeight: number;
  },
  materials: Record<string, Pick<MaterialVersion, 'depthMm' | 'views'> | undefined> = {},
): Scene {
  const featureError = validateWallFeatureResize(scene, room)[0];
  if (featureError) throw new Error(featureError.message);
  const next = structuredClone(scene);
  next.room = { ...room };
  Object.assign(next, assets);
  delete next.backgroundAssetId;
  next.protection = EMPTY_MASK();
  next.surfaces = createRoomSurfaces(room, assets.imageWidth / assets.imageHeight).flatMap((surface) => {
    const oldFaces = scene.surfaces.filter((s) => s.roomFace === surface.roomFace && !s.region);
    const bands = oldFaces.filter((s) => s.reconstructionBand);
    const retained = [
      ...oldFaces.filter((s) => !s.reconstructionBand).slice(0, 1),
      ...bands.filter(
        (s, i) =>
          bands.findIndex(
            (b) =>
              b.reconstructionBand!.from === s.reconstructionBand!.from &&
              b.reconstructionBand!.to === s.reconstructionBand!.to,
          ) === i,
      ),
    ];
    const carried = (old: Surface): Surface => ({
      ...surface,
      id: old.id,
      name: old.name,
      materialVersionId: old.materialVersionId,
      tile: { ...old.tile },
      color: { ...old.color },
    });
    // Regions keep their millimetres; the part outside the new face is cut, an empty one goes.
    const regions = scene.surfaces.flatMap((old) => {
      if (!old.region || old.roomFace !== surface.roomFace) return [];
      const region = clipRegionToFace(old.region, roomFaceSizeMm(room, surface.roomFace!));
      return region ? [applyRoomSurfaceRegion(carried(old), region)] : [];
    });
    if (!retained.length) return [surface, ...regions];
    return [...retained.map((old) => applyRoomSurfaceBand(carried(old), old.reconstructionBand)), ...regions];
  });
  for (const fixture of next.fixtures) {
    fixture.occlusion = EMPTY_MASK();
    if (hasParentGlassSupport(fixture.reconstruction?.support)) continue;
    syncReconstructionHeight(room, fixture);
    reprojectFixture(room, fixture, assets.imageWidth / assets.imageHeight, materials, scene.wallFeatures);
  }
  syncBathRimAttachments(next);
  return next;
}
