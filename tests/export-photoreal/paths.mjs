// Where the export-photoreal trial reads and writes (docs/export-photoreal-trials-20261104.md). Results
// and downloaded models live in the running checkout's test-results and tmp (git-ignored);
// EXPORT_PHOTOREAL_ROOT overrides it (tests/checkout-root.mjs).
import { join } from 'node:path';
import { toolRoot } from '../checkout-root.mjs';

export const ROOT = toolRoot('EXPORT_PHOTOREAL_ROOT');
/** The earlier runs' data, read only. */
export const INPUTS = join(ROOT, 'test-results');
/** This trial's results. */
export const OUT = join(ROOT, 'test-results', 'export-photoreal');
/** The development scenes and the two held-out ones (read only with --holdout). */
export const SCENES = join(OUT, 'scenes');
export const HOLDOUT = join(OUT, 'holdout');
export const RESULTS = join(OUT, 'results');
export const LEDGER = join(OUT, 'ledger.jsonl');
/**
 * Item 11's own Cloudflare ledger (docs/basin-side-20261204.md, 2026-12-04 "11번만 따로 세기"): no trial
 * total, each instruction's call count is its limit; it shares the day's share with this ledger.
 */
export const BASIN_SIDE_LEDGER = join(INPUTS, 'basin-side-20261204', 'cf-ledger.jsonl');
/** Item 7-a's own ledger (docs/basin-hole-20261205.md): the basin side trial's N1R / N1C1 / N1C2 calls. */
export const BASIN_HOLE_LEDGER = join(INPUTS, 'basin-hole', 'cf-ledger.jsonl');
/** Every ledger of calls on the signed-in account through this caller: the day's share is their sum. */
export const DAY_LEDGERS = [LEDGER, BASIN_SIDE_LEDGER, BASIN_HOLE_LEDGER];
export const MODELS = join(ROOT, 'tmp', 'export-photoreal', 'models');
/** The public catalogue snapshot of 2026-11-02 (catalog-match), read only. */
export const SNAPSHOT = join(INPUTS, 'catalog-match', 'snapshot');
/** The app's cached BiRefNet (tests/export-background-model.mjs). */
export const BACKGROUND_MODEL = join(ROOT, 'tmp', 'background-model');
