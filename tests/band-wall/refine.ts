/**
 * Step 188, no AI call: the finishing steps on answers of a tree (scenes/, raw/) with a trial's tuning, reading
 * back the cut-outs side-tile-ai/refine.ts saved (cuts/), so no browser is needed.
 *
 * Usage: node tests/run-browser-test.mjs tests/band-wall/refine.ts <tree> <app|R1|R2|R2+M1…> [--shard k/n] [--list file]
 *   --list: [[tree, id], …] instead of one tree, compared with the app's own picture and not saved unless changed
 * Output: <tree>/final-<mode>/<id>.png
 */
import { mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { refineCurrentResult, type RefineTuning } from '../../src/lib/ai-export/current-refine';
import type { MovedMode } from '../../src/lib/ai-export/moved-product';
import { savedInput, savePng } from './input';

const [tree, mode] = process.argv.slice(3) as [string, string];
// 'R2+M1': two switches together.
const [far, moved] = mode.split('+') as ['R1' | 'R2', MovedMode | undefined];
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const [k, n] = (arg('shard') ?? '0/1').split('/').map(Number);
const list = arg('list');
const answers = (
  list
    ? (JSON.parse(readFileSync(list, 'utf8')) as [string, string][])
    : readdirSync(join(tree, 'raw')).flatMap((f): [string, string][] =>
        f.endsWith('.png') ? [[tree, f.slice(0, -4)]] : [],
      )
).filter((_, i) => i % n === k);
let same = 0,
  changed = 0;
for (const [root, id] of answers) {
  const { input, frame, keys } = await savedInput(root, id);
  if (!list) {
    // For measure.py: how far the model moved the picture.
    mkdirSync(join(root, 'frames'), { recursive: true });
    writeFileSync(
      join(root, 'frames', `${id}.json`),
      JSON.stringify(frame.aligned ? [frame.dx, frame.dy] : [0, 0]),
    );
  }
  const tuning: RefineTuning | undefined =
    mode === 'app'
      ? undefined
      : { farFaces: { mode: far, keys }, ...(moved ? { movedProducts: { mode: moved } } : {}) };
  const refined = refineCurrentResult({ ...input, ...(tuning ? { tuning } : {}) });
  const shown = refined.shown ?? input.raw;
  if (list) {
    const app = refineCurrentResult(input).shown ?? input.raw;
    if (Buffer.compare(Buffer.from(shown.data), Buffer.from(app.data)) === 0) {
      same++;
      continue;
    }
    changed++;
    console.log('changed', root, id);
    continue;
  }
  mkdirSync(join(root, `final-${mode}`), { recursive: true });
  await savePng(shown, join(root, `final-${mode}`, `${id}.png`));
}
console.log(mode, list ? `same ${same} changed ${changed}` : `${answers.length} pictures`);
