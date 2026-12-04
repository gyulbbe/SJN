// Where the ledge AI trial (docs/ledge-ai-trials-20261111.md) reads and writes: the running checkout's
// test-results (git-ignored), so results outlive a worktree. The catalogue snapshot is read only.
import { join } from 'node:path';
import { ROOT, SNAPSHOT } from '../export-photoreal/paths.mjs';

export { ROOT, SNAPSHOT };
export const OUT = join(ROOT, 'test-results', 'ledge-ai-20261111');
/** The development scenes and the two held-out ones (opened only with --holdout). */
export const SCENES = join(OUT, 'scenes');
export const HOLDOUT = join(OUT, 'holdout');
export const RESULTS = join(OUT, 'results');
export const REVIEW = join(OUT, 'review');
export const LEDGER = join(OUT, 'ledger.jsonl');
/** REST access of the user's extra Cloudflare accounts (git-ignored KEY=value files, never printed). */
export const ACCOUNT_FILES = {
  second: join(ROOT, '.env.cf-second'),
  third: join(ROOT, '.env.cf-third'),
};
