import { isColorShiftWarning, lightnessWarning, type FaceChange } from './color';
import {
  FLUX_LARGE_EXTRAS,
  type FluxCheckResult,
  type FluxCheckWall,
  type FluxExtra,
  type FluxExtraKind,
  type FluxExtraPlace,
} from './check-contract';
import type { FluxFace, FluxFixtureKind } from './scene-contract';

/**
 * What a FLUX result's checks mean for the user, as short Korean lines in one order of importance:
 * placed products that moved or vanished, objects nobody placed, a wall whose tile layout changed,
 * then colour. Pure, so the rules are unit-tested; the dialog only lays the lines out.
 */

/** Extra kinds that name the same object as a placed fixture kind. */
const SAME_AS_PLACED: Partial<Record<FluxExtraKind, readonly FluxFixtureKind[]>> = {
  window: ['window'],
  door: ['door'],
  glassPartition: ['glassPartition', 'showerCurtain'],
  wallSection: ['lowPartition'],
  shelf: ['wallShelf'],
  showerHead: ['shower'],
  mirror: ['mirror', 'mirrorCabinet'],
  cabinet: ['vanity', 'wallCabinet', 'mirrorCabinet'],
  bathtub: ['bath'],
  toilet: ['toilet'],
  basin: ['basin', 'vanity'],
};
/**
 * Whether an extra of a placed kind may still be that fixture: on its own wall or a neighbouring
 * one (the model names the wall of an object near a corner loosely: the left-wall shower in a
 * corner view came back "on the back wall"), or anywhere but the ceiling for something standing on
 * the floor. Only the facing wall, the ceiling and the middle of the room are far enough to mean a
 * second one (the user example's shower on the right wall). Without a known face: the fixture.
 */
function nearPlace(face: FluxFace | undefined, place: FluxExtraPlace) {
  if (!face || face === place) return true;
  if (face === 'floor') return place !== 'ceiling';
  if (face === 'back') return place === 'left' || place === 'right' || place === 'floor';
  return place === 'back' || place === 'floor';
}
/** A box touching the left or right edge shows the fixture cut off; "not there" is no evidence. */
const EDGE = 0.005;
const cutOff = (box?: readonly number[]) => !!box && (box[0] <= EDGE || box[2] >= 1 - EDGE);

export type FluxPlacedFixture = { kind: FluxFixtureKind; face?: FluxFace; box?: readonly number[] };
export type FluxCheckReading = {
  /** Placed fixtures (by index) the model did not find where they were. */
  missing: number[];
  /** Placed fixtures not found in place, whose kind the model sees far from where they were. */
  moved: { index: number; to: FluxExtraPlace }[];
  /**
   * What the dialog reports as added: a large, room-changing object (window, door, glass partition,
   * a piece of wall), or a second one of a placed kind far from it; large ones first.
   */
  extras: FluxExtra[];
  /**
   * Small unplaced objects the model named. Kept with the answer, not shown: in the 2026-09-27
   * comparison half of them were wrong (glass reflections as mirrors, a glass bar as a towel bar).
   */
  minor: FluxExtra[];
  /** Walls the model says show a band or panel of another tile layout (not shown, see the dialog). */
  tiles: FluxCheckWall[];
  /** Whether this answer covered added objects at all (an older server's does not). */
  extrasChecked: boolean;
};

/**
 * In the composite export the model got the room empty and our fixtures go on top afterwards, so
 * nothing it draws is a placed fixture: sanitary ware and a shower it adds are reported with the
 * large objects, the rest stays with the answer.
 */
const ADDED_TO_EMPTY_ROOM: readonly FluxExtraKind[] = ['toilet', 'basin', 'bathtub', 'showerHead'];

