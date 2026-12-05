import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { DAILY, NEURON_CORRECTION } from './export-photoreal/budget';
import {
  allCloudflareRows,
  isCloudflareRow,
  itemCheck,
  itemLedger,
  KST_DAY_CALLS,
  kstDay,
  ledgerFiles,
  type AnyRow,
} from './export-photoreal/item-ledger';

/**
 * Item ledgers (2026-12-05, "AI 시험은 항목마다 따로"): a call is refused by the item's cap, by the UTC
 * day's corrected share over every ledger, or by the Korean day's call count over every ledger; no call
 * is made here.
 */
const FLUX = '@cf/black-forest-labs/flux-2-klein-4b';
const row = (at: string, neurons = 109.57, extra: Partial<AnyRow> = {}): AnyRow => ({
  at,
  model: FLUX,
  status: 200,
  neurons,
  ...extra,
});
const AT = '2026-12-05T03:00:00.000Z'; // 12:00 KST, 12-05 both ways
const COST = 109.57;

describe('item ledger', () => {
  it('passes a call under every limit', () => {
    expect(itemCheck([row(AT)], [row(AT)], { at: AT, cost: COST }, { cap: 1000 })).toEqual({ ok: true });
  });

  it('refuses by the item cap (corrected)', () => {
    const own = [row(AT), row(AT)]; // 2 × 109.57 × 1.7 = 372.5
    const cap = 2 * COST * NEURON_CORRECTION + COST * NEURON_CORRECTION - 1;
    const check = itemCheck(own, own, { at: AT, cost: COST }, { cap });
    expect(check.ok).toBe(false);
    expect(!check.ok && check.reason).toMatch(/^item .* > cap/);
    expect(itemCheck(own, own, { at: AT, cost: COST }, { cap: cap + 2 }).ok).toBe(true);
  });

  it("refuses by the UTC day's 9,000 over every ledger", () => {
    // Other ledgers: 9,000 corrected less a little than one more call, on this UTC day.
    const others = [row(AT, (DAILY - COST * NEURON_CORRECTION + 1) / NEURON_CORRECTION)];
    const check = itemCheck([], others, { at: AT, cost: COST }, { cap: 1e9 });
    expect(check.ok).toBe(false);
    expect(!check.ok && check.reason).toMatch(/^2026-12-05 UTC .* > 9000/);
    // The day before (UTC) does not count.
    expect(
      itemCheck([], [row('2026-12-04T23:00:00.000Z', 6000)], { at: AT, cost: COST }, { cap: 1e9 }).ok,
    ).toBe(true);
  });

  it("refuses the Korean day's 151st call over every ledger", () => {
    const many = Array.from({ length: KST_DAY_CALLS }, () => row(AT, 1));
    const check = itemCheck([], many, { at: AT, cost: 1 }, { cap: 1e9 });
    expect(check.ok).toBe(false);
    expect(!check.ok && check.reason).toBe('2026-12-05 KST 151 calls > 150');
    expect(itemCheck([], many.slice(1), { at: AT, cost: 1 }, { cap: 1e9 }).ok).toBe(true);
    // 23:30 UTC on 12-04 is 08:30 KST on 12-05: the same Korean day, another UTC day.
    expect(kstDay('2026-12-04T23:30:00.000Z')).toBe('2026-12-05');
    const lateUtc = Array.from({ length: KST_DAY_CALLS }, () => row('2026-12-04T23:30:00.000Z', 1));
    expect(itemCheck([], lateUtc, { at: AT, cost: 1 }, { cap: 1e9 }).ok).toBe(false);
    // 15:00 UTC on 12-05 is 12-06 KST: a new Korean day.
    expect(itemCheck([], many, { at: '2026-12-05T15:00:00.000Z', cost: 1 }, { cap: 1e9 }).ok).toBe(true);
  });

  it('counts neither refused, moved nor local rows', () => {
    const rows = [
      row(AT, 5000, { status: 'refused' }),
      row(AT, 5000, { movedTo: 'basin-side-20261204' }),
      row(AT, 5000, { engine: 'local', model: 'local-klein-4b' }),
    ];
    expect(rows.filter(isCloudflareRow)).toHaveLength(2);
    expect(itemCheck(rows, rows, { at: AT, cost: COST }, { cap: 200 }).ok).toBe(true);
  });

  it('a row with corrected neurons counts those', () => {
    const own = [row(AT, 100, { neuronsCorrected: 900 })];
    expect(itemCheck(own, own, { at: AT, cost: 1 }, { cap: 900 }).ok).toBe(false);
  });
});

describe('item ledger files', () => {
  const root = mkdtempSync(join(tmpdir(), 'item-ledger-'));
  afterAll(() => rmSync(root, { recursive: true, force: true }));
  it('reads every ledger three folders deep, Cloudflare rows only', () => {
    const write = (file: string, rows: AnyRow[]) => {
      mkdirSync(join(file, '..'), { recursive: true });
      writeFileSync(file, rows.map((r) => JSON.stringify(r)).join('\n') + '\n');
    };
    write(join(root, 'export-photoreal', 'ledger.jsonl'), [row(AT)]);
    write(itemLedger(root, 'olive-spot'), [row(AT), row(AT)]);
    write(join(root, 'a', 'local', 'ledger.jsonl'), [
      row(AT, 1, { engine: 'local', model: 'local-klein-4b' }),
    ]);
    write(join(root, 'a', 'b', 'c', 'd', 'ledger.jsonl'), [row(AT)]); // four deep: not read
    writeFileSync(join(root, 'notes.jsonl'), JSON.stringify(row(AT)) + '\n');
    expect(ledgerFiles(root).map((f) => f.slice(root.length + 1).replaceAll('\\', '/'))).toEqual([
      'a/local/ledger.jsonl',
      'export-photoreal/ledger.jsonl',
      'olive-spot/cf-ledger.jsonl',
    ]);
    expect(allCloudflareRows(root)).toHaveLength(3);
    expect(() => itemLedger(root, '../x')).toThrow();
  });
});
