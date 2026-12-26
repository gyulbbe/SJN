/**
 * Step 191 (docs/first-frame-20261226.md 4절): new answers to the rooms whose capture stood beside its mask, drawn
 * again with the fixed code. Each room keeps its saved answer's sentence, seed and maker; a sentence that would
 * differ stops the run, a refusal too, and nothing is retried. At most MOST calls ever (the item's ledger).
 *
 * Usage: CF_ITEM=<first-frame | first-frame-b> CF_ITEM_CAP=<corrected neurons> node tests/run-browser-test.mjs
 *          tests/band-wall/first-frame.ts <list.json> [--dry]
 *   list: [{ from: <scene folder to ask>, id: <room-seed>, said: <the saved answer's prompt.txt>, engine, to }]
 * Writes test-results/<item>/<to>/{scenes,raw} (`to`: the maker's name when not given).
 */
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { FLUX_MODEL } from '../../src/lib/ai-export/contract';
import { buildFluxPrompt } from '../../src/lib/ai-export/prompt';
import { sendFlux } from '../direction-photo-methods/flux-send';
import { fluxCall, ledgerRows, StopRun } from '../export-photoreal/ai';
import { fluxNeurons } from '../export-photoreal/budget';

// The second round (sheet 34b): both captures of the 12 rooms with one new seed each, in its own folder.
const ITEM = process.env.CF_ITEM ?? 'first-frame';
const MOST = ITEM === 'first-frame-b' ? 24 : 14;
const LEDGER = `test-results/${ITEM}/cf-ledger.jsonl`;
type Entry = { from: string; id: string; said: string; engine: 'cf' | 'local'; to?: string };
const list = JSON.parse(readFileSync(process.argv[3], 'utf8')) as Entry[];
const dry = process.argv.includes('--dry');
for (const { from, id, said, engine, to } of list) {
  const room = id.replace(/-\d+$/, ''),
    seed = Number(id.split('-').at(-1));
  const tree = join('test-results', ITEM, to ?? engine);
  const file = join(tree, 'raw', `${id}.png`);
  if (existsSync(file)) continue;
  const prompt = buildFluxPrompt(JSON.parse(readFileSync(join(from, 'request-on.json'), 'utf8')));
  const same = prompt === readFileSync(said, 'utf8');
  const input = readFileSync(join(from, 'input.png'));
  const { width = 0, height = 0 } = await sharp(input).metadata();
  console.log(engine, id, `${width}×${height}`, same ? 'the saved sentence' : 'ANOTHER SENTENCE');
  if (!same) throw new Error(id);
  if (dry) continue;
  mkdirSync(join(tree, 'raw'), { recursive: true });
  cpSync(from, join(tree, 'scenes', room), { recursive: true });
  writeFileSync(join(tree, 'scenes', room, 'prompt.txt'), prompt);
  if (engine === 'local') {
    const answer = await sendFlux(
      'local',
      { image0: input, refs: [], width, height },
      prompt,
      seed,
      FLUX_MODEL,
    );
    if (answer.status !== 200 || !answer.image) throw new Error(`${answer.status} ${answer.error}`);
    await sharp(Buffer.from(answer.image, 'base64')).png().toFile(file);
    continue;
  }
  if (existsSync(LEDGER) && ledgerRows(LEDGER).length >= MOST) throw new Error(`${MOST} calls made`);
  const output = { width: width * 2, height: height * 2 };
  try {
    const { image } = await fluxCall(
      {
        round: 'step-191',
        method: 'current',
        scene: `${ITEM}-${to ? to + '-' : ''}${room}`,
        seed,
        model: FLUX_MODEL,
        estimate: fluxNeurons([{ width, height }], output),
        sizes: { inputs: 1, input: [width, height], output: [output.width, output.height] },
      },
      { images: [input], prompt, width: output.width, height: output.height, seed },
    );
    await sharp(image).png().toFile(file);
    console.log('asked', id);
  } catch (e) {
    if (!(e instanceof StopRun)) throw e;
    console.log('stopped:', e.message);
    break;
  }
}
