/**
 * Step 122 (docs/recheck-20261205.md), no AI call: does today's app send the saved scenes the same text?
 * For every saved scene folder with grounding.json and prompt.txt under the trees named on the command
 * line, buildFluxPrompt(scene) is compared with the prompt.txt the answer was made from.
 *
 *   npx tsx tests/recheck/prompts.ts <tree>/<rev> …   (paths under test-results)
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildFluxPrompt } from '../../src/lib/ai-export/prompt';
import type { FluxScene } from '../../src/lib/ai-export/scene-contract';

let same = 0;
const differ: string[] = [];
for (const tree of process.argv.slice(2)) {
  const scenes = join('test-results', tree, 'scenes');
  for (const name of readdirSync(scenes)) {
    const dir = join(scenes, name);
    if (!existsSync(join(dir, 'prompt.txt')) || !existsSync(join(dir, 'grounding.json'))) continue;
    const { scene } = JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')) as { scene: FluxScene };
    const saved = readFileSync(join(dir, 'prompt.txt'), 'utf8').replace(/\r\n/g, '\n').trim();
    if (buildFluxPrompt(scene).trim() === saved) same++;
    else differ.push(`${tree}/${name}`);
  }
}
console.log(JSON.stringify({ same, total: same + differ.length, differ }, null, 1));
