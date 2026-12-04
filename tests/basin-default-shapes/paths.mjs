// Where item 11-2's trial (docs/basin-default-shapes-20261205.md) writes: the running checkout's
// test-results (git-ignored; DIRECTION_METHODS_ROOT overrides it). It reads the 11번 trial's prep.
import { join } from 'node:path';
import { INPUTS } from '../direction-photo-methods/paths.mjs';

export const OUT = join(INPUTS, 'basin-default-shapes-20261205');
export const PREP_OUT = join(OUT, 'prep');
export const RUNS = join(OUT, 'runs');
export const LEDGER = join(OUT, 'ledger.jsonl');
/** Step 97's cut-outs of every basin product's first photo (cutouts.ts). */
export const CUTOUTS = join(OUT, 'cutouts');
