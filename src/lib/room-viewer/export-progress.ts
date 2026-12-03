/**
 * The progress shown while a multi-sample export is drawn (the space viewer's and the editor's
 * download). The renderer reports samples done of its sample count, and it revises that count once it
 * has timed the first sample (renderer.ts `export`, `budgetMs`): done / count could then step back
 * (27 % → 17 %, item 16, 2026-12-03). Only the shown percent is kept from going down; the work and its
 * result are the renderer's own.
 */
export type ExportProgress = { done: number; total: number; percent: number };

export function nextExportProgress(
  previous: ExportProgress | null | undefined,
  done: number,
  total: number,
): ExportProgress {
  const share = total > 0 && Number.isFinite(done) ? Math.min(1, Math.max(0, done / total)) : 0;
  // All samples done: 100, whatever was shown before.
  const percent = total > 0 && done >= total ? 100 : Math.max(previous?.percent ?? 0, share * 100);
  return { done, total, percent };
}
