// Step 133: every saved answer tree the refine checks run on (docs/limits-ideas-20261206.md 1절):
// the 13 trees of tests/cutout-haze-2/sets.mjs (87 answers) + basin-photo (16) + charcoal (2) = 105.
import { join } from 'node:path';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { SETS } from '../cutout-haze-2/sets.mjs';

export const TREES = [...SETS.dev, ...SETS.held, ['basin-photo', 'app'], ['charcoal-20261205', 'app']].map(
  ([tree, rev]) => join(ROOT, 'test-results', ...tree.split('/'), rev),
);
