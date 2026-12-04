// Where the catalog-match trial reads and writes (docs/catalog-match-trials-20261102.md). Results and
// downloaded models live in the running checkout's test-results and tmp (git-ignored);
// CATALOG_MATCH_ROOT overrides it (tests/checkout-root.mjs).
import { join } from 'node:path';
import { toolRoot } from '../checkout-root.mjs';

export const ROOT = toolRoot('CATALOG_MATCH_ROOT');
/** The earlier runs' data, read only. */
export const INPUTS = join(ROOT, 'test-results');
/** This trial's results. */
export const OUT = join(ROOT, 'test-results', 'catalog-match');
export const MODELS = join(ROOT, 'tmp', 'catalog-match', 'models');
export const SNAPSHOT = join(OUT, 'snapshot');
export const LEDGER = join(OUT, 'ledger.jsonl');

/** The saved 2026-09-16 full run of the fifteen photos (v9). */
export const FIFTEEN_RUN = join(
  INPUTS,
  'reconstruction-fifteen-rebuild/2026-09-16T02-41-56-428Z-cloud-gemma/full15-ui-v9-01/attempts/2026-09-16T06-40-14-972Z-1d92020a',
);
export const FIFTEEN_START = join(INPUTS, 'reconstruction-fifteen-rebuild/20260915-start');
export const CORPUS_INPUTS = join(INPUTS, 'reconstruction-corpus/inputs');
export const CORPUS_RUN = join(INPUTS, 'reconstruction-corpus-final');
