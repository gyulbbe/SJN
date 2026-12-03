/**
 * Backlog item 7, step 68, the Cloudflare check: three basin scenes (case 1 Z01L 0° and 90°, case 3
 * LL-802 0°), today's app capture (capture.ts --rev app, SIDE_TILE_SPECS=basin), each with today's
 * prompt (tree basin-photo-cf, from basin-photo) and with the C1 prompt (tree basin-photo-cf-c1, from
 * basin-photo-c1: "floor-standing" and fixture detail first), seed 424242, one answer each: 6 calls.
 * "Today" and "C2" are the same answer finished with shapeBelow:false and with the app's default; "C1+C2"
 * is the C1 answer with the default. Billed calls go through tests/export-photoreal/ai.ts (its ledger and
 * budget, a local temporary Worker of the signed-in account; a 429 or the daily limit stops the run,
 * nothing is retried). An answer already in the tree is not asked again.
 *
 * Usage: EXPORT_PHOTOREAL_ROOT=C:/dev/SJN-dev EXPORT_PHOTOREAL_AI_URL=http://127.0.0.1:9199 \
 *   node tests/run-browser-test.mjs tests/basin-photo/cloud.ts [--max 6] [--dry]
 * Output: test-results/basin-photo-cf{,-c1}/app/{scenes,raw}/ (side-tile-ai results trees)
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { FLUX_MODEL } from '../../src/lib/ai-export/contract';
import { fluxCall, StopRun } from '../export-photoreal/ai';
import { fluxNeurons, formatNeurons } from '../export-photoreal/budget';
import { LEDGER } from '../export-photoreal/paths.mjs';
import { ROOT } from '../side-tile-ai/paths.mjs';

const maxAt = process.argv.indexOf('--max');
const max = maxAt > 0 ? Number(process.argv[maxAt + 1]) : 6;
const dry = process.argv.includes('--dry');
const here = (p: string) => resolve(p).toLowerCase().replace(/\\/g, '/');
if (!process.env.EXPORT_PHOTOREAL_ROOT || here(process.env.EXPORT_PHOTOREAL_ROOT) !== here(ROOT as string))
  throw new Error(
    'EXPORT_PHOTOREAL_ROOT must be this checkout (the ledger must not go to the main checkout)',
  );
if (!here(LEDGER as string).startsWith(here(ROOT as string))) throw new Error('ledger outside this checkout');

const SEED = 424242;
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex').slice(0, 16);
const RESULTS = join(ROOT as string, 'test-results');
const SCENES = ['z-white-0', 'z-white-90', 'l-beige-0'];
const jobs = SCENES.flatMap((scene) => [
  { scene, from: 'basin-photo', tree: 'basin-photo-cf', prompt: 'today' },
  { scene, from: 'basin-photo-c1', tree: 'basin-photo-cf-c1', prompt: 'c1' },
]);
let sent = 0;
for (const job of jobs) {
  const dir = join(RESULTS, job.tree, 'app', 'scenes', job.scene);
  if (!existsSync(dir)) cpSync(join(RESULTS, job.from, 'app', 'scenes', job.scene), dir, { recursive: true });
  const out = join(RESULTS, job.tree, 'app', 'raw', `${job.scene}-${SEED}.png`);
  if (existsSync(out)) {
    console.log(job.tree, job.scene, 'kept');
    continue;
  }
  if (sent >= max) {
    console.log(job.tree, job.scene, `not sent: --max ${max}`);
    continue;
  }
  const input = readFileSync(join(dir, 'input.png'));
  const prompt = readFileSync(join(dir, 'prompt.txt'), 'utf8');
  const { width, height } = await sharp(input).metadata();
  const output = { width: width! * 2, height: height! * 2 };
  const estimate = fluxNeurons([{ width: width!, height: height! }], output);
  if (dry) {
    console.log(
      job.tree,
      job.scene,
      `would send (${job.prompt} prompt, estimate ${formatNeurons(estimate)} neurons)`,
    );
    sent++;
    continue;
  }
  try {
    const { image, ms } = await fluxCall(
      {
        round: 'basin-photo-final',
        method: 'current',
        scene: `basin-photo-${job.prompt}-${job.scene}`,
        seed: SEED,
        model: FLUX_MODEL,
        estimate,
        sizes: { inputs: 1, input: [width, height], output: [output.width, output.height] },
      },
      { images: [input], prompt, width: output.width, height: output.height, seed: SEED },
    );
    sent++;
    mkdirSync(join(RESULTS, job.tree, 'app', 'raw'), { recursive: true });
    await sharp(image).png().toFile(out);
    writeFileSync(
      out.replace(/\.png$/, '.json'),
      JSON.stringify(
        {
          tree: job.tree,
          scene: job.scene,
          prompt: job.prompt,
          seed: SEED,
          ms,
          input: sha(input),
          text: sha(prompt),
        },
        null,
        1,
      ),
    );
    console.log(job.tree, job.scene, `${ms} ms`);
  } catch (e) {
    sent++;
    if (e instanceof StopRun) {
      console.log('stopped:', e.message);
      break;
    }
    throw e;
  }
}
console.log(`sent ${dry ? 0 : sent} (max ${max})`);
