/**
 * Can a user make this After design on the editor's screen? (docs/real-scenes-20261223.md 1절, step 187.)
 * Steps 181–186 were tried on scenes with the standard shower, which no After can hold. Every new scene
 * tree is checked here first (`assertMakeable`); it stops and names the fixture that breaks a rule.
 *
 * Two inputs, one set of rules: a trial's spec (scene-builder.ts SceneSpec) and a design as the app saves
 * it (types.ts Scene with its material versions). Where the app has a rule as code, that code is asked.
 */
import { snapFluxOrbit } from '../../src/lib/ai-export/view';
import { getPlacementViewIndex } from '../../src/lib/material-images';
import { isManagedKind } from '../../src/lib/material-kinds';
import { regionShapeIssue, regionsOverlap } from '../../src/lib/room-surface-regions';
import { roomDefinitionSchema, roomPlacementSchema } from '../../src/lib/room-validation';
import { standardModelKind, STANDARD_MODEL_KINDS } from '../../src/lib/standard-model-view';
import type { RoomDimensions, RoomFace } from '../../src/lib/room-types';
import type { MaterialVersion, Scene, SurfaceRegion } from '../../src/lib/types';
import { validateWallFeatures } from '../../src/lib/wall-features';
import type { SceneSpec } from '../export-photoreal/scene-builder';

/** `what` is the fixture's (or part's) id; `rule` is a line of the document's table. */
export type SceneProblem = {
  what: string;
  rule: 'room' | 'tile' | 'photo-product' | 'standard-model' | 'wall-feature' | 'region' | 'ceiling' | 'view';
  why: string;
};
type Product = Pick<MaterialVersion, 'category' | 'views' | 'usage' | 'textureAssetIds'>;
/** What the switch sets or its few options change (standard-model-switch.tsx); nothing else is reachable. */
const MODEL_OPTIONS: Record<string, readonly string[]> = {
  toilet: ['toiletLidState'],
  basin: ['basinVariant', 'basinShape', 'bowlCount'],
  bath: [],
};
const FACES: readonly RoomFace[] = ['floor', 'back', 'left', 'right'];
const faceSize = (room: RoomDimensions, face: RoomFace) =>
  face === 'floor'
    ? { width: room.widthMm, height: room.depthMm }
    : { width: face === 'back' ? room.widthMm : room.depthMm, height: room.heightMm };

function modelProblem(what: string, kind: string, options: readonly string[]): SceneProblem | undefined {
  if (!(STANDARD_MODEL_KINDS as readonly string[]).includes(kind))
    return {
      what,
      rule: 'standard-model',
      why: `표준 모형 '${kind}'은(는) After에 놓을 수 없어요. 되는 종류: ${STANDARD_MODEL_KINDS.join(', ')}`,
    };
  const odd = options.filter((o) => !MODEL_OPTIONS[kind].includes(o));
  return odd.length
    ? { what, rule: 'standard-model', why: `화면에서 고를 수 없는 모형 설정: ${odd.join(', ')}` }
    : undefined;
}
function productProblem(
  what: string,
  material: Product | undefined,
  face: RoomFace,
): SceneProblem | undefined {
  const say = (why: string): SceneProblem => ({ what, rule: 'photo-product', why });
  if (!material) return say('등록된 자재가 아니에요.');
  if (material.category === 'tile' || !isManagedKind(material.category))
    return say(`'${material.category}'은(는) 제품으로 고를 수 없는 종류예요.`);
  if (!FACES.includes(face)) return say(`붙일 수 없는 면이에요: ${face}`);
  if (getPlacementViewIndex(material, face).index < 0)
    return say('방에 쓸 방향 사진이 없어요(위·아래 사진뿐).');
  return undefined;
}
function tileProblem(what: string, material: Product | undefined, face: RoomFace): SceneProblem | undefined {
  const say = (why: string): SceneProblem => ({ what, rule: 'tile', why });
  if (!material || material.category !== 'tile') return say('등록된 타일이 아니에요.');
  if (!material.textureAssetIds.length) return say('타일 그림이 없어요.');
  const need = face === 'floor' ? 'floor' : 'wall';
  return material.usage === 'both' || material.usage === need
    ? undefined
    : say(`${need === 'floor' ? '바닥' : '벽'}에 쓸 수 없는 타일이에요.`);
}
function regionProblems(
  regions: { what: string; face: RoomFace; region: SurfaceRegion }[],
  room: RoomDimensions,
) {
  const problems: SceneProblem[] = [];
  regions.forEach((r, i) => {
    const issue = regionShapeIssue(r.region, faceSize(room, r.face));
    if (issue) problems.push({ what: r.what, rule: 'region', why: issue });
    if (regions.slice(0, i).some((o) => o.face === r.face && regionsOverlap(o.region, r.region)))
      problems.push({ what: r.what, rule: 'region', why: '다른 부분 타일과 겹쳐요.' });
  });
  return problems;
}
const roomProblems = (room: unknown): SceneProblem[] =>
  roomDefinitionSchema.safeParse({ kind: 'parametric', version: 1, ...(room as object) }).success
    ? []
    : [{ what: 'room', rule: 'room', why: '공간 크기 창에서 만들 수 없는 방이에요.' }];
