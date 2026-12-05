/**
 * The names of the basin guide shapes (basin-shapes.ts draws them, browser side) and what a material
 * keeps as its basin's shape, without three: the server route, the material schema and the form read
 * these. Item 11 (docs/basin-side-20261204.md), the user's choice of 2026-12-04: the 23 shapes the
 * sanitary-ware trial drew its basin guides with, offered beside the app's four standard forms.
 */
/** The trial's ten basin shapes (2026-11-05 direction-photo methods, "B2"). */
export const TRIAL_SHAPES = [
  'vessel-rect',
  'vessel-soft',
  'counter-shelf-right',
  'counter-shelf-left',
  'column-rect',
  'column-round',
  'stand-bowl',
  'semi-round',
  'semi-taper',
  'cube',
] as const;
/** The sanitary-ware trial's thirteen more (2026-11-07). */
export const CLASS_SHAPES = [
  'vessel-round',
  'vessel-bowl',
  'vessel-oval',
  'wall-towelbar',
  'wall-box-under',
  'counter-deck-right',
  'semi-square',
  'semi-skirt-round',
  'semi-skirt-rect',
  'pedestal-oval',
  'pedestal-rect',
  'undermount',
  'utility-sink',
] as const;
export type TrialShape = (typeof TRIAL_SHAPES)[number];
export type ClassShape = (typeof CLASS_SHAPES)[number];

/** In the order the form lists them: countertop, wall, semi-pedestal, then floor-standing. */
export const BASIN_GUIDE_SHAPES = [
  'vessel-rect',
  'vessel-soft',
  'vessel-round',
  'vessel-bowl',
  'vessel-oval',
  'undermount',
  'wall-towelbar',
  'wall-box-under',
  'counter-deck-right',
  'counter-shelf-right',
  'counter-shelf-left',
  'utility-sink',
  'semi-round',
  'semi-square',
  'semi-taper',
  'cube',
  'semi-skirt-round',
  'semi-skirt-rect',
  'pedestal-oval',
  'pedestal-rect',
  'column-rect',
  'column-round',
  'stand-bowl',
] as const satisfies readonly (TrialShape | ClassShape)[];
export type BasinGuideShape = (typeof BASIN_GUIDE_SHAPES)[number];
export const isBasinGuideShape = (value: unknown): value is BasinGuideShape =>
  (BASIN_GUIDE_SHAPES as readonly unknown[]).includes(value);

/** The form's words for each shape (the trial's class names, tests/sanitary-guides/classes.ts). */
export const BASIN_GUIDE_SHAPE_LABELS: Record<BasinGuideShape, string> = {
  'vessel-rect': '탑볼 · 사각',
  'vessel-soft': '탑볼 · 둥근 사각',
  'vessel-round': '탑볼 · 원형(원통)',
  'vessel-bowl': '탑볼 · 그릇형',
  'vessel-oval': '탑볼 · 타원·자유형',
  undermount: '언더볼(상판 아래)',
  'wall-towelbar': '벽걸이 · 사각 + 수건걸이',
  'wall-box-under': '벽걸이 · 아래 수납칸',
  'counter-deck-right': '벽걸이 · 상판 일체형(선반 없음)',
  'counter-shelf-right': '벽걸이 · 선반형(선반 오른쪽)',
  'counter-shelf-left': '벽걸이 · 선반형(선반 왼쪽)',
  'utility-sink': '벽걸이 · 수채',
  'semi-round': '반다리 · 원형',
  'semi-square': '반다리 · 사각',
  'semi-taper': '반다리 · 사다리꼴',
  cube: '반다리 · 큐브',
  'semi-skirt-round': '반다리 · 넓은 대야 + 둥근 다리',
  'semi-skirt-rect': '반다리 · 넓은 대야 + 사각 다리',
  'pedestal-oval': '긴다리 · 둥근 대야',
  'pedestal-rect': '긴다리 · 사각 대야',
  'column-rect': '기둥형 · 사각',
  'column-round': '기둥형 · 원형',
  'stand-bowl': '스탠드 + 탑볼',
};

