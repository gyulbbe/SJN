/**
 * Step 123 (docs/recheck-20261205.md 6절, open issue 2-a): does the thin side-wall basin's metal end and
 * haze (LL-802 0°, seen on local FLUX only) happen on Cloudflare? The saved app scene
 * basin-photo/app l-beige-0 (its capture and prompt, today's prompt is the same: tests/recheck/prompts.ts)
 * sent at seeds 424242 and 777001, one answer each: 2 calls, into item 2-a's own ledger
 * (CF_ITEM=thin-basin, test-results/thin-basin/cf-ledger.jsonl; tests/export-photoreal/ai.ts checks the
 * item cap, the UTC day's 9,000 over every ledger and 150 calls per KST date). A local temporary Worker
 * of the signed-in account; a 429 or a limit stops the run, nothing is retried. An answer already in the
 * tree is not asked again.
 *
 * Usage: EXPORT_PHOTOREAL_ROOT=C:/dev/SJN-dev EXPORT_PHOTOREAL_AI_URL=http://127.0.0.1:9199 \
 *   CF_ITEM=thin-basin CF_ITEM_CAP=400 node tests/run-browser-test.mjs tests/recheck/cloud-thin.ts [--dry]
 * Output: test-results/thin-basin/app/{scenes,raw}/ (a side-tile-ai results tree)
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { FLUX_MODEL } from '../../src/lib/ai-export/contract';
import { fluxCall, StopRun } from '../export-photoreal/ai';
import { fluxNeurons, formatNeurons } from '../export-photoreal/budget';
import { ROOT } from '../side-tile-ai/paths.mjs';

const dry = process.argv.includes('--dry');
const here = (p: string) => resolve(p).toLowerCase().replace(/\\/g, '/');
if (!process.env.EXPORT_PHOTOREAL_ROOT || here(process.env.EXPORT_PHOTOREAL_ROOT) !== here(ROOT as string))
  throw new Error('EXPORT_PHOTOREAL_ROOT must be this checkout (the ledger must stay here)');
if (process.env.CF_ITEM !== 'thin-basin') throw new Error('CF_ITEM=thin-basin (item 2-a ledger)');

const RESULTS = join(ROOT as string, 'test-results');
const SCENE = 'l-beige-0';
const SEEDS = [424242, 777001];
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex').slice(0, 16);
const dir = join(RESULTS, 'thin-basin', 'app', 'scenes', SCENE);
if (!existsSync(dir)) cpSync(join(RESULTS, 'basin-photo', 'app', 'scenes', SCENE), dir, { recursive: true });
for (const seed of SEEDS) {
  const out = join(RESULTS, 'thin-basin', 'app', 'raw', `${SCENE}-${seed}.png`);
  if (existsSync(out)) {
    console.log(SCENE, seed, 'kept');
    continue;
  }
  const input = readFileSync(join(dir, 'input.png'));
  const prompt = readFileSync(join(dir, 'prompt.txt'), 'utf8');
  const { width, height } = await sharp(input).metadata();
  const output = { width: width! * 2, height: height! * 2 };
  const estimate = fluxNeurons([{ width: width!, height: height! }], output);
  if (dry) {
    console.log(SCENE, seed, `would send (estimate ${formatNeurons(estimate)} neurons)`);
    continue;
  }
  try {
    const { image, ms } = await fluxCall(
      {
        round: 'thin-basin',
        method: 'current',
        scene: `thin-basin-${SCENE}`,
        seed,
        model: FLUX_MODEL,
        estimate,
        sizes: { inputs: 1, input: [width, height], output: [output.width, output.height] },
      },
      { images: [input], prompt, width: output.width, height: output.height, seed },
    );
    mkdirSync(join(RESULTS, 'thin-basin', 'app', 'raw'), { recursive: true });
    await sharp(image).png().toFile(out);
    writeFileSync(
      out.replace(/\.png$/, '.json'),
      JSON.stringify({ scene: SCENE, seed, ms, input: sha(input), text: sha(prompt) }, null, 1),
    );
    console.log(SCENE, seed, `${ms} ms`);
  } catch (e) {
    if (e instanceof StopRun) {
      console.log('stopped:', e.message);
      break;
    }
    throw e;
  }
}
