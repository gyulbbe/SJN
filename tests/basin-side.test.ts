import { describe, expect, it } from 'vitest';
import {
  basinPrompt,
  colourWords,
  PHOTO_SENTENCE,
  SWATCH_SENTENCE,
  materialSentence,
} from './basin-side/methods';
import { BASINS, BLIND, DEV, holdout, isLong, sideViews } from './basin-side/sets';
import { largestOpaqueSquare } from './basin-side/swatch';
import { CLASSES } from './sanitary-guides/classes';
import { promptFor } from './sanitary-guides/prompts';

const cls = (id: string) => CLASSES.find((c) => c.id === id)!;

describe('basin side-photo trial sets', () => {
  it('leaves the long basins out and keeps only the views the app makes', () => {
    expect(BASINS.map((c) => c.id)).not.toContain('B9');
    expect(BASINS.map((c) => c.id)).not.toContain('B10');
    expect(isLong(cls('B6'))).toBe(false);
    for (const p of DEV) expect(sideViews(cls(p.id))).toContain(p.view);
    expect(DEV).toHaveLength(14);
  });

  it('holds the views Cloudflare G2 got wrong on 11-07, and the blind views are dev views', () => {
    const keys = DEV.map((p) => `${p.id}:${p.view}`);
    for (const k of ['B11:right', 'B12:left', 'B17:left', 'B18:left', 'B19:back']) expect(keys).toContain(k);
    for (const p of BLIND) expect(keys).toContain(`${p.id}:${p.view}`);
    expect(BLIND.length * 4).toBeLessThanOrEqual(24);
  });

  it('holds out only another series', () => {
    const places = holdout({
      B17: { other: {} },
      B18: { other: {}, otherNote: '같은 시리즈' },
      B9: { other: {} },
    });
    expect(places).toEqual([{ id: 'B17', view: 'left' }]);
  });
});

describe('basin side-photo trial prompts', () => {
  const b17 = cls('B17');
  const size: [number, number, number] = [560, 370, 460];

  it('keeps the baselines as the sanitary-ware trial sends them', () => {
    expect(basinPrompt(b17, 'left', 'G2', size, 'white')).toBe(promptFor(b17, 'left', 'G2', size));
    expect(basinPrompt(b17, 'left', 'C0G2', size, 'white')).toBe(promptFor(b17, 'left', 'C0G2', size));
  });

  it('N1 says no photo and puts the colour in words', () => {
    const text = basinPrompt(b17, 'left', 'N1', size, 'ivory');
    expect(text).not.toMatch(/Image 1|image 1/);
    expect(text).toContain(materialSentence('ivory'));
    expect(text).toContain('orthographic side elevation');
  });

  it('N2 calls image 0 a photo at the view and keeps the photo for the look', () => {
    const text = basinPrompt(b17, 'left', 'N2', size, 'white');
    expect(text.startsWith('Image 0 is a photo, at the view to make, of a wide wall-hung washbasin')).toBe(
      true,
    );
    expect(text).toContain(PHOTO_SENTENCE);
    expect(text).toContain('Keep image 0 as it is and change only its material, colour and small details');
    expect(text).not.toContain('Turn image 0 into');
  });

  it('N4 sends a surface square, not the photo, and no angle', () => {
    const text = basinPrompt(b17, 'left', 'N4', size, 'white');
    expect(text).toContain(SWATCH_SENTENCE);
    expect(text).not.toContain(PHOTO_SENTENCE);
    expect(text).not.toContain('was taken from');
  });

  it('is only for a basin side or back', () => {
    expect(() => basinPrompt(b17, 'front', 'N1', size, 'white')).toThrow();
    expect(() => basinPrompt(cls('T1'), 'left', 'N1', size, 'white')).toThrow();
  });
});

describe('basin side-photo trial helpers', () => {
  it('names colours', () => {
    expect(colourWords([235, 235, 232])).toBe('white');
    expect(colourWords([30, 30, 32])).toBe('black');
    expect(colourWords([100, 100, 100])).toBe('grey');
    expect(colourWords([238, 228, 205])).toBe('ivory');
    expect(colourWords([40, 60, 150])).toBe('blue');
  });

  it('finds the largest opaque square', () => {
    const w = 10,
      h = 8,
      alpha = new Uint8Array(w * h);
    for (let y = 2; y < 7; y++) for (let x = 3; x < 9; x++) alpha[y * w + x] = 255;
    expect(largestOpaqueSquare(alpha, w, h)).toEqual({ x: 3, y: 2, size: 5 });
  });
});
