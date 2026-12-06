/**
 * Step 138 5단계, the one Cloudflare idea (docs/hole-trace-20261206.md 3-4절 T6, F): a filled side answer
 * sent once more, quietly, as a "고칠 점" with no quick fix and the person's words below: image 0 = the
 * answer's guide (the class guide N1 sent), image 1 = the app's fill of the answer, shrunk to the guide's
 * size as the app sends an earlier candidate; the prompt = the answer's own N1 prompt (prompts.jsonl) +
 * the app's `feedbackSentence`. Seed = the answer's seed + 1; output = the answer's size. One call per
 * saved answer H1 fills (12), item ledger CF_ITEM=hole-trace (cap, UTC day 9,000, KST day 150), at most
 * 23 calls in round 'hole-trace-touch'. A finished answer is never sent again; a refusal stops the run.
 *
 *   CF_ITEM=hole-trace CF_ITEM_CAP=11500 EXPORT_PHOTOREAL_ROOT=C:/dev/SJN-dev \
 *   EXPORT_PHOTOREAL_AI_URL=http://127.0.0.1:9199 npx tsx tests/hole-trace/touch.ts [--dry]
 * Output: test-results/hole-trace/quick/T6/<answer>.png and touch.json
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { FLUX_MODEL } from '../../src/lib/ai-export/contract';
import { feedbackSentence } from '../../src/lib/direction-photo/prompt';
import { fluxCall, StopRun } from '../export-photoreal/ai';
import { fluxNeurons } from '../export-photoreal/budget';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';
import { RUNS } from './answers';

export const TOUCH_WORDS =
  'The far inner wall of the bowl was retouched where a hole was; keep it plain smooth glazed ceramic there, with no hole and no mark.';
const CAP = 23;
const DRY = process.argv.includes('--dry');
const Q = 'test-results/hole-trace/quick';
const manifest = JSON.parse(readFileSync(join(PREP, 'manifest.json'), 'utf8')) as Manifest;
const quick = JSON.parse(readFileSync('test-results/hole-trace/quick.json', 'utf8')) as {
  trace: { answer: string; set: string; side: boolean }[];
};
const ledger = 'test-results/hole-trace/cf-ledger.jsonl';
const sent = () =>
  existsSync(ledger)
    ? readFileSync(ledger, 'utf8')
        .split('\n')
        .filter((l) => l.includes('"round":"hole-trace-touch"') && !l.includes('"status":"refused"')).length
    : 0;

const rows: Record<string, unknown>[] = [];
for (const r of quick.trace.filter((t) => t.set === 'saved' && t.side)) {
  const [cls, who, method, file] = r.answer.split('/');
  const [view, seedText] = file.split('-');
  const seed = Number(seedText);
  const product = manifest[cls][who as 'other' | 'rep']!;
  const guide = product.guides.G![view];
  const prompts = readFileSync(join(RUNS, cls, who, method, 'prompts.jsonl'), 'utf8')
    .split('\n')
    .filter(Boolean)
    .map((l) => JSON.parse(l) as { view: string; seed: number; prompt: string });
  const base = prompts.find((p) => p.view === view && p.seed === seed)!.prompt;
  const prompt = `${base} ${feedbackSentence({ fixes: [], text: TOUCH_WORDS }, 1, false)}`;
  const g = await sharp(guide).metadata();
  const a = await sharp(join(RUNS, `${r.answer}.png`)).metadata();
  const earlier = await sharp(join(Q, 'now', `${r.answer}.png`))
    .resize(g.width, g.height, { fit: 'fill' })
    .png()
    .toBuffer();
  const out = join(Q, 'T6', `${r.answer}.png`);
  const row = { answer: r.answer, seed: seed + 1, guide, size: [a.width, a.height], prompt };
  rows.push(row);
  if (existsSync(out) || DRY) continue;
  if (sent() >= CAP) {
    console.log('T6: the stage-5 share (23) is used');
    break;
  }
  try {
    const { image } = await fluxCall(
      {
        round: 'hole-trace-touch',
        method: 'T6',
        scene: r.answer,
        seed: seed + 1,
        model: FLUX_MODEL,
        estimate: fluxNeurons(
          [
            { width: g.width!, height: g.height! },
            { width: g.width!, height: g.height! },
          ],
          { width: a.width!, height: a.height! },
        ),
        sizes: { inputs: 2, output: [a.width, a.height] },
      },
      { images: [readFileSync(guide), earlier], prompt, width: a.width!, height: a.height!, seed: seed + 1 },
    );
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, image);
    console.log(`${r.answer}: sent`);
  } catch (e) {
    if (e instanceof StopRun) {
      console.log(`stopped: ${e.message}`);
      break;
    }
    console.log(`${r.answer}: failed ${e instanceof Error ? e.message : String(e)}`);
  }
}
writeFileSync('test-results/hole-trace/touch.json', JSON.stringify(rows, null, 1));
console.log(`T6 rows ${rows.length}${DRY ? ' (dry)' : ''}`);
