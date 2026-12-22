/**
 * Step 183 (docs/grout-colour-20261223.md), no AI call: the whole refine (current-refine.ts) in node on saved
 * answers with their saved cut-outs, as tests/side-tile-ai/refine.ts runs it in the browser.
 *   npx tsx tests/grout-colour/run-183.ts --name g2 [--tuning '{"groutColour":"g2"}'] [--trees …] [--part 1/8] [--check refined-s182default]
 * Output: test-results/grout-colour/<name>/<label>/<file>.png, run-<name>-<part>.json (notice numbers, faces, ms);
 * --check: also how many pictures are byte for byte the tree's folder.
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { refineCurrentResult } from '../../src/lib/ai-export/current-refine';
import { outlineCrops, type Cut } from '../../src/lib/ai-export/fixture-outline';
import { answers, refineInput, rgba } from './scene-183';

const arg = (name: string, fallback = '') => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const OUT = 'test-results/grout-colour';
const name = arg('name'),
  check = arg('check');
const tuning = JSON.parse(arg('tuning', '{}')) as Parameters<typeof refineCurrentResult>[0]['tuning'];
const [part, parts] = arg('part', '1/1').split('/').map(Number);
const summary: Record<string, unknown> = {};
let k = 0,
  same = 0,
  all = 0;
for (const answer of answers(arg('trees').split(',').filter(Boolean))) {
  if (k++ % parts !== part - 1) continue;
  const { root, file, id, label } = answer;
  const input = await refineInput(answer);
  const cuts: Cut[] = [];
  for (const crop of outlineCrops(input.fixtures, input.raw)) {
    const cut = await rgba(join(root, 'cuts', `${id}-${crop.fixture}.png`));
    const alpha = new Uint8Array(crop.width * crop.height);
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++) {
        const sx = Math.min(cut.width - 1, Math.floor(((x + 0.5) * cut.width) / crop.width)),
          sy = Math.min(cut.height - 1, Math.floor(((y + 0.5) * cut.height) / crop.height));
        alpha[y * crop.width + x] = cut.data[(sy * cut.width + sx) * 4 + 3];
      }
    cuts.push({ ...crop, alpha });
  }
  const t0 = performance.now();
  const refined = refineCurrentResult({ ...input, cuts, tuning });
  const ms = Math.round(performance.now() - t0);
  const shown = refined.shown;
  if (!shown) continue;
  const dir = join(OUT, name, label);
  mkdirSync(dir, { recursive: true });
  await sharp(Buffer.from(shown.data), { raw: { width: shown.width, height: shown.height, channels: 4 } })
    .png()
    .toFile(join(dir, file));
  if (check) {
    const saved = join(root, check, file);
    if (existsSync(saved)) {
      all++;
      if (Buffer.from((await rgba(saved)).data).equals(Buffer.from(shown.data))) same++;
      else console.log('differs', label, id);
    }
  }
  const face = (c: { region: number; reference: number[]; result: number[] }) => [
    c.region,
    ...c.reference.map((v, i) => +(c.result[i] - v).toFixed(2)),
  ];
  summary[`${label}/${id}`] = {
    ms,
    aligned: refined.review.framing.aligned,
    warnings: refined.review.warnings.map((w) => w.region),
    unmatched: refined.review.unmatched.map((w) => w.region),
    before: refined.review.changes.map(face),
    after: (refined.review.residual ?? []).map(face),
    trimmed: refined.trimmed ?? [],
    metal: refined.metal ?? [],
    reshaped: refined.reshaped ?? [],
    used: (refined.outline?.verdicts ?? []).map((v) => v.used),
    hoses: refined.hoses,
  };
}
writeFileSync(join(OUT, `run-${name}-${part}.json`), JSON.stringify(summary));
console.log(name, `${part}/${parts}`, Object.keys(summary).length, check ? `same ${same}/${all}` : '');
