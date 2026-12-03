import { describe, expect, it } from 'vitest';
import { nextExportProgress, type ExportProgress } from '../src/lib/room-viewer/export-progress';

/**
 * The shown progress of a multi-sample export (item 16, 2026-12-03): the renderer revises its sample
 * count after timing the first sample, so done / count can step back (27 % → 17 %, e2e room-viewer
 * :867). The shown percent never goes down, and it is 100 when every sample is done.
 */
const run = (reports: [number, number][]) => {
  const shown: ExportProgress[] = [];
  let previous: ExportProgress | null = null;
  for (const [done, total] of reports) shown.push((previous = nextExportProgress(previous, done, total)));
  return shown;
};

describe('the shown progress of an export', () => {
  it('follows done / total while the count stays', () => {
    expect(
      run([
        [0, 4],
        [1, 4],
        [2, 4],
        [4, 4],
      ]).map((p) => p.percent),
    ).toEqual([0, 25, 50, 100]);
  });

  it('does not step back when the count grows (the first guess was too small)', () => {
    // Tiles of sample 0 move it on a guessed count of 6, then the count becomes 32.
    const shown = run([
      [0, 6],
      [0.5, 6],
      [1, 32],
      [2, 32],
      [6, 32],
      [32, 32],
    ]).map((p) => p.percent);
    for (let i = 1; i < shown.length; i++) expect(shown[i]).toBeGreaterThanOrEqual(shown[i - 1]);
    expect(shown[1]).toBeCloseTo((0.5 / 6) * 100, 6);
    expect(shown.at(-1)).toBe(100);
  });

  it('does not step back when the count shrinks, and still ends at 100', () => {
    const shown = run([
      [0, 32],
      [2, 32],
      [1, 6],
      [3, 6],
      [6, 6],
    ]).map((p) => p.percent);
    for (let i = 1; i < shown.length; i++) expect(shown[i]).toBeGreaterThanOrEqual(shown[i - 1]);
    expect(shown.at(-1)).toBe(100);
  });

  it('keeps the counts it was given (the "n/m장" text) and stays within 0–100', () => {
    const p = nextExportProgress({ done: 5, total: 6, percent: 90 }, 3, 32);
    expect(p).toMatchObject({ done: 3, total: 32, percent: 90 });
    expect(nextExportProgress(null, 7, 6).percent).toBe(100);
    expect(nextExportProgress(null, 0, 0).percent).toBe(0);
    expect(nextExportProgress(null, Number.NaN, 4).percent).toBe(0);
  });
});