export function readFluxCheck(
  result: FluxCheckResult,
  placed: readonly FluxPlacedFixture[],
  options: { emptyRoom?: boolean } = {},
): FluxCheckReading {
  if (options.emptyRoom) {
    const shown = (extra: FluxExtra) =>
      FLUX_LARGE_EXTRAS.includes(extra.kind) || ADDED_TO_EMPTY_ROOM.includes(extra.kind);
    const found = result.extras ?? [];
    return {
      missing: [],
      moved: [],
      extras: [
        ...found.filter((extra) => FLUX_LARGE_EXTRAS.includes(extra.kind)),
        ...found.filter((extra) => shown(extra) && !FLUX_LARGE_EXTRAS.includes(extra.kind)),
      ],
      minor: found.filter((extra) => !shown(extra)),
      tiles: (result.walls ?? []).filter((wall) => wall.uniformTiles === 'no').map((wall) => wall.face),
      extrasChecked: !!result.extras,
    };
  }
  const missing = new Set(
    result.fixtures.flatMap((entry, i) => (entry.present === 'no' && !cutOff(placed[i]?.box) ? [i] : [])),
  );
  const moved: FluxCheckReading['moved'] = [];
  const extras: FluxExtra[] = [];
  const minor: FluxExtra[] = [];
  const large = (extra: FluxExtra) => FLUX_LARGE_EXTRAS.includes(extra.kind);
  for (const extra of result.extras ?? []) {
    const kinds = SAME_AS_PLACED[extra.kind] ?? [];
    const candidates = placed.flatMap((fixture, index) => (kinds.includes(fixture.kind) ? [index] : []));
    if (!candidates.length) {
      (large(extra) ? extras : minor).push(extra);
      continue;
    }
    // A placed one the model did not find, seen elsewhere: moved. On its own wall or floor it only
    // drifted off its box, and the missing warning stays.
    const gone = candidates.find((i) => missing.has(i) && !moved.some((m) => m.index === i));
    if (gone !== undefined) {
      if (placed[gone].face !== extra.place) moved.push({ index: gone, to: extra.place });
      continue;
    }
    // The fixture itself (a part of it, or drawn a little off its box), or a second one far away.
    if (!candidates.some((i) => nearPlace(placed[i].face, extra.place))) extras.push(extra);
  }
  return {
    missing: [...missing].filter((i) => !moved.some((m) => m.index === i)),
    moved,
    extras: [...extras.filter(large), ...extras.filter((extra) => !large(extra))],
    minor,
    tiles: (result.walls ?? []).filter((wall) => wall.uniformTiles === 'no').map((wall) => wall.face),
    extrasChecked: !!result.extras,
  };
}

export const FLUX_EXTRA_LABELS: Record<FluxExtraKind, string> = {
  window: '창문',
  door: '문',
  glassPartition: '유리 칸막이',
  wallSection: '벽 조각',
  shelf: '선반',
  towelBar: '수건걸이',
  paperHolder: '휴지걸이',
  showerHead: '샤워기',
  flushButton: '물 내림 버튼',
  mirror: '거울',
  cabinet: '수납장',
  bathtub: '욕조',
  toilet: '변기',
  basin: '세면대',
  other: '다른 물건',
};
export const FLUX_PLACE_LABELS: Record<FluxExtraPlace, string> = {
  left: '왼쪽 벽',
  back: '뒷벽',
  right: '오른쪽 벽',
  floor: '바닥',
  ceiling: '천장',
  middle: '가운데',
};
const FACE_LABELS: Record<FluxFace, string> = {
  left: '왼쪽 벽',
  back: '뒷벽',
  right: '오른쪽 벽',
  floor: '바닥',
};

/** True when a Korean word ends in a final consonant (받침). */
function hasFinal(word: string) {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 !== 0;
}
/** 이/가 after a word. */
export const subject = (word: string) => word + (hasFinal(word) ? '이' : '가');
/** (으)로 after a word: 로 after a vowel or ㄹ. */
const toward = (word: string) => {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return word + (hasFinal(word) && code % 28 !== 8 ? '으로' : '로');
};

