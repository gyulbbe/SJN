/**
 * Item 4-b step 105, the Cloudflare check of the user's choice B (today's method keeps none of the
 * model's light shape, current-refine.ts REFINE_LIGHT_KEEP): six scenes not sent before, drawn by
 * today's app (tests/side-tile-ai/capture.ts --rev app, SIDE_TILE_OUT=test-results/olive-spot/s105),
 * one answer each at seed 777001 through the app's model. Billed calls go through
 * tests/export-photoreal/ai.ts on the item's own ledger (test-results/olive-spot/cf-ledger.jsonl, cap
 * 1,300 corrected): before each call it checks the item cap, the UTC day's 9,000 and the Korean day's
 * 150 over every ledger; a refusal, a 429 or a daily limit stops the run and nothing is retried. An
 * answer already in the tree is not asked again. refine.ts --rev app then finishes each answer twice
 * (B by default, L0 with --tuning '{"lightKeep":0.25}').
 *
 * Usage (EXPORT_PHOTOREAL_ROOT must be this checkout; the Worker on 9199):
 *   EXPORT_PHOTOREAL_ROOT=C:/dev/SJN-dev EXPORT_PHOTOREAL_AI_URL=http://127.0.0.1:9199 \
 *   node tests/run-browser-test.mjs tests/olive-spot/cloud-105.ts [--max 6] [--dry]
 * Output: test-results/olive-spot/s105/app/raw/<scene>-777001.{png,json}
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { FLUX_MODEL } from '../../src/lib/ai-export/contract';
import { fluxCall, StopRun } from '../export-photoreal/ai';
import { fluxNeurons, formatNeurons } from '../export-photoreal/budget';
import { ROOT } from '../side-tile-ai/paths.mjs';

const maxAt = process.argv.indexOf('--max');
const max = maxAt > 0 ? Number(process.argv[maxAt + 1]) : 6;
const dry = process.argv.includes('--dry');
const here = (p: string) => resolve(p).toLowerCase().replace(/\\/g, '/');
if (!process.env.EXPORT_PHOTOREAL_ROOT || here(process.env.EXPORT_PHOTOREAL_ROOT) !== here(ROOT as string))
  throw new Error('EXPORT_PHOTOREAL_ROOT must be this checkout (the ledger must not go elsewhere)');

const ITEM = { name: 'olive-spot', cap: 1300 };
const TREE = join(ROOT as string, 'test-results', 'olive-spot', 's105', 'app');
const SEED = 777001;
// The step's six: olive front and side, beige side, white front, black front, and a bath.
const scenes = ['olive-0', 'olive-90', 'beige-90', 'white-0', 'black-0', 'bath-olive-90'];
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex').slice(0, 16);
let sent = 0;
for (const scene of scenes) {
  const dir = join(TREE, 'scenes', scene);
  const out = join(TREE, 'raw', `${scene}-${SEED}.png`);
  if (existsSync(out)) {
    console.log(scene, 'kept');
    continue;
  }
  if (sent >= max) {
    console.log(scene, `not sent: --max ${max}`);
    continue;
  }
  const input = readFileSync(join(dir, 'input.png'));
  const prompt = readFileSync(join(dir, 'prompt.txt'), 'utf8');
  const { width, height } = await sharp(input).metadata();
  const output = { width: width! * 2, height: height! * 2 };
  const estimate = fluxNeurons([{ width: width!, height: height! }], output);
  if (dry) {
    console.log(scene, `would send (estimate ${formatNeurons(estimate)} neurons)`);
    sent++;
    continue;
  }
  try {
    const { image, ms } = await fluxCall(
      {
        round: 'olive-spot-105',
        method: 'current',
        scene: `olive-spot-105-${scene}`,
        seed: SEED,
        model: FLUX_MODEL,
        estimate,
        sizes: { inputs: 1, input: [width, height], output: [output.width, output.height] },
        item: ITEM,
      },
      { images: [input], prompt, width: output.width, height: output.height, seed: SEED },
    );
    sent++;
    mkdirSync(join(TREE, 'raw'), { recursive: true });
    await sharp(image).png().toFile(out);
    writeFileSync(
      out.replace(/\.png$/, '.json'),
      JSON.stringify({ scene, seed: SEED, ms, input: sha(input), prompt: sha(prompt) }, null, 1),
    );
    console.log(scene, `${ms} ms`);
  } catch (e) {
    if (e instanceof StopRun) {
      console.log('stopped:', e.message);
      break;
    }
    throw e;
  }
}
console.log(`sent ${dry ? 0 : sent} (max ${max})`);
