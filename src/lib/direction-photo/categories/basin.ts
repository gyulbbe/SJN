import type { BasinGuideShape } from '../basin-shape-names';

/**
 * A basin's side and back from a guide shape (item 11, N1; docs/basin-side-20261204.md 6절): the
 * guide alone goes to the model, no photo of the product, and the product's colour is said in words.
 * On held-out products N1 got 16 of 21 views right against 7 for the guide with the photo (G2): with
 * a photo the model turned the product to the photo's angle. The colour comes from the registered
 * photo's cut-out in the page (its opaque pixels' median, `medianOpaqueColour`), sent as one of
 * `BASIN_COLOURS`; the server writes the sentence. Pure: no I/O.
 */

const HUES = ['red', 'orange-brown', 'beige', 'green', 'teal', 'blue', 'purple', 'pink'] as const;
/** Every name `colourWords` gives. */
export const BASIN_COLOURS = [
  'white',
  'light grey',
  'grey',
  'black',
  'ivory',
  ...HUES,
  ...HUES.map((hue) => `light ${hue}` as const),
  ...HUES.map((hue) => `dark ${hue}` as const),
] as const;
export type BasinColour = (typeof BASIN_COLOURS)[number];

type Rgb = readonly [number, number, number];
/**
 * A colour as words, from the product's median sRGB (0–255): neutral by lightness, else a hue name.
 * Light warm near-neutrals are "ivory" (the site's beige basins). The trial's (tests/basin-side).
 */
export function colourWords([r, g, b]: Rgb): BasinColour {
  const max = Math.max(r, g, b),
    min = Math.min(r, g, b);
  const light = (max + min) / 2 / 255,
    chroma = (max - min) / 255;
  if (chroma < 0.06)
    return light >= 0.7 ? 'white' : light >= 0.5 ? 'light grey' : light >= 0.25 ? 'grey' : 'black';
  const d = max - min;
  const sector = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const hue = sector * 60;
  if (light >= 0.7 && chroma < 0.16 && hue < 70) return 'ivory';
  const name =
    hue < 15 || hue >= 345
      ? 'red'
      : hue < 45
        ? 'orange-brown'
        : hue < 70
          ? 'beige'
          : hue < 160
            ? 'green'
            : hue < 200
              ? 'teal'
              : hue < 260
                ? 'blue'
                : hue < 300
                  ? 'purple'
                  : 'pink';
  return `${light >= 0.65 ? 'light ' : light < 0.35 ? 'dark ' : ''}${name}` as BasinColour;
}

/**
 * The median sRGB of a cut-out's opaque pixels (alpha ≥ 250), RGBA bytes: the product's colour. None
 * when no pixel is opaque.
 */
export function medianOpaqueColour(rgba: ArrayLike<number>): [number, number, number] | undefined {
  const channels: number[][] = [[], [], []];
  for (let i = 0; i + 3 < rgba.length; i += 4)
    if (rgba[i + 3] >= 250) for (let c = 0; c < 3; c++) channels[c].push(rgba[i + c]);
  if (!channels[0].length) return undefined;
  return channels.map((v) => v.sort((a, b) => a - b)[v.length >> 1]) as [number, number, number];
}

const KOREAN_COLOUR: Record<string, string> = {
  white: '흰색',
  'light grey': '밝은 회색',
  grey: '회색',
  black: '검정',
  ivory: '아이보리',
  red: '빨강',
  'orange-brown': '주황·갈색',
  beige: '베이지',
  green: '초록',
  teal: '청록',
  blue: '파랑',
  purple: '보라',
  pink: '분홍',
};
/** The colour as the form shows it. */
export const BASIN_COLOUR_LABEL = (colour: BasinColour) => {
  const [, tone, name] = colour.match(/^(light |dark )?(.+)$/)!;
  return `${tone === 'light ' && name !== 'grey' ? '밝은 ' : tone === 'dark ' ? '어두운 ' : ''}${KOREAN_COLOUR[tone === 'light ' && name === 'grey' ? colour : name]}`;
};

/** N1's sentence: what the photo would have given, in words. */
export const basinMaterialSentence = (colour: BasinColour) =>
  `The washbasin is glazed ${colour} ceramic with a smooth glossy finish, like a new sanitary-ware product.`;

/**
 * Each guide shape as image 0 shows it, as the trial said it (an article, no left or right): the
 * methods trial's ten (tests/direction-photo-methods/methods.ts B2_NOUNS) and the sanitary-ware
 * trial's thirteen (tests/sanitary-guides/prompts.ts NOUNS).
 */
export const BASIN_SHAPE_NOUNS: Record<BasinGuideShape, string> = {
  'vessel-rect': 'a rectangular vessel washbasin with straight walls that sits on a counter',
  'vessel-soft': 'a vessel washbasin with softly rounded corners and thin walls that sits on a counter',
  'vessel-round': 'a round vessel washbasin with straight cylindrical walls that sits on a counter',
  'vessel-bowl': 'a round bowl-shaped vessel washbasin that sits on a counter',
  'vessel-oval': 'an oval vessel washbasin with gently curved sides that sits on a counter',
  undermount: 'an undermount washbasin bowl with a flat flange round its rim, made to sit under a counter',
  'wall-towelbar':
    'a rectangular wall-hung washbasin with a towel rail round its front and sides below the bowl',
  'wall-box-under': 'a rectangular wall-hung washbasin over an open box of the same width',
  'counter-deck-right':
    'a wide wall-hung countertop washbasin: one thick slab with its bowl sunk into one part and a flat deck beside it',
  'counter-shelf-right': 'a long rectangular wall-hung washbasin with an open shelf box at one end',
  'counter-shelf-left': 'a long rectangular wall-hung washbasin with an open shelf box at one end',
  'utility-sink': 'a deep wall-hung utility sink with a high splashback at its back',
  'semi-round': 'a wall-hung washbasin whose rounded front continues down into a half pedestal',
  'semi-square':
    'a wall-hung washbasin whose square body continues down into a half pedestal, a little narrower at its foot',
  'semi-taper': 'a wall-hung washbasin whose body slopes back to the wall below its bowl',
  cube: 'a wall-hung cube-shaped washbasin',
  'semi-skirt-round': 'a wide wall-hung washbasin with a rounded front over a narrower rounded half pedestal',
  'semi-skirt-rect': 'a wide rectangular wall-hung washbasin over a narrower square half pedestal',
  'pedestal-oval': 'a washbasin with a rounded bowl on a full pedestal that stands on the floor',
  'pedestal-rect': 'a washbasin with a rectangular bowl on a full pedestal that stands on the floor',
  'column-rect': 'a freestanding rectangular column washbasin, one solid block from the floor to its bowl',
  'column-round':
    'a freestanding cylindrical column washbasin, one solid cylinder from the floor to its bowl',
  'stand-bowl': 'a round vessel bowl on a freestanding L-shaped stand',
};