/**
 * The app's standard form closest to each shape (the trial's C0, tests/sanitary-guides/prompts.ts
 * APP_FORM): what the request names until the N1 request is connected (the next step). The soft vessel
 * is a rectangular one (its trial class B2, 탑볼 둥근 사각).
 */
export const BASIN_GUIDE_SHAPE_FORM: Record<BasinGuideShape, BasinStandardForm> = {
  'vessel-rect': 'wall-rectangular',
  'vessel-soft': 'wall-rectangular',
  'vessel-round': 'wall-round',
  'vessel-bowl': 'wall-round',
  'vessel-oval': 'wall-round',
  undermount: 'wall-round',
  'wall-towelbar': 'wall-rectangular',
  'wall-box-under': 'wall-rectangular',
  'counter-deck-right': 'wall-rectangular',
  'counter-shelf-right': 'wall-rectangular',
  'counter-shelf-left': 'wall-rectangular',
  'utility-sink': 'wall-rectangular',
  'semi-round': 'wall-round',
  'semi-square': 'wall-rectangular',
  'semi-taper': 'wall-rectangular',
  cube: 'wall-rectangular',
  'semi-skirt-round': 'wall-round',
  'semi-skirt-rect': 'wall-rectangular',
  'pedestal-oval': 'pedestal-round',
  'pedestal-rect': 'pedestal-rectangular',
  'column-rect': 'pedestal-rectangular',
  'column-round': 'pedestal-round',
  'stand-bowl': 'pedestal-round',
};

/**
 * A basin's shape as the material keeps it (MaterialVersion.basinShape): one of the app's four
 * standard forms (what the form offered before 2026-12-04, never stored then) or one of the guide
 * shapes. A material without one draws the default for its installation, as before.
 */
export const BASIN_STANDARD_FORMS = [
  'wall-round',
  'wall-rectangular',
  'pedestal-round',
  'pedestal-rectangular',
] as const;
export type BasinStandardForm = (typeof BASIN_STANDARD_FORMS)[number];
export const BASIN_SHAPE_CHOICES = [...BASIN_STANDARD_FORMS, ...BASIN_GUIDE_SHAPES] as const;
export type BasinShapeChoice = (typeof BASIN_SHAPE_CHOICES)[number];
export const isBasinShapeChoice = (value: unknown): value is BasinShapeChoice =>
  (BASIN_SHAPE_CHOICES as readonly unknown[]).includes(value);
/** The standard form a basin starts with: as installed (the form's default before 2026-12-04). */
export const defaultBasinShape = (
  installation: 'floor' | 'wall' | 'embedded' | 'suspended',
): BasinStandardForm =>
  installation === 'wall' || installation === 'suspended' ? 'wall-round' : 'pedestal-round';
/**
 * Item 11-2 A (the user's decision, 2026-12-05, docs/basin-default-shapes-20261205.md 9절): a basin
 * drawn on a standard form (no shape kept, or one of the four) whose run makes a side or back photo
 * is told that picking one of the guide shapes makes those photos closer. The standard form it uses
 * now, or undefined when nothing is said (another product, a guide shape picked, only a front made).
 * Nothing it sends changes: the hint only shows.
 */
export const basinShapeHint = (input: {
  category?: string;
  choice?: BasinShapeChoice;
  made: readonly string[];
}): BasinStandardForm | undefined =>
  input.category === 'basin' &&
  input.choice &&
  !isBasinGuideShape(input.choice) &&
  input.made.some((direction) => direction !== '정면')
    ? input.choice
    : undefined;
/** The standard form a basin's request names: its own, or the one closest to its guide shape. */
export const basinRequestForm = (choice: BasinShapeChoice): BasinStandardForm =>
  isBasinGuideShape(choice) ? BASIN_GUIDE_SHAPE_FORM[choice] : choice;
