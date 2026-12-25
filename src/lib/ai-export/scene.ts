import { SMC_CEILING_COLOR } from '../smc-ceiling';
import {
  categoryLabels,
  isImageAsset,
  type AssetRecord,
  type FixtureInstance,
  type MaterialCategory,
  type MaterialVersion,
  type RenderSnapshot,
  type Scene,
  type Surface,
} from '../types';
import { roomFaceSizeMm } from '../room-geometry';
import { baseSurfaceAt } from '../room-surface-regions';
import { finishAppearance } from '../render/finish';
import { facingOfDirection, nearestHorizontalDirection, viewDirectionAngle } from '../product-direction';
import { resolveBathRimFixture } from '../reconstruction/bath-rim';
import { isStandardModelOfPhoto } from '../standard-model-view';
import { hexToLinear, linearToHex } from '../reconstruction/photo-lighting';
import type { Pixels, RegionMask } from './color';
import type { RoomLayers } from './composite';
import type { ProductCrop } from './refine';
import type { FluxInputLayout } from './contract';
import { FLUX_KIND_PRIORITY, hasMixedWalls, regionShape } from './prompt';
import {
  FLUX_AZIMUTHS,
  FLUX_FIXTURE_KINDS,
  FLUX_MAX_FIXTURES,
  FLUX_MAX_SURFACES,
  type FluxFace,
  type FluxFinish,
  type FluxFixture,
  type FluxFixtureForm,
  type FluxFixtureKind,
  type FluxScene,
  type FluxSurface,
} from './scene-contract';

/** [left, top, right, bottom], normalised to an image. */
export type Box = [number, number, number, number];
type Point = { x: number; y: number };

const KINDS = new Set<string>(FLUX_FIXTURE_KINDS);
const HEX = /^#[0-9a-f]{6}$/i;
/** Below this share of the image the object is too small to describe usefully. */
const MIN_AREA = 0.0002;

function clampBox(points: Point[]): Box | undefined {
  if (!points.length || !points.every((p) => Number.isFinite(p.x) && Number.isFinite(p.y))) return;
  const clamp = (value: number) => Math.max(0, Math.min(1, value));
  const box: Box = [
    clamp(Math.min(...points.map((p) => p.x))),
    clamp(Math.min(...points.map((p) => p.y))),
    clamp(Math.max(...points.map((p) => p.x))),
    clamp(Math.max(...points.map((p) => p.y))),
  ];
  return box[2] > box[0] && box[3] > box[1] ? box : undefined;
}

/**
 * The fixture's box in the front (2D compositor) image, with the same maths as its fixture shader:
 * a perspective quad when present, otherwise the anchored rectangle rotated in pixel space.
 */
export function fixtureImageBox(fixture: FixtureInstance, aspect: number): Box | undefined {
  if (fixture.projectedQuad?.length === 4) return clampBox(fixture.projectedQuad);
  const { position: p, width: w, height: h, anchor: a } = fixture;
  if (![p.x, p.y, w, h, a.x, a.y, aspect].every(Number.isFinite) || w <= 0 || h <= 0 || aspect <= 0) return;
  const angle = ((fixture.rotation || 0) * Math.PI) / 180,
    c = Math.cos(angle),
    s = Math.sin(angle);
  return clampBox(
    [
      [-a.x, -a.y],
      [1 - a.x, -a.y],
      [1 - a.x, 1 - a.y],
      [-a.x, 1 - a.y],
    ].map(([u, v]) => {
      const dx = u * w * aspect,
        dy = v * h;
      return { x: p.x + (c * dx - s * dy) / aspect, y: p.y + (s * dx + c * dy) };
    }),
  );
}

/** Moves a box from the captured After image into the padded FLUX input image. */
export function toInputBox(box: Box, layout: FluxInputLayout): Box {
  const x = (value: number) => (layout.x + value * layout.contentWidth) / layout.width;
  const y = (value: number) => (layout.y + value * layout.contentHeight) / layout.height;
  return [x(box[0]), y(box[1]), x(box[2]), y(box[3])];
}