export function viewProblems(view: { azimuth: number; elevation?: number }): SceneProblem[] {
  const at = { azimuth: view.azimuth, elevation: view.elevation ?? 0 };
  const snapped = snapFluxOrbit(at);
  const turn = (((snapped.azimuth - at.azimuth) % 360) + 360) % 360;
  return turn === 0 && snapped.elevation === at.elevation
    ? []
    : [{ what: 'view', rule: 'view', why: '내보내기 창의 네 방향(정면·오른쪽·뒤·왼쪽)이 아니에요.' }];
}

/** A trial scene's spec, with the materials it names (by material id). */
export function specProblems(
  spec: SceneSpec,
  materials: Record<string, Product | undefined>,
): SceneProblem[] {
  const regions = (spec.regions ?? []).map((r, i) => ({
    what: `region-${i + 1}`,
    face: r.face,
    region: r,
    id: r.materialId,
  }));
  return [
    ...roomProblems(spec.room),
    tileProblem('wall', materials[spec.wall], 'back'),
    tileProblem('floor', materials[spec.floor], 'floor'),
    ...(spec.standard ?? []).map((s) => modelProblem(s.id, s.kind, Object.keys(s.extra ?? {}))),
    ...(spec.products ?? []).map((p) => productProblem(p.id, materials[p.materialId], p.face)),
    ...regions.map((r) => tileProblem(r.what, materials[r.id], r.face)),
    ...regionProblems(regions, spec.room),
    ...validateWallFeatures(spec.room, spec.features).map((i) => ({
      what: i.featureId ?? 'wallFeatures',
      rule: 'wall-feature' as const,
      why: i.message,
    })),
    ...viewProblems(spec),
  ].filter((p): p is SceneProblem => !!p);
}

/** A design as the app saved it, with its material versions (by version id) and the export's view. */
export function designProblems(
  scene: Scene,
  materials: Record<string, MaterialVersion | undefined>,
  view: { azimuth: number; elevation?: number } = { azimuth: 0 },
): SceneProblem[] {
  const { room } = scene;
  if (!room) return [{ what: 'room', rule: 'room', why: '방 치수가 없는 장면이에요.' }];
  const problems: (SceneProblem | undefined)[] = [
    ...roomProblems(room),
    ...scene.surfaces.map((s) =>
      s.materialVersionId ? tileProblem(s.name, materials[s.materialVersionId], s.roomFace!) : undefined,
    ),
    ...regionProblems(
      scene.surfaces.flatMap((s) =>
        s.region ? [{ what: s.name, face: s.roomFace!, region: s.region }] : [],
      ),
      room,
    ),
    ...validateWallFeatures(room, scene.wallFeatures).map((i) => ({
      what: i.featureId ?? 'wallFeatures',
      rule: 'wall-feature' as const,
      why: i.message,
    })),
    ...(scene.ceiling && scene.ceiling.kind !== 'smc'
      ? [{ what: 'ceiling', rule: 'ceiling' as const, why: 'SMC 천장만 넣을 수 있어요.' }]
      : []),
    ...viewProblems(view),
  ];
  for (const f of scene.fixtures) {
    const material = materials[f.materialVersionId];
    if (!roomPlacementSchema.safeParse(f.roomPlacement).success) {
      problems.push({ what: f.name, rule: 'photo-product', why: '방의 면에 놓이지 않았어요.' });
      continue;
    }
    problems.push(productProblem(f.name, material, f.roomPlacement!.face));
    if (!f.reconstruction) continue;
    // A model in the After is always the switch on a photo product of the same kind.
    if (standardModelKind(material) !== f.reconstruction.kind)
      problems.push(
        modelProblem(f.name, f.reconstruction.kind, []) ?? {
          what: f.name,
          rule: 'standard-model',
          why: '같은 종류의 사진 제품을 바꾼 모형이 아니에요.',
        },
      );
  }
  return problems.filter((p): p is SceneProblem => !!p);
}

/** Stops with every broken rule, naming the fixture. */
export function assertMakeable(scene: string, problems: SceneProblem[]): void {
  if (problems.length)
    throw new Error(
      `${scene}: 화면에서 만들 수 없는 장면이에요.\n` +
        problems.map((p) => `- ${p.what} (${p.rule}): ${p.why}`).join('\n'),
    );
}
