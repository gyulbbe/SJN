/**
 * Step 187: the model's answers to the requests make.spec.ts wrote. `local` (free, server.py on
 * 127.0.0.1:8798) or `cf` (the app's model through the signed-in account's temporary Worker, in the item's
 * own ledger; a refusal or a limit stops the run, nothing is retried). An answer to the very same request
 * is not asked again.
 *
 * Usage: node tests/run-browser-test.mjs tests/real-scenes/answer.ts local|cf [--only 01,16] [--dry]
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { FLUX_MODEL } from '../../src/lib/ai-export/contract';
import { sendFlux } from '../direction-photo-methods/flux-send';
import { fluxCall, StopRun } from '../export-photoreal/ai';
import { fluxNeurons } from '../export-photoreal/budget';
import { SCENE_SEED } from './scenes';

const engine = process.argv[3] as 'local' | 'cf';
if (engine !== 'local' && engine !== 'cf') throw new Error('local or cf');
const dry = process.argv.includes('--dry');
const at = process.argv.indexOf('--only');
const only = at > 0 ? process.argv[at + 1].split(',') : undefined;
if (engine === 'cf' && !only) throw new Error('cf needs --only');
const root = join('test-results/real-scenes', engine);
for (const id of readdirSync(root).sort()) {
  const dir = join(root, id);
  if ((only && !only.some((o) => id.startsWith(o))) || !existsSync(join(dir, 'request.json'))) continue;
  const request = JSON.parse(readFileSync(join(dir, 'request.json'), 'utf8'));
  const file = join(dir, 'answer.json');
  if (existsSync(file)) {
    const kept = JSON.parse(readFileSync(file, 'utf8'));
    if (kept.input === request.input && kept.prompt === request.prompt) continue;
  }
  const input = readFileSync(join(dir, 'input.png'));
  const prompt = readFileSync(join(dir, 'prompt.txt'), 'utf8');
  const { width = 0, height = 0 } = await sharp(input).metadata();
  const started = Date.now();
  if (dry) {
    console.log(id, 'would ask');
    continue;
  }
  let bytes: Buffer;
  if (engine === 'local') {
    const answer = await sendFlux(
      'local',
      { image0: input, refs: [], width, height },
      prompt,
      SCENE_SEED,
      FLUX_MODEL,
    );
    if (answer.status !== 200 || !answer.image) throw new Error(`${id}: ${answer.status} ${answer.error}`);
    bytes = Buffer.from(answer.image, 'base64');
  } else
    try {
      const output = { width: width * 2, height: height * 2 };
      const { image } = await fluxCall(
        {
          round: 'step-187',
          method: 'current',
          scene: `real-${id}`,
          seed: SCENE_SEED,
          model: FLUX_MODEL,
          estimate: fluxNeurons([{ width, height }], output),
          sizes: { inputs: 1, input: [width, height], output: [output.width, output.height] },
        },
        { images: [input], prompt, width: output.width, height: output.height, seed: SCENE_SEED },
      );
      bytes = image;
    } catch (e) {
      if (!(e instanceof StopRun)) throw e;
      console.log('stopped:', e.message);
      break;
    }
  await sharp(bytes).png().toFile(join(dir, 'raw.png'));
  writeFileSync(file, JSON.stringify({ ...request, engine, seed: SCENE_SEED, ms: Date.now() - started }));
  console.log(id, `${Date.now() - started} ms`);
}
