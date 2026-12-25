/**
 * Step 188: the chosen sentence on the app's own model (Cloudflare, the item's ledger; a refusal stops the run,
 * nothing is retried). Takes test-results/band-wall/<plan>/scenes, writes test-results/band-wall/cf/{scenes,raw}
 * (today's sentence, `app`: cf-app). A sentence both share is asked once and its answer copied (step 189).
 *
 * Usage: node tests/run-browser-test.mjs tests/band-wall/cloud.ts P3 <id,id,…> <seed>
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { FLUX_MODEL } from '../../src/lib/ai-export/contract';
import { fluxCall, StopRun } from '../export-photoreal/ai';
import { fluxNeurons } from '../export-photoreal/budget';

const [plan, ids, seedText] = process.argv.slice(3);
const seed = Number(seedText);
const ROOT = 'test-results/band-wall';
const [tree, twin] = plan === 'app' ? ['cf-app', 'cf'] : ['cf', 'cf-app'];
mkdirSync(join(ROOT, tree, 'raw'), { recursive: true });
for (const start of ids.split(',')) {
  const id = readdirSync(join(ROOT, plan, 'scenes')).find((name) => name.startsWith(start))!;
  const file = join(ROOT, tree, 'raw', `${id}-${seed}.png`);
  if (existsSync(file)) continue;
  cpSync(join(ROOT, plan, 'scenes', id), join(ROOT, tree, 'scenes', id), { recursive: true });
  const input = readFileSync(join(ROOT, tree, 'scenes', id, 'input.png'));
  const prompt = readFileSync(join(ROOT, tree, 'scenes', id, 'prompt.txt'), 'utf8');
  const other = join(ROOT, twin, 'raw', `${id}-${seed}.png`),
    said = join(ROOT, twin, 'scenes', id, 'prompt.txt');
  if (existsSync(other) && existsSync(said) && readFileSync(said, 'utf8') === prompt) {
    cpSync(other, file);
    console.log('same sentence, copied', id);
    continue;
  }
  const { width = 0, height = 0 } = await sharp(input).metadata();
  const output = { width: width * 2, height: height * 2 };
  try {
    const { image } = await fluxCall(
      {
        round: 'step-189',
        method: 'current',
        scene: `band-${id}`,
        seed,
        model: FLUX_MODEL,
        estimate: fluxNeurons([{ width, height }], output),
        sizes: { inputs: 1, input: [width, height], output: [output.width, output.height] },
      },
      { images: [input], prompt, width: output.width, height: output.height, seed },
    );
    await sharp(image).png().toFile(file);
    console.log('asked', id, seed);
  } catch (e) {
    if (!(e instanceof StopRun)) throw e;
    console.log('stopped:', e.message);
    break;
  }
}
