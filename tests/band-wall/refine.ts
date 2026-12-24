/**
 * Step 188, no AI call: the finishing steps on answers of a tree (scenes/, raw/) with a trial's tuning, reading
 * back the cut-outs side-tile-ai/refine.ts saved (cuts/), so no browser is needed.
 *
 * Usage: node tests/run-browser-test.mjs tests/band-wall/refine.ts <tree> <app|R1|R2> [--shard k/n] [--list file]
 *   --list: [[tree, id], …] instead of one tree, compared with the app's own picture and not saved unless changed
 * Output: <tree>/final-<mode>/<id>.png
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { restoreBackdrop } from '../../src/lib/ai-export/backdrop';
import { framing, projectCapture, type Pixels, type RegionMask } from '../../src/lib/ai-export/color';
import { refineCurrentResult, type RefineTuning } from '../../src/lib/ai-export/current-refine';
import { outlineCrops, type Cut } from '../../src/lib/ai-export/fixture-outline';

const [tree, mode] = process.argv.slice(3) as [string, 'app' | 'R1' | 'R2'];
const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
const [k, n] = (arg('shard') ?? '0/1').split('/').map(Number);
const list = arg('list');
const rgba = async (file: string): Promise<Pixels> => {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return {
    width: info.width,
    height: info.height,
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
  };
};
const gray = async (file: string) => new Uint8Array(await sharp(file).extractChannel(0).raw().toBuffer());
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
  const dir = join(root, 'scenes', id.replace(/-\d+$/, ''));
  const json = (f: string) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const region = async (suffix: string): Promise<RegionMask> => ({
    ...json(`regions${suffix}.json`),
    data: await gray(join(dir, `mask${suffix}.png`)),
    outside: await gray(join(dir, `mask${suffix}-outside.png`)),
  });
  const capture = await rgba(join(dir, 'capture.png')),
    mask = await region('');
  const { layout } = json('layout.json');
  const grounding = json('grounding.json');
  const fixtures = grounding.scene.fixtures ?? [];
  const answer = await rgba(join(root, 'raw', `${id}.png`));
  const frame = framing(projectCapture(capture, layout, answer), answer);
  const raw =
    (frame.aligned &&
      mask.outside &&
      restoreBackdrop({ result: answer, capture, mask, layout, shift: frame })) ||
    answer;
  if (!list) {
    // For measure.py: how far the model moved the picture.
    mkdirSync(join(root, 'frames'), { recursive: true });
    writeFileSync(
      join(root, 'frames', `${id}.json`),
      JSON.stringify(frame.aligned ? [frame.dx, frame.dy] : [0, 0]),
    );
  }
  const cuts: Cut[] = [];
  for (const crop of outlineCrops(fixtures, raw)) {
    const file = join(root, 'cuts', `${id}-${crop.fixture}.png`);
    if (!existsSync(file)) throw new Error(`no cut-out ${file}`);
    const cut = await rgba(file);
    const alpha = new Uint8Array(crop.width * crop.height);
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++) {
        const sx = Math.min(cut.width - 1, Math.floor(((x + 0.5) * cut.width) / crop.width)),
          sy = Math.min(cut.height - 1, Math.floor(((y + 0.5) * cut.height) / crop.height));
        alpha[y * crop.width + x] = cut.data[(sy * cut.width + sx) * 4 + 3];
      }
    cuts.push({ ...crop, alpha });
  }
  const input = {
    raw,
    capture,
    mask,
    layout,
    fixtures,
    joints: await rgba(join(dir, 'joints.png')),
    behind: { image: await rgba(join(dir, 'behind.png')), mask: await region('-behind') },
    cuts,
    soft: await rgba(join(dir, 'soft.png')),
  };
  const faces = (grounding.faces ?? {}) as Record<string, { face: string }>;
  const keys = Object.keys(faces).filter((key) => faces[key].face !== 'floor');
  const tuning: RefineTuning | undefined = mode === 'app' ? undefined : { farFaces: { mode, keys } };
  const shown = refineCurrentResult({ ...input, ...(tuning ? { tuning } : {}) }).shown ?? raw;
  if (list) {
    const app = refineCurrentResult(input).shown ?? raw;
    if (Buffer.compare(Buffer.from(shown.data), Buffer.from(app.data)) === 0) {
      same++;
      continue;
    }
    changed++;
    console.log('changed', root, id);
    continue;
  }
  mkdirSync(join(root, `final-${mode}`), { recursive: true });
  await sharp(Buffer.from(shown.data.buffer, shown.data.byteOffset, shown.data.length), {
    raw: { width: shown.width, height: shown.height, channels: 4 },
  })
    .png()
    .toFile(join(root, `final-${mode}`, `${id}.png`));
}
console.log(mode, list ? `same ${same} changed ${changed}` : `${answers.length} pictures`);