const SHIFT_WORDS: Record<FaceChange['shift'], string> = {
  warmer: '따뜻하게(노랗게)',
  cooler: '차갑게(푸르게)',
  'more-saturated': '진하게',
  'less-saturated': '옅게',
  hue: '다른 색으로',
};
const KIND_WORDS = { wall: '벽', floor: '바닥' } as const;
/** One phrase per surface kind for a colour that moved: the face that changed most. */
export function colorChangeLines(warnings: FaceChange[]) {
  return (['wall', 'floor'] as const).flatMap((kind) => {
    const worst = warnings
      .filter((w) => w.kind === kind && isColorShiftWarning(w))
      .sort((a, b) => b.colorDeltaE - a.colorDeltaE)[0];
    return worst
      ? [{ kind, text: `${KIND_WORDS[kind]} 타일 색이 원본보다 ${SHIFT_WORDS[worst.shift]}` }]
      : [];
  });
}
/** One phrase per surface kind for a lightness that moved a lot: the face that moved most. */
export function lightnessChangeLines(warnings: FaceChange[]) {
  return (['wall', 'floor'] as const).flatMap((kind) => {
    const worst = warnings
      .filter((w) => w.kind === kind && lightnessWarning(w))
      .sort((a, b) => Math.abs(b.lightnessDelta) - Math.abs(a.lightnessDelta))[0];
    return worst
      ? [
          {
            kind,
            text: `${KIND_WORDS[kind]} 타일이 원본보다 훨씬 ${worst.lightnessDelta > 0 ? '밝게' : '어둡게'}`,
          },
        ]
      : [];
  });
}
/** Faces whose lightness is still off after the correction, one phrase per surface kind. */
function unmatchedLightnessLines(unmatched: FaceChange[]) {
  return (['wall', 'floor'] as const).flatMap((kind) => {
    const worst = unmatched
      .filter((w) => w.kind === kind)
      .sort((a, b) => Math.abs(b.lightnessDelta) - Math.abs(a.lightnessDelta))[0];
    return worst
      ? [
          `${KIND_WORDS[kind]} 타일 밝기는 원본과 달라요(${worst.lightnessDelta > 0 ? '더 밝아요' : '더 어두워요'})`,
        ]
      : [];
  });
}

export type FluxProductLabel = { id: string; label: string; where: string; face?: FluxFace };
export type FluxNoticeInput = {
  /** The placed products in the check's order (the grounding's order). */
  products: readonly FluxProductLabel[];
  check?:
    | { status: 'checking' }
    | { status: 'done'; reading: FluxCheckReading }
    | { status: 'failed'; message: string };
  colors?:
    | {
        status: 'corrected';
        warnings: FaceChange[];
        /** Faces whose lightness the correction could not bring close to the render's (ColorReview.unmatched). */
        unmatched?: FaceChange[];
      }
    | { status: 'reframed' }
    | { status: 'failed' };
  /** Whether the colour-corrected result is on screen (else the model's own colours). */
  corrected: boolean;
  /**
   * How many walls and floors got the design's joints back because the model moved them
   * (joints.ts); absent or 0 when none did. Shown only with the corrected result.
   */
  joints?: number;
  /**
   * How many white ceramics (toilet, washbasin, bathtub) the model drew much darker got their
   * lightness back (fixture-light.ts); absent or 0 when none did. Shown only with the corrected result.
   */
  ceramics?: number;
  /**
   * The ceramics' shading was also narrowed toward the render's (fixture-body.ts, on the model's own
   * fixture outline): `ceramics` then counts the ceramics it changed.
   */
  ceramicShading?: boolean;
  /**
   * What the corrected result changed in the shapes the model drew (fixture-shape.ts): ceramics put back
   * as the design's (`metal`: P1 drawn as metal, and the basins of `reshaped`), thin pieces sticking up
   * out of fixtures taken out (T1). `reshaped` (step 135): of those, the basins put back for their shape
   * (C2, BASIN_RESHAPE) or because the cut-out added nothing (F9, EMPTY_CUT_BASIN); they are not called
   * metal.
   */
  shapes?: { metal: number; trimmed: number; reshaped?: number };
  /** Tile-layout answers are shown only when they proved reliable enough. */
  showTiles: boolean;
  /** Walls with a region: another tile there is intended, so a tile-layout answer about them is no warning. */
  regionWalls?: readonly string[];
  /**
   * The outside view's white margin could not be put back: the model reframed the room, so the
   * capture's outline would not fit (what it drew around the room stays).
   */
  backdrop?: 'reframed';
  /**
   * The composite export: our fixtures were put on the model's empty room. "shifted" when the
   * model moved the room's floor line (or reframed), so fixtures standing on it may look afloat.
   */
  composite?: {
    shifted: boolean;
    /**
     * The per-product export: which products the model repainted alone and which stayed the 3D
     * render (with the reason in plain words).
     */
    refine?: { refined: string[]; kept: { label: string; message: string }[] };
  };
};
export type FluxNoticeSection = { key: string; title?: string; lines: string[] };
export type FluxNotices = {
  /** Shown together in one alert box, most important first. */
  warnings: FluxNoticeSection[];
  /** Whether the box asks for a new variation (not for colour alone, which is corrected). */
  suggestRetry: boolean;
  /** Quiet lines under the box. */
  infos: { key: string; text: string }[];
};

