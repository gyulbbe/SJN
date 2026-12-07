/**
 * Step 141 (docs/remain-ideas-20261207.md), Cloudflare: saved app scenes (their capture and prompt equal
 * today's app, tests/recheck/prompts.ts 17/17) sent again at other seeds, into the item's own ledger
 * (CF_ITEM=remain-ideas, test-results/remain-ideas/cf-ledger.jsonl; tests/export-photoreal/ai.ts checks
 * the item cap, the UTC day's 9,000 over every ledger and 150 calls per KST date). A local temporary
 * Worker of the signed-in account; a 429 or a limit stops the run, nothing is retried. An answer already
 * in the tree is not asked again.
 *
 * Usage: EXPORT_PHOTOREAL_ROOT=C:/dev/SJN-dev EXPORT_PHOTOREAL_AI_URL=http://127.0.0.1:9199 \
 *   CF_ITEM=remain-ideas CF_ITEM_CAP=7500 node tests/run-browser-test.mjs tests/remain-ideas/cloud.ts \
 *   --round <name> --tree <out tree under test-results> --set <tree>/<scene>:<seed>,… [--prompt-file <scene>=<file>] [--input-file <scene>=<file>] [--dry]
 * Output: test-results/<out tree>/{scenes,raw}/ (a side-tile-ai results tree; refine with SIDE_TILE_OUT)
 */
import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import { FLUX_MODEL } from '../../src/lib/ai-export/contract';
import { fluxCall, StopRun } from '../export-photoreal/ai';
import { fluxNeurons, formatNeurons } from '../export-photoreal/budget';
import { ROOT } from '../side-tile-ai/paths.mjs';

const arg = (k: string) => {
  const i = process.argv.indexOf(k);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const dry = process.argv.includes('--dry');
const here = (p: string) => resolve(p).toLowerCase().replace(/\\/g, '/');
if (!process.env.EXPORT_PHOTOREAL_ROOT || here(process.env.EXPORT_PHOTOREAL_ROOT) !== here(ROOT as string))
  throw new Error('EXPORT_PHOTOREAL_ROOT must be this checkout (the ledger must stay here)');
if (process.env.CF_ITEM !== 'remain-ideas') throw new Error('CF_ITEM=remain-ideas');
const round = arg('--round')!,
  tree = arg('--tree')!,
  set = arg('--set')!;
if (!round || !tree || !set) throw new Error('--round, --tree and --set are needed');
const over = (k: string) =>
  Object.fromEntries(
    (arg(k) ?? '')
      .split(',')
      .filter(Boolean)
      .map((s) => s.split('=') as [string, string]),
  );
const prompts = over('--prompt-file'),
  inputs = over('--input-file');
const RESULTS = join(ROOT as string, 'test-results');
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex').slice(0, 16);
for (const item of set.split(',')) {
  const [from, seedText] = item.split(':');
  const scene = from.split('/').pop()!;
  const seed = Number(seedText);
  const dir = join(RESULTS, tree, 'scenes', scene);
  if (!existsSync(dir))
    cpSync(join(RESULTS, from.split('/').slice(0, -1).join('/'), 'scenes', scene), dir, { recursive: true });
  if (inputs[scene]) cpSync(inputs[scene], join(dir, 'input.png'));
  if (prompts[scene]) cpSync(prompts[scene], join(dir, 'prompt.txt'));
  const out = join(RESULTS, tree, 'raw', `${scene}-${seed}.png`);
  if (existsSync(out)) {
    console.log(scene, seed, 'kept');
    continue;
  }
  const input = readFileSync(join(dir, 'input.png'));
  const prompt = readFileSync(join(dir, 'prompt.txt'), 'utf8');
  const { width, height } = await sharp(input).metadata();
  const output = { width: width! * 2, height: height! * 2 };
  const estimate = fluxNeurons([{ width: width!, height: height! }], output);
  if (dry) {
    console.log(
      scene,
      seed,
      `would send (estimate ${formatNeurons(estimate)} neurons)`,
      sha(input),
      sha(prompt),
    );
    continue;
  }
  try {
    const { image, ms } = await fluxCall(
      {
        round,
        method: 'current',
        scene: `remain-ideas-${scene}`,
        seed,
        model: FLUX_MODEL,
        estimate,
        sizes: { inputs: 1, input: [width, height], output: [output.width, output.height] },
      },
      { images: [input], prompt, width: output.width, height: output.height, seed },
    );
    mkdirSync(join(RESULTS, tree, 'raw'), { recursive: true });
    await sharp(image).png().toFile(out);
    writeFileSync(
      out.replace(/\.png$/, '.json'),
      JSON.stringify({ scene, seed, ms, input: sha(input), text: sha(prompt) }, null, 1),
    );
    console.log(scene, seed, `${ms} ms`);
  } catch (e) {
    if (e instanceof StopRun) {
      console.log('stopped:', e.message);
      break;
    }
    throw e;
  }
}