export function finishCategory(finish: string | undefined, kind?: FluxFixtureKind): FluxFinish {
  const text = finish?.trim() ?? '';
  const appearance = finishAppearance(text);
  const explicitMatte = /무광|매트|matt|엠보|emboss|논슬립|non-?slip/i.test(text);
  if (appearance.metalness > 0.5) return 'metal';
  if (appearance.gloss >= 0.95) return 'polished';
  if (appearance.gloss >= 0.6) return 'glossy';
  if (appearance.gloss >= 0.3) return 'semi-gloss';
  if (explicitMatte || !kind) return 'matte';
  // No usable finish text: ceramic sanitaryware is glazed, shower hardware is metal.
  return kind === 'toilet' || kind === 'basin' || kind === 'bath'
    ? 'glossy'
    : kind === 'faucet' || kind === 'shower'
      ? 'metal'
      : 'matte';
}

export type FixtureDraft = Omit<FluxFixture, 'color'> & {
  id: string;
  color?: string;
  captureBox: Box;
  area: number;
  /** Selected-direction product photo, read locally for its colour only; never sent. */
  photoAssetId?: string;
};

/** Options of the scene description (item 7); absent: the app's own. */
export type FluxSceneTuning = {
  /**
   * The form word of a photo basin standing on the floor: "floor-standing" (the app since item 7,
   * 2026-12-03); "pedestal" as before (a basin on an angled stand came back a round pedestal).
   */
  photoFloorBasin?: Extract<FluxFixtureForm, 'floor-standing' | 'pedestal'>;
};
/** Enum-only description of one placed fixture; undefined when it is not a known fixture kind. */
export function describeFixture(
  fixture: FixtureInstance,
  material: MaterialVersion | undefined,
  captureBox: Box,
  /** Which side the camera looks from (0 the front, 90 the right, 180 the back, −90 the left). */
  azimuth = 0,
  options: FluxSceneTuning = {},
): FixtureDraft | undefined {
  const r = fixture.reconstruction;
  const kind = (
    r && KINDS.has(r.kind) ? r.kind : material && KINDS.has(material.category) ? material.category : undefined
  ) as FluxFixtureKind | undefined;
  if (!kind) return;
  const face: FluxFace =
    fixture.roomPlacement?.face ?? (material?.installation === 'floor' ? 'floor' : 'back');
  const forms: FluxFixtureForm[] = [];
  if (kind === 'toilet') {
    forms.push(face === 'floor' ? 'floor-standing' : 'wall-hung');
    if (r?.toiletLidState) forms.push(r.toiletLidState === 'open' ? 'lid-open' : 'lid-closed');
  } else if (kind === 'basin') {
    forms.push(
      r?.basinVariant === 'pedestal'
        ? 'pedestal'
        : r?.basinVariant === 'vanity'
          ? 'countertop'
          : face === 'floor'
            ? // A photo basin on the floor: "pedestal" made the model draw a round pedestal for a basin on
              // an angled stand (item 7, docs/basin-photo-20261203.md); it is said "floor-standing". A
              // standard model keeps its own word.
              r
              ? 'pedestal'
              : (options.photoFloorBasin ?? 'floor-standing')
            : 'wall-hung',
    );
    if (r?.basinShape) forms.push(r.basinShape);
  } else if (kind === 'shower' && r?.showerVariant)
    forms.push(
      r.showerVariant === 'handheld-rail'
        ? 'handheld-rail'
        : r.showerVariant.startsWith('overhead')
          ? 'overhead'
          : 'handheld',
    );
  else if ((kind === 'mirror' || kind === 'mirrorCabinet') && r?.mirrorShape) forms.push(r.mirrorShape);
  else if (kind === 'vanity' || kind === 'wallCabinet' || kind === 'wallShelf' || kind === 'faucet')
    forms.push(face === 'floor' ? 'floor-standing' : 'wall-hung');
  if (material?.installation === 'suspended') forms.push('suspended');
  else if (material?.installation === 'embedded' && !forms.includes('built-in')) forms.push('built-in');

  const scale = fixture.roomPlacement?.scale ?? 1;
  const size = (value: number | undefined) =>
    Math.max(1, Math.min(20000, Number.isFinite(value) ? (value as number) * scale : 1));
  const photo = r
    ? undefined
    : material?.views?.[fixture.viewIndex]?.assetId ||
      material?.coverAssetId ||
      material?.imageAssetIds?.[0] ||
      undefined;
  const color =
    r && HEX.test(r.color) ? r.color : material && HEX.test(material.color) ? material.color : undefined;
  // A photo product faces where its angle name says in the room (the same rule the 3D room uses);
  // the text says it as the image shows it: a camera turned by `azimuth` sees a product that faces
  // `base` facing `base − azimuth` (towards the camera when that is 0).
  const base = r ? undefined : viewDirectionAngle(material?.views?.[fixture.viewIndex]?.direction);
  const facing =
    base === undefined ? undefined : facingOfDirection(nearestHorizontalDirection(base - azimuth).name);
  return {
    id: fixture.id,
    kind,
    forms: forms.slice(0, 4),
    face,
    ...(color ? { color: color.toLowerCase() } : {}),
    finish: finishCategory(material?.finish, kind),
    ...(facing ? { facing } : {}),
    sizeMm: [
      size(r?.widthMm ?? fixture.roomPlacement?.widthMm ?? material?.widthMm),
      size(r?.heightMm ?? fixture.roomPlacement?.heightMm ?? material?.heightMm),
      size(r?.depthMm ?? material?.depthMm),
    ],
    box: captureBox,
    captureBox,
    area: (captureBox[2] - captureBox[0]) * (captureBox[3] - captureBox[1]),
    ...(photo ? { photoAssetId: photo } : {}),
  };
}

