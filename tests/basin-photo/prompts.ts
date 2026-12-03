/**
 * Backlog item 7, step 67, candidate C1 (the prompt): each captured scene's prompt rebuilt by the app's
 * buildFluxPrompt with the trial options on — a photo basin on the floor said "floor-standing"
 * (scene.ts FluxSceneTuning.photoFloorBasin; the saved scene's basin form is changed the same way,
 * since the saved scenes hold only photo basins) and the tile sentences shortened before any fixture
 * loses its place and size (prompt.ts FluxPromptTuning.detailFirst). The scenes are copied to a
 * candidate tree with only prompt.txt changed, for flux.ts and refine.ts (SIDE_TILE_OUT).
 *
 * Usage (bundled with esbuild, run by node): prompts.mjs <from out> <to out> [scene,...]
 *        prompts.mjs --check <out>...: only whether C1 changes the app's prompt of each saved scene
 * Output: <to out>/app/scenes/<scene>/ (copy, new prompt.txt), prompts.json (changed or not)
 */
import { cpSync, existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { buildFluxPrompt } from '../../src/lib/ai-export/prompt';
import type { FluxScene } from '../../src/lib/ai-export/scene-contract';

const args = process.argv.slice(2).filter((a) => a !== '--');
if (args[0] === '--check') {
  for (const out of args.slice(1)) {
    const dir = join(resolve(out), 'scenes');
    for (const id of readdirSync(dir)) {
      if (!existsSync(join(dir, id, 'grounding.json'))) continue;
      const { scene } = JSON.parse(readFileSync(join(dir, id, 'grounding.json'), 'utf8')) as {
        scene: FluxScene;
      };
      const changed = candidatePrompt(scene) !== buildFluxPrompt(scene);
      console.log(`${out} ${id} ${changed ? 'CHANGED' : 'same'}`);
    }
  }
  process.exit(0);
}
const [from, to, only] = args;
if (!from || !to) throw new Error('usage: prompts.ts <from out> <to out> [scenes]');
const fromScenes = join(resolve(from), 'app', 'scenes');
const toScenes = join(resolve(to), 'app', 'scenes');
/** The C1 prompt of a saved scene: photo floor basins said floor-standing, fixture detail kept first. */
function candidatePrompt(saved: FluxScene) {
  const scene = structuredClone(saved);
  for (const fixture of scene.fixtures)
    if (fixture.kind === 'basin' && fixture.face === 'floor')
      fixture.forms = fixture.forms.map((form) => (form === 'pedestal' ? 'floor-standing' : form));
  return buildFluxPrompt(scene, { detailFirst: true });
}
const report: Record<string, { changed: boolean; before: number; after: number }> = {};
for (const id of readdirSync(fromScenes)) {
  if (only && !only.split(',').includes(id)) continue;
  const grounding = JSON.parse(readFileSync(join(fromScenes, id, 'grounding.json'), 'utf8')) as {
    scene: FluxScene;
  };
  const scene = structuredClone(grounding.scene);
  for (const fixture of scene.fixtures)
    if (fixture.kind === 'basin' && fixture.face === 'floor')
      fixture.forms = fixture.forms.map((form) => (form === 'pedestal' ? 'floor-standing' : form));
  const before = readFileSync(join(fromScenes, id, 'prompt.txt'), 'utf8');
  // The app's own prompt of the saved scene must be the saved prompt (no drift).
  if (buildFluxPrompt(grounding.scene) !== before)
    throw new Error(`${id}: saved prompt differs from the app's`);
  const after = buildFluxPrompt(scene, { detailFirst: true });
  if (!existsSync(join(toScenes, id))) cpSync(join(fromScenes, id), join(toScenes, id), { recursive: true });
  writeFileSync(join(toScenes, id, 'prompt.txt'), after);
  report[id] = { changed: after !== before, before: before.length, after: after.length };
}
writeFileSync(join(resolve(to), 'prompts.json'), JSON.stringify(report, null, 1));
console.log(JSON.stringify(report));
