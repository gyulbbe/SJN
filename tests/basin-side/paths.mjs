// Where the basin side-photo trial (docs/basin-side-20261204.md) writes: the checkout's test-results
// (git-ignored; DIRECTION_METHODS_ROOT=C:/dev/SJN-dev for this worktree). It reads the sanitary-ware
// trial's prep (tests/sanitary-guides/paths.mjs PREP), drawn again on 2026-12-04.
import { join } from 'node:path';
import { INPUTS } from '../direction-photo-methods/paths.mjs';

export const OUT = join(INPUTS, 'basin-side-20261204');
export const RUNS = join(OUT, 'runs');
export const LEDGER = join(OUT, 'ledger.jsonl');