/** Easily replaced kinds first, larger first within a kind; ties keep scene order. */
export function orderFixtures<T extends { kind: FluxFixtureKind; area: number }>(drafts: T[]): T[] {
  return drafts
    .map((draft, index) => ({ draft, index }))
    .sort(
      (a, b) =>
        FLUX_KIND_PRIORITY[a.draft.kind] - FLUX_KIND_PRIORITY[b.draft.kind] ||
        b.draft.area - a.draft.area ||
        a.index - b.index,
    )
    .map(({ draft }) => draft);
}

const KOREAN_WHERE = (box: Box) => {
  const x = (box[0] + box[2]) / 2,
    y = (box[1] + box[3]) / 2;
  const h = x < 0.36 ? '왼쪽' : x > 0.64 ? '오른쪽' : '가운데';
  const v = y < 0.36 ? '위' : y > 0.64 ? '아래' : '';
  return v ? `${h} ${v}` : h;
};

const whole = (image: { width: number; height: number }) => ({
  x: 0,
  y: 0,
  width: image.width,
  height: image.height,
});
function toHex(r: number, g: number, b: number) {
  return `#${[r, g, b].map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
}
/** Alpha-weighted mean colour of a region, read from a small resample. */
function averageColor(
  source: CanvasImageSource,
  region: { x: number; y: number; width: number; height: number },
): string | undefined {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 48;
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context || region.width < 1 || region.height < 1) return;
  context.drawImage(source, region.x, region.y, region.width, region.height, 0, 0, 48, 48);
  const data = context.getImageData(0, 0, 48, 48).data;
  let r = 0,
    g = 0,
    b = 0,
    weight = 0;
  for (let i = 0; i < data.length; i += 4) {
    const a = data[i + 3] / 255;
    r += data[i] * a;
    g += data[i + 1] * a;
    b += data[i + 2] * a;
    weight += a;
  }
  return weight > 1 ? toHex(r / weight, g / weight, b / weight) : undefined;
}

async function assetBitmap(reader: FluxAssetReader, id: string | undefined) {
  if (!id) return;
  try {
    const asset = await reader(id);
    return asset && isImageAsset(asset) ? await createImageBitmap(asset.blob) : undefined;
  } catch {
    return;
  }
}

/**
 * A material colour as image 0 shows it: under a comparison photo's light (RenderSnapshot.lighting,
 * linear RGB) the render is darker or warmer than the stored colour, and the text must name the
 * colour the model sees, or text and image disagree.
 */
export function litColor(hex: string, lighting: RenderSnapshot['lighting']): string {
  if (!lighting) return hex;
  const linear = hexToLinear(hex);
  return linearToHex([
    linear[0] * lighting[0],
    linear[1] * lighting[1],
    linear[2] * lighting[2],
  ]).toLowerCase();
}

export type FluxAssetReader = (id: string) => Promise<AssetRecord | undefined>;
/** One After capture plus the snapshot it was rendered from (and 3D boxes when the viewer drew it). */
export type FluxCaptureSource = {
  blob: Blob;
  snapshot: RenderSnapshot;
  reader: FluxAssetReader;
  boxes?: Record<string, Box>;
  /** Which wall, floor or fixture covers each capture pixel, for the result's colour check. */
  regions?: RegionMask;
  /** Where each region (a part of a face with its own tile) is in the capture, keyed by surface id. */
  surfaceBoxes?: Record<string, Box>;
  /** Paint colour of the ceiling the view shows (with its one light panel); none otherwise. */
  ceiling?: string;
  /** A view from outside with the near walls cut away and a plain backdrop (the orbit view). */
  cutaway?: boolean;
  /** Which side that view looks from: 0 the front, 90 the right, 180 the back, −90 the left. */
  azimuth?: number;
  /** The composite export: the same frame split into room and fixture layers. */
  layers?: RoomLayers;
  /**
   * The per-product export: each repaintable product's close-up from the same camera, and the real
   * product's photo on white (within the model's input size) for those that have one.
   */
  refine?: { crops: ProductCrop[]; references: Record<string, Blob> };
  /**
   * The same frame with every joint drawn wide enough to see in the model input (joints.ts): never
   * sent, only for judging which faces' joints the model moved. Absent without a room.
   */
  joints?: Blob;
  /**
   * Today's method: the same frame with the fixtures hidden (their shadows kept) and its regions, for
   * the finishing steps on where the model drew its fixtures (fixture-outline.ts). Never sent.
   * `soft`: the same drawn with less gloss (joints.ts GLARE_SOFT_ROUGHNESS), the walls' light without
   * the glossy tiles' reflection of the ceiling light (docs/wall-glare-20261121.md).
   */
  behind?: { image: Pixels; regions: RegionMask; soft?: Pixels };
};

/**
 * Whether a capture shows its ceiling (at least 1% of the frame): the ceiling and its light panel
 * are the only room pixels outside every face and fixture; the backdrop (`outside`) is not room.
 * The ceiling sentence is sent only then, so the text never names what the image lacks. (An orbit
 * view hides the ceiling, so it never has one.)
 */
export function visibleCeiling(mask: RegionMask): boolean {
  let unlabelled = 0;
  mask.data.forEach((label, i) => {
    if (label === 0 && !mask.outside?.[i]) unlabelled++;
  });
  return unlabelled >= mask.data.length * 0.01;
}

/**
 * The kinds worth repainting alone. Glass, doors, windows, curtains and mirrors are thin or see-through
 * (a cut-out cannot hold them) and stay as rendered.
 */
const REFINE_KINDS = new Set<string>([
  'toilet',
  'basin',
  'vanity',
  'bath',
  'shower',
  'faucet',
  'mirrorCabinet',
  'wallCabinet',
  'wallShelf',
]);
export type RefineTarget = {
  id: string;
  /** The real product's photo, when the target has one; a standard model has none. */
  referenceAssetId?: string;
  /**
   * A photo product the person switched to its standard model ("표준 모형으로 보기"), not a model a
   * photo reconstruction made. The dialog still repaints it when asked, but does not open on that
   * method for it alone (the whole-room conversion was steadier from above, see flux-export.md).
   */
  fromPhoto?: boolean;
};
/**
 * The placed products the per-product export repaints: a standard model (no photo) of a kind in
 * REFINE_KINDS. A product photo is a photograph already and is left as it is (an older 360°
 * material is its flat capture now, so it is left as it is too).
 */
export function refineTargets(snapshot: Pick<RenderSnapshot, 'scene' | 'materials'>): RefineTarget[] {
  const targets: RefineTarget[] = [];
  const { scene } = snapshot;
  for (const fixture of scene.fixtures) {
    if (resolveBathRimFixture(scene, fixture).status === 'held') continue;
    const reconstruction = fixture.reconstruction;
    if (reconstruction && REFINE_KINDS.has(reconstruction.kind))
      targets.push({
        id: fixture.id,
        ...(isStandardModelOfPhoto(fixture, snapshot.materials[fixture.materialVersionId])
          ? { fromPhoto: true }
          : {}),
      });
  }
  return targets;
}

/**
 * How many placed products the 3D room draws as their own photos (no standard model): the export
 * dialog opens on the empty-room method for such a design, so the products stay their photos and the
 * model never redraws them (docs/photo-products-20261115.md).
 */
export function photoProductCount(snapshot: Pick<RenderSnapshot, 'scene' | 'materials'>): number {
  return snapshot.scene.fixtures.filter((fixture) => {
    if (fixture.reconstruction) return false;
    const material = snapshot.materials[fixture.materialVersionId];
    return !!(
      material?.views?.[fixture.viewIndex]?.assetId ||
      material?.coverAssetId ||
      material?.imageAssetIds?.[0]
    );
  }).length;
}

/** A wall that covers at least this share of the capture is asked about in the result check. */
const MIN_WALL_SHARE = 0.02;
const WALL_ORDER = ['left', 'back', 'right'] as const;
/**
 * The walls the capture shows (left, back, right in that order), read from its region mask: a
 * region is a scene surface (`surface:<id>`, its room face) or a bare face (`face:<face>`).
 */
export function visibleWalls(
  mask: RegionMask,
  scene: Pick<Scene, 'surfaces'>,
): (typeof WALL_ORDER)[number][] {
  const counts = new Uint32Array(256);
  for (const label of mask.data) counts[label]++;
  const cover = new Map<string, number>();
  mask.regions.forEach((region, index) => {
    if (region.kind !== 'wall') return;
    const face = region.key.startsWith('face:')
      ? region.key.slice(5)
      : scene.surfaces.find((surface) => 'surface:' + surface.id === region.key)?.roomFace;
    if (face) cover.set(face, (cover.get(face) ?? 0) + counts[index + 1]);
  });
  const total = mask.width * mask.height;
  return WALL_ORDER.filter((face) => (cover.get(face) ?? 0) >= total * MIN_WALL_SHARE);
}
export type FluxPlacedProduct = { id: string; label: string; where: string; face: FluxFace };
export type FluxGrounding = { scene: FluxScene; placed: FluxPlacedProduct[] };

/**
 * Builds the structured scene for one FLUX request: what each placed fixture is, where it sits in
 * the model input and its colour, plus the tile surfaces. Only this text-able data is sent.
 */
export async function buildFluxGrounding(input: {
  snapshot: RenderSnapshot;
  reader: FluxAssetReader;
  capture: ImageBitmap;
  layout: FluxInputLayout;
  /** Boxes from the 3D viewer, keyed by fixture id; the 2D path derives them from the scene. */
  boxes?: Record<string, Box>;
  /** Capture boxes of the regions, keyed by surface id (FluxCaptureSource.surfaceBoxes). */
  surfaceBoxes?: Record<string, Box>;
  /** Ceiling paint of a view that shows it; it is named under the photo's light, like the tiles. */
  ceiling?: string;
  /** An outside view with the near walls cut away: the prompt says so (FLUX_CUTAWAY_SENTENCE). */
  cutaway?: boolean;
  /** Which side the view looks from (see describeFixture); the front when absent. */
  azimuth?: number;
  /** Options (FluxSceneTuning); absent: the app's own. */
  tuning?: FluxSceneTuning;
}): Promise<FluxGrounding> {
  const { snapshot, reader, capture, layout, boxes } = input;
  const scene = snapshot.scene;
  const aspect = capture.width / capture.height;
  const drafts: FixtureDraft[] = [];
  for (const fixture of scene.fixtures) {
    if (resolveBathRimFixture(scene, fixture).status === 'held') continue;
    const box = boxes ? boxes[fixture.id] : fixtureImageBox(fixture, aspect);
    if (!box) continue;
    const draft = describeFixture(
      fixture,
      snapshot.materials[fixture.materialVersionId],
      box,
      input.azimuth ?? 0,
      input.tuning,
    );
    if (draft && draft.area >= MIN_AREA) drafts.push(draft);
  }
  const ordered = orderFixtures(drafts).slice(0, FLUX_MAX_FIXTURES);
  const pixels = (box: Box) => ({
    x: box[0] * capture.width,
    y: box[1] * capture.height,
    width: (box[2] - box[0]) * capture.width,
    height: (box[3] - box[1]) * capture.height,
  });
  const fixtures: FluxFixture[] = [];
  const placed: FluxPlacedProduct[] = [];
  for (const draft of ordered) {
    let color = draft.color && litColor(draft.color, snapshot.lighting);
    if (!color) {
      const photo = await assetBitmap(reader, draft.photoAssetId);
      const average = photo ? averageColor(photo, whole(photo)) : undefined;
      color = average && litColor(average, snapshot.lighting);
      photo?.close();
    }
    // Read from the render itself: already under the photo's light.
    color ??= averageColor(capture, pixels(draft.captureBox));
    fixtures.push({
      kind: draft.kind,
      forms: draft.forms,
      face: draft.face,
      color: (color ?? '#ffffff').toLowerCase(),
      finish: draft.finish,
      ...(draft.facing ? { facing: draft.facing } : {}),
      sizeMm: draft.sizeMm,
      box: toInputBox(draft.captureBox, layout),
    });
    placed.push({
      id: draft.id,
      label: categoryLabels[draft.kind as MaterialCategory] ?? draft.kind,
      where: KOREAN_WHERE(draft.captureBox),
      face: draft.face,
    });
  }

  const surfaces: FluxSurface[] = [];
  const textureColors = new Map<string, string | undefined>();
  const describe = async (surface: Surface): Promise<Omit<FluxSurface, 'faces'> | undefined> => {
    const material = surface.materialVersionId ? snapshot.materials[surface.materialVersionId] : undefined;
    if (!material || material.category !== 'tile') return undefined;
    const textureId = material.textureAssetIds[0] ?? material.coverAssetId;
    if (textureId && !textureColors.has(textureId)) {
      const bitmap = await assetBitmap(reader, textureId);
      textureColors.set(textureId, bitmap ? averageColor(bitmap, whole(bitmap)) : undefined);
      bitmap?.close();
    }
    const color =
      (textureId && textureColors.get(textureId)) || (HEX.test(material.color) ? material.color : undefined);
    if (!color || !HEX.test(surface.tile.groutColor)) return undefined;
    return {
      color: litColor(color.toLowerCase(), snapshot.lighting),
      tileMm: [
        Math.max(1, Math.min(20000, material.widthMm)),
        Math.max(1, Math.min(20000, material.heightMm)),
      ],
      pattern: surface.tile.pattern === 'brick' ? 'brick' : 'grid',
      groutColor: litColor(surface.tile.groutColor.toLowerCase(), snapshot.lighting),
      groutMm: Math.max(0, Math.min(50, surface.tile.groutWidth)),
      finish: finishCategory(material.finish),
    };
  };
  // Faces with the same tile, layout and grout are described once ("Back wall and left wall: …").
  const key = (s: Omit<FluxSurface, 'faces'>) =>
    JSON.stringify([s.color, s.tileMm, s.pattern, s.groutColor, s.groutMm, s.finish]);
  for (const surface of scene.surfaces) {
    if (surface.region) continue;
    const entry = await describe(surface);
    if (!entry) continue;
    const face: FluxFace = surface.roomFace ?? (surface.kind === 'floor' ? 'floor' : 'back');
    const same = surfaces.find((s) => key(s) === key(entry));
    if (same) {
      if (!same.faces.includes(face)) same.faces.push(face);
    } else if (surfaces.length < FLUX_MAX_SURFACES) surfaces.push({ faces: [face], ...entry });
  }
  // A region is said on its own after the faces, with where it is in image 0, largest first; one
  // with its face's own tile says nothing new and is left out.
  const regions: { surface: FluxSurface; area: number }[] = [];
  for (const surface of scene.surfaces) {
    const captured = surface.region && surface.roomFace ? input.surfaceBoxes?.[surface.id] : undefined;
    const entry = captured && (await describe(surface));
    if (!captured || !entry || !scene.room) continue;
    const size = roomFaceSizeMm(scene.room, surface.roomFace!);
    const middle = (surface.region!.topMm + surface.region!.heightMm / 2) / size.height;
    const under = baseSurfaceAt(scene, surface.roomFace!, middle);
    const base = under && (await describe(under));
    if (base && key(base) === key(entry)) continue;
    const box = toInputBox(captured, input.layout);
    regions.push({
      surface: {
        faces: [surface.roomFace!],
        ...entry,
        box,
        shape: regionShape({
          left: surface.region!.leftMm / size.width,
          top: surface.region!.topMm / size.height,
          right: (surface.region!.leftMm + surface.region!.widthMm) / size.width,
          bottom: (surface.region!.topMm + surface.region!.heightMm) / size.height,
        }),
      },
      area: (box[2] - box[0]) * (box[3] - box[1]),
    });
  }
  regions.sort((a, b) => b.area - a.area);
  for (const region of regions) if (surfaces.length < FLUX_MAX_SURFACES) surfaces.push(region.surface);
  // A shown ceiling is the scene's SMC one when it has it, and the viewer's paint otherwise.
  const smc = snapshot.scene.ceiling;
  const ceiling =
    input.ceiling && HEX.test(input.ceiling)
      ? smc
        ? {
            color: litColor(SMC_CEILING_COLOR, snapshot.lighting),
            light: smc.light ? ('flat-panel' as const) : ('none' as const),
            material: 'smc' as const,
          }
        : { color: litColor(input.ceiling.toLowerCase(), snapshot.lighting), light: 'flat-panel' as const }
      : undefined;
  const described: FluxScene = {
    version: 1,
    fixtures,
    surfaces,
    ...(ceiling ? { ceiling } : {}),
    ...(input.cutaway ? { view: 'cutaway' as const } : {}),
  };
  const side = FLUX_AZIMUTHS.find((a) => a === (input.azimuth ?? 0));
  // What the sentences of a room with a region or walls of different tiles need (prompt.ts arrangeWalls).
  if (side !== undefined && hasMixedWalls(described)) described.azimuth = side;
  return { scene: described, placed };
}

/**
 * The scene an empty-room export sends: no fixtures (a described fixture gets drawn), and neither the camera's
 * side nor a region's shape, which its prompt does not read.
 */
export function emptyRoomScene(scene: FluxScene, mode: NonNullable<FluxScene['mode']>): FluxScene {
  const sent = { ...scene, surfaces: scene.surfaces.map((surface) => ({ ...surface })), fixtures: [], mode };
  delete sent.azimuth;
  for (const surface of sent.surfaces) delete surface.shape;
  return sent;
}

/**
 * The region keys (RegionMask) of a room's walls when it has a region or walls of different tiles, none
 * otherwise: where the finishing steps look for places the model painted with another tile (current-refine.ts
 * `mixedWalls`).
 */
export function mixedWallKeys(design: Scene, described: FluxScene | undefined): string[] {
  if (!described || !hasMixedWalls(described)) return [];
  return design.surfaces
    .filter((surface) => (surface.roomFace ?? surface.kind) !== 'floor')
    .map((surface) => `surface:${surface.id}`);
}
