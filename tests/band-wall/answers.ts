/**
 * Step 188: the model's answers for each sentence candidate (prompt.ts FluxPromptTuning.regionText), on local
 * FLUX only unless --cf. Trees test-results/band-wall/<app|P0…P3>/{scenes,raw,prompts}. A prompt that is the
 * same as another candidate's takes its answer (the request would be the same to the byte).
 *
 * Usage: node tests/run-browser-test.mjs tests/band-wall/answers.ts [--dry] [--only id,…]
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { FLUX_MODEL } from '../../src/lib/ai-export/contract';
import { buildFluxPrompt, regionShapeWords } from '../../src/lib/ai-export/prompt';
import type { FluxScene } from '../../src/lib/ai-export/scene-contract';
import { sendFlux } from '../direction-photo-methods/flux-send';

export const PLANS = ['app', 'P0', 'P1', 'P2', 'P3'] as const;
const DEV_SEEDS = [187187, 188001, 188002],
  NEW_SEEDS = [188188],
  MOVED_SEEDS = [189189];
const ROOT = 'test-results/band-wall';
const dry = process.argv.includes('--dry');
const at = process.argv.indexOf('--only');
const only = at > 0 ? process.argv[at + 1].split(',') : undefined;

type Grounding = {
  scene: FluxScene;
  azimuth: number;
  faces: Record<
    string,
    { face: string; region?: { leftMm: number; topMm: number; widthMm: number; heightMm: number } }
  >;
};
/** Each region's words, by its surface's index. A made room has one region at most. */
export function promptOf(g: Grounding, wide: { back: number; side: number }, plan: (typeof PLANS)[number]) {
  if (plan === 'app') return buildFluxPrompt(g.scene);
  const region = Object.values(g.faces).find((f) => f.region);
  const shapes = g.scene.surfaces.map((surface) => {
    if (!surface.box || !region?.region) return undefined;
    const w = region.face === 'back' ? wide.back : wide.side,
      r = region.region;
    return regionShapeWords({
      left: r.leftMm / w,
      right: (r.leftMm + r.widthMm) / w,
      top: r.topMm / 2400,
      bottom: (r.topMm + r.heightMm) / 2400,
    });
  });
  return buildFluxPrompt(g.scene, { regionText: plan, azimuth: g.azimuth, shapes });
}

const source = join(ROOT, 'P-app', 'scenes');
let asked = 0;
for (const id of readdirSync(source).sort()) {
  if (only && !only.some((o) => id.startsWith(o))) continue;
  const g = JSON.parse(readFileSync(join(source, id, 'grounding.json'), 'utf8')) as Grounding;
  const made = [join(ROOT, 'made/local', id), join('test-results/real-scenes/local', id)].find((d) =>
    existsSync(join(d, 'design.json')),
  )!;
  const { room } = JSON.parse(readFileSync(join(made, 'design.json'), 'utf8')).design;
  const prompts = new Map<string, string>();
  for (const plan of PLANS) {
    const tree = join(ROOT, plan);
    if (!existsSync(join(tree, 'scenes', id)))
      cpSync(join(source, id), join(tree, 'scenes', id), { recursive: true });
    mkdirSync(join(tree, 'raw'), { recursive: true });
    const prompt = promptOf(g, { back: room.widthMm, side: room.depthMm }, plan);
    writeFileSync(join(tree, 'scenes', id, 'prompt.txt'), prompt);
    const first = prompts.get(prompt);
    prompts.set(prompt, first ?? plan);
    if (dry) {
      const listed = (prompt.match(/It must remain a/g) ?? []).length,
        placed = (prompt.match(/, on the /g) ?? []).length;
      console.log(
        id,
        plan,
        prompt.length,
        `fixtures said ${listed}/${g.scene.fixtures.length}, with place ${placed}`,
        first ? `= ${first}` : '',
      );
      continue;
    }
    for (const seed of id.startsWith('p') ? MOVED_SEEDS : id.startsWith('n') ? NEW_SEEDS : DEV_SEEDS) {
      const file = join(tree, 'raw', `${id}-${seed}.png`);
      if (existsSync(file)) continue;
      if (first) {
        cpSync(join(ROOT, first, 'raw', `${id}-${seed}.png`), file);
        continue;
      }
      const input = readFileSync(join(source, id, 'input.png'));
      const { width = 0, height = 0 } = await sharp(input).metadata();
      const started = Date.now();
      const answer = await sendFlux(
        'local',
        { image0: input, refs: [], width, height },
        prompt,
        seed,
        FLUX_MODEL,
      );
      if (answer.status !== 200 || !answer.image)
        throw new Error(`local FLUX: ${answer.status} ${answer.error}`);
      await sharp(Buffer.from(answer.image, 'base64')).png().toFile(file);
      console.log(plan, id, seed, `${Date.now() - started} ms`);
      asked++;
    }
  }
}
if (!dry) console.log('asked', asked);
