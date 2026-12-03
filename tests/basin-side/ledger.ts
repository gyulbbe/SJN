/**
 * Item 11's own Cloudflare ledger (docs/basin-side-20261204.md 6절, 2026-12-04 "11번만 따로 세기"):
 * the calls step 84 made through the export-photoreal ledger are copied to item 11's ledger
 * (export-photoreal paths.mjs BASIN_SIDE_LEDGER) and their original rows are kept, marked `movedTo`, so
 * they count once: in item 11's ledger, for the day's share too (budget.ts counted).
 */
import type { LedgerRow } from '../export-photoreal/budget';

export const MOVED_TO = 'basin-side-20261204';

/**
 * Marks the sent rows of `round` that are not yet marked and returns them for the other ledger; the
 * refused ones stay as they are (they never counted). Running it again moves nothing.
 */
export function moveRound<R extends LedgerRow & { round?: string }>(
  rows: readonly R[],
  round: string,
): { kept: R[]; moved: R[] } {
  const moved: R[] = [];
  const kept = rows.map((row) => {
    if (row.round !== round || row.status === 'refused' || row.movedTo) return row;
    moved.push({ ...row, movedFrom: 'export-photoreal' });
    return { ...row, movedTo: MOVED_TO };
  });
  return { kept, moved };
}
