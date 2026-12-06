// Step 133 (docs/limits-ideas-20261206.md 4-a), no AI call here: two more olive-wall sentences that are
// neither "olive" nor "dark olive" (both dropped on Cloudflare, docs/olive-name-20261125.md), on the same
// app inputs as olive-alt-20261125 (the step-29 Cloudflare inputs), for LOCAL FLUX only:
//   g1  "grey-green (#6a6b51)" + keep hue/saturation  (another low-chroma hue name)
//   g2  "(#6a6b51)" alone, no colour name + keep hue/saturation (path A: drop the name, keep the code)
// `cur` (today's sentence) answers are copied from olive-alt-20261125/cur (same input, prompt and seed).
//   node tests/limits-ideas/olive-prep.mjs
// Output: test-results/limits-ideas/olive/<rev>/scenes/<scene>/ (+ cur/raw copied)
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { SENTENCES } from '../olive-name/prepare.mjs';
import { CF_OUT } from '../olive-name/reuse.mjs';
import { ALT_OUT, ALT_SCENES } from '../olive-name/alt.mjs';

const OUT = join(ROOT, 'test-results', 'limits-ideas', 'olive');
const OLIVE = '#6a6b51';
const KEEP = 'Keep this exact colour as it appears in image 0; do not change its hue or saturation.';
export const VARIANTS = {
  g1: [`grey-green (${OLIVE}) semi-gloss tiles`, KEEP],
  g2: [`(${OLIVE}) semi-gloss tiles`, KEEP],
};
for (const scene of ALT_SCENES) {
  const from = join(CF_OUT, 'n2', 'scenes', scene);
  const prompt = readFileSync(join(from, 'prompt.txt'), 'utf8');
  const [w, k] = SENTENCES.n2;
  const at = prompt.indexOf(w),
    kAt = prompt.indexOf(k, at);
  if (at < 0 || kAt < 0) throw new Error(`${scene}: sentence not found`);
  for (const [rev, [words, keep]] of Object.entries(VARIANTS)) {
    const to = join(OUT, rev, 'scenes', scene);
    mkdirSync(to, { recursive: true });
    cpSync(from, to, { recursive: true });
    writeFileSync(
      join(to, 'prompt.txt'),
      prompt.slice(0, at) + words + prompt.slice(at + w.length, kAt) + keep + prompt.slice(kAt + k.length),
    );
  }
  const cur = join(OUT, 'cur', 'scenes', scene);
  if (!existsSync(cur)) cpSync(join(ALT_OUT, 'cur', 'scenes', scene), cur, { recursive: true });
}
cpSync(join(ALT_OUT, 'cur', 'raw'), join(OUT, 'cur', 'raw'), { recursive: true });
console.log('prepared g1, g2 (+cur copied) for', ALT_SCENES.join(', '));
