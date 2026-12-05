/**
 * Item ledgers (the user's decision, 2026-12-05 08:50: "AI 시험은 항목마다 따로 센다"). Each open item
 * that calls Cloudflare writes its own ledger, `test-results/<item>/cf-ledger.jsonl`, with its own cap
 * (corrected neurons, budget.ts NEURON_CORRECTION). The export-photoreal ledger (10,000) is left as it
 * is. Before a call goes out three limits are checked, and any one refuses it:
 *
 * - the item's cap: its counted rows plus this call;
 * - the UTC day's share (DAILY, 9,000 corrected) over every Cloudflare ledger under test-results;
 * - the Korean day's call count (150) over the same ledgers.
 *
 * "Every ledger" is every `*ledger*.jsonl` under test-results (three folders deep), Cloudflare rows only
 * (a `@cf/` model, not the local engine); a row sent elsewhere (`movedTo`) or refused before sending
 * does not count (budget.ts counted). Pure apart from the two readers at the end.
 */
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import {
  correctedNeurons,
  counted,
  DAILY,
  NEURON_CORRECTION,
  rowNeurons,
  utcDay,
  type LedgerRow,
} from './budget';

/** Calls on one Korean date (KST, UTC+9), every ledger together. */
export const KST_DAY_CALLS = 150;
/** The Korean date (UTC+9) of an ISO time. */
export const kstDay = (iso: string) => new Date(Date.parse(iso) + 9 * 3600_000).toISOString().slice(0, 10);

export type AnyRow = LedgerRow & { engine?: string; [key: string]: unknown };
/** A row of a call to Cloudflare (local FLUX and other local rows are not). */
export const isCloudflareRow = (row: AnyRow) =>
  row.engine !== 'local' && typeof row.model === 'string' && row.model.startsWith('@cf/');

export type ItemLimits = { cap: number; daily?: number; kstCalls?: number };
/**
 * Whether one call estimated at `cost` (price list) may go out for an item. `itemRows` are the item's
 * own ledger; `allRows` every Cloudflare row of every ledger, the item's included (allCloudflareRows).
 */
export function itemCheck(
  itemRows: readonly AnyRow[],
  allRows: readonly AnyRow[],
  call: { at: string; cost: number },
  limits: ItemLimits,
): { ok: true } | { ok: false; reason: string } {
  const cost = correctedNeurons(call.cost);
  const own = itemRows
    .filter((row) => isCloudflareRow(row) && counted(row))
    .reduce((sum, row) => sum + rowNeurons(row), 0);
  if (own + cost > limits.cap)
    return {
      ok: false,
      reason: `item ${Math.round(own + cost)} (corrected ×${NEURON_CORRECTION}) > cap ${limits.cap}`,
    };
  const sent = allRows.filter((row) => isCloudflareRow(row) && counted(row));
  const daily = limits.daily ?? DAILY;
  const today = sent
    .filter((row) => utcDay(row.at) === utcDay(call.at))
    .reduce((sum, row) => sum + rowNeurons(row), 0);
  if (today + cost > daily)
    return {
      ok: false,
      reason: `${utcDay(call.at)} UTC ${Math.round(today + cost)} (corrected ×${NEURON_CORRECTION}) > ${daily}`,
    };
  const calls = limits.kstCalls ?? KST_DAY_CALLS;
  const kst = sent.filter((row) => kstDay(row.at) === kstDay(call.at)).length;
  if (kst + 1 > calls) return { ok: false, reason: `${kstDay(call.at)} KST ${kst + 1} calls > ${calls}` };
  return { ok: true };
}

/** An item's own ledger. */
export const itemLedger = (testResults: string, item: string) => {
  if (!/^[\w.-]+$/.test(item)) throw new Error(`item name ${item}: letters, digits, . _ - only`);
  return join(testResults, item, 'cf-ledger.jsonl');
};

export function readRows(file: string): AnyRow[] {
  if (!existsSync(file)) return [];
  return readFileSync(file, 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((line) => JSON.parse(line) as AnyRow);
}
/** Every ledger file under test-results, three folders deep. */
export function ledgerFiles(testResults: string, depth = 3): string[] {
  if (!existsSync(testResults)) return [];
  const found: string[] = [];
  const walk = (dir: string, left: number) => {
    for (const name of readdirSync(dir)) {
      const file = join(dir, name);
      let stat;
      try {
        stat = statSync(file);
      } catch {
        continue;
      }
      if (stat.isDirectory()) {
        if (left > 0) walk(file, left - 1);
      } else if (/ledger.*\.jsonl$/.test(name)) found.push(file);
    }
  };
  walk(testResults, depth);
  return found.sort();
}
/** Every Cloudflare row of every ledger under test-results. */
export const allCloudflareRows = (testResults: string) =>
  ledgerFiles(testResults).flatMap(readRows).filter(isCloudflareRow);