export function fluxResultNotices(input: FluxNoticeInput): FluxNotices {
  const warnings: FluxNoticeSection[] = [];
  const infos: FluxNotices['infos'] = [];
  const { check, colors, products, composite } = input;
  let retry = false;
  if (composite?.shifted) {
    warnings.push({ key: 'framing', lines: ['AI가 방 구도를 바꿔 도기가 떠 보일 수 있어요.'] });
    retry = true;
  }
  if (check?.status === 'done') {
    const { reading } = check;
    const productLines = [
      ...reading.moved.flatMap(({ index, to }) => {
        const product = products[index];
        if (!product) return [];
        const from = product.face ? FACE_LABELS[product.face] : product.where;
        return [`${subject(product.label)} ${from}에서 ${toward(FLUX_PLACE_LABELS[to])} 옮겨졌을 수 있어요.`];
      }),
      ...reading.missing.flatMap((index) =>
        products[index]
          ? [
              `${subject(products[index].label)} ${products[index].where}에서 보이지 않거나 다른 물건으로 바뀌었을 수 있어요.`,
            ]
          : [],
      ),
    ];
    if (productLines.length)
      warnings.push({ key: 'products', title: '배치한 제품이 바뀌었을 수 있어요', lines: productLines });
    if (reading.extras.length)
      warnings.push({
        key: 'extras',
        lines: [
          `배치하지 않은 물건이 생겼을 수 있어요: ${reading.extras
            .map((extra) => `${FLUX_EXTRA_LABELS[extra.kind]}(${FLUX_PLACE_LABELS[extra.place]})`)
            .join(', ')}`,
        ],
      });
    const tiles = reading.tiles.filter((face) => !input.regionWalls?.includes(face));
    if (input.showTiles && tiles.length)
      warnings.push({
        key: 'tiles',
        lines: [`${tiles.map((face) => FACE_LABELS[face]).join('·')} 타일 배열이 원본과 달라 보여요.`],
      });
    retry = warnings.length > 0;
    if (composite)
      infos.push({
        key: 'check',
        text: !reading.extrasChecked
          ? 'AI 확인에 추가된 물건 답이 없었어요.'
          : reading.extras.length
            ? 'AI 확인: 빈 방에 물건이 그려졌는지 봤어요.'
            : 'AI 확인: 배치하지 않은 큰 물건이 보이지 않아요.',
      });
    else if (!productLines.length)
      infos.push({
        key: 'check',
        text: `AI 제품 확인: 배치한 제품 ${products.length}개가 모두 보여요.${
          reading.extrasChecked && !reading.extras.length ? ' 배치하지 않은 큰 물건도 보이지 않아요.' : ''
        }`,
      });
  }
  // With joints put back, the faces' texture is the design's and their light the render's: today's
  // method keeps none of the model's light shape (current-refine.ts REFINE_LIGHT_KEEP 0, user's choice
  // B 2026-12-05), the composite a quarter (joints.ts RESTORE_LIGHT_KEEP): only the products stay the model's. With ceramics brightened,
  // their lightness is no longer the model's either (their shape is).
  const productWords = input.ceramics && input.corrected ? '제품 모양·유리' : '제품·유리';
  const tail =
    input.joints && input.corrected
      ? `${productWords}는 AI 결과 그대로예요.`
      : `명암·질감과 ${productWords}는 AI 결과 그대로예요.`;
  if (colors?.status === 'corrected') {
    const shifted = colorChangeLines(colors.warnings),
      lightened = lightnessChangeLines(colors.warnings),
      unmatched = unmatchedLightnessLines(colors.unmatched ?? []);
    if (!input.corrected && colors.warnings.length)
      warnings.push({
        key: 'color',
        lines: [...shifted, ...lightened].map((line) => `${line.text} 바뀌었을 수 있어요.`),
      });
    else {
      // "Matched" only when it is true: a face whose lightness is still far from the render's is said so.
      infos.unshift({
        key: 'color',
        text: !input.corrected
          ? 'AI 원본 색이에요. 벽·바닥 색이 원본과 크게 다르지 않아요.'
          : unmatched.length
            ? `색은 원래 자재 색에 맞췄지만 ${unmatched.join(', ')}. ${tail}`
            : lightened.length
              ? `${[...shifted, ...lightened].map((line) => line.text).join(', ')} 바뀌어 원래 자재 색·밝기 쪽으로 되돌렸어요. ${tail}`
              : shifted.length
                ? `${shifted.map((line) => line.text).join(', ')} 바뀌어 원래 자재 색으로 맞췄어요. ${tail}`
                : `벽·바닥 색을 원래 자재 색에 맞췄어요. ${tail}`,
      });
    }
    // In the composite the products are ours, not the model's (the per-product export: repainted
    // one by one, or the render where that did not hold).
    if (composite && infos[0]?.key === 'color')
      infos[0].text = infos[0].text.replace(
        tail,
        composite.refine
          ? '제품은 따로 다듬은 결과나 3D 렌더를 제자리에 올렸어요.'
          : '제품은 3D 렌더를 제자리에 그대로 올렸어요.',
      );
  } else if (colors?.status === 'reframed')
    infos.unshift({
      key: 'color',
      text:
        'AI가 구도를 바꿔 벽·바닥 색을 원본과 비교하지 못했어요. 자재 색은 원본과 직접 비교해 주세요.' +
        (input.backdrop === 'reframed'
          ? ' 방 둘레 흰 여백도 되돌리지 못했으니, 여백에 생긴 벽·물건은 무시해 주세요.'
          : ''),
    });
  if (input.joints)
    infos.splice(infos[0]?.key === 'color' ? 1 : 0, 0, {
      key: 'joints',
      text: input.corrected
        ? `벽·바닥 ${input.joints}면의 타일 줄눈·무늬를 설계대로 되돌리고, AI가 그린 빛 줄기·그림자는 ${composite ? '옅게 했어요' : '지웠어요'}. 그 면에 AI가 그린 작은 물건은 지워졌을 수 있어요.`
        : `AI 원본이에요. 타일 색·줄눈·무늬는 AI가 그린 그대로라 설계와 다를 수 있어요.`,
    });
  if (input.ceramics && input.corrected) {
    // Right after the colour and joints lines: what else the corrected picture changed.
    let at = 0;
    while (at < infos.length && (infos[at].key === 'color' || infos[at].key === 'joints')) at++;
    infos.splice(at, 0, {
      key: 'ceramics',
      text: input.ceramicShading
        ? `도기(세면대·변기·욕조) ${input.ceramics}개는 AI가 칠한 회색·진한 그늘을 설계 밝기 쪽으로 옅게 했어요.`
        : `AI가 어둡게 그린 도기(세면대·변기·욕조) ${input.ceramics}개는 밝기를 설계 쪽으로 되돌렸어요.`,
    });
  }
  const reshaped = input.shapes?.reshaped ?? 0;
  const metal = Math.max(0, (input.shapes?.metal ?? 0) - reshaped);
  if (input.shapes && input.corrected && (metal || reshaped || input.shapes.trimmed)) {
    let at = 0;
    while (at < infos.length && ['color', 'joints', 'ceramics'].includes(infos[at].key)) at++;
    const parts = [
      metal ? `AI가 금속 물건처럼 그린 도기 ${metal}개는 설계 그림의 도기로 되돌렸어요.` : '',
      reshaped
        ? `AI가 설계와 다른 모양으로 그린 세면대 ${reshaped}개는 설계 그림의 세면대로 되돌렸어요.`
        : '',
      input.shapes.trimmed
        ? `제품 위로 가늘게 솟은 것(AI가 지어낸 수전 등) ${input.shapes.trimmed}개는 지우고 벽으로 되돌렸어요.`
        : '',
    ];
    infos.splice(at, 0, { key: 'shapes', text: parts.filter(Boolean).join(' ') });
  }
  if (check?.status === 'failed')
    infos.push({
      key: 'check',
      text: `${composite ? 'AI 확인을' : 'AI 제품 확인을'} 하지 못했어요. ${check.message}`,
    });
  if (composite?.refine) {
    const { refined, kept } = composite.refine;
    const parts = [
      refined.length
        ? `AI가 제품을 하나씩 따로 다듬어 제자리에 올렸어요: ${refined.join(', ')}.`
        : 'AI가 다듬은 제품이 없어 제품은 모두 3D 렌더 그대로예요.',
      kept.length
        ? `3D 렌더 그대로 둔 제품: ${kept.map(({ label, message }) => `${label}(${message})`).join(', ')}.`
        : '',
    ];
    infos.push({ key: 'refine', text: parts.filter(Boolean).join(' ') });
  }
  return { warnings, suggestRetry: retry, infos };
}
