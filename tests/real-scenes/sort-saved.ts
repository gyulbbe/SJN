/**
 * Sorts every saved scene tree under test-results into makeable / not makeable (makeable.ts), step 187.
 * A tree is a `scenes` folder with a spec.json per scene. Reads only.
 * Usage: node tests/run-browser-test.mjs tests/real-scenes/sort-saved.ts   Output: test-results/real-scenes/sorted.json
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { SceneSpec } from '../export-photoreal/scene-builder';
import { specProblems } from './makeable';

const walk = (dir: string, out: string[] = []): string[] => {
  for (const e of readdirSync(dir, { withFileTypes: true }))
    if (e.isDirectory()) {
      if (e.name === 'scenes') out.push(join(dir, e.name));
      else walk(join(dir, e.name), out);
    }
  return out;
};
const materials: Parameters<typeof specProblems>[1] = {};
for (const dir of readdirSync('test-results')) {
  const file = join('test-results', dir, 'catalog', 'catalog.json');
  if (existsSync(file))
    for (const m of JSON.parse(readFileSync(file, 'utf8')).placements ?? []) materials[m.materialId] ??= m;
}
const trees: Record<string, { makeable: string[]; not: Record<string, string[]> }> = {};
const shapes = { makeable: new Set<string>(), not: new Set<string>() };
const reasons: Record<string, number> = {};
let total = 0;
for (const dir of walk('test-results')) {
  const tree = (trees[dir.replace(/\\/g, '/')] = {
    makeable: [] as string[],
    not: {} as Record<string, string[]>,
  });
  for (const scene of readdirSync(dir)) {
    const file = join(dir, scene, 'spec.json');
    if (!existsSync(file)) continue;
    total++;
    const spec: SceneSpec = JSON.parse(readFileSync(file, 'utf8'));
    const problems = specProblems(spec, materials);
    // The same scene is saved in many trees: count it once by its contents too.
    const shape = JSON.stringify({ ...spec, id: '', label: '' });
    if (problems.length) {
      tree.not[scene] = problems.map((p) => `${p.what}: ${p.why}`);
      shapes.not.add(shape);
      for (const why of new Set(problems.map((p) => p.why))) reasons[why] = (reasons[why] ?? 0) + 1;
    } else {
      tree.makeable.push(scene);
      shapes.makeable.add(shape);
    }
  }
}
mkdirSync('test-results/real-scenes', { recursive: true });
writeFileSync('test-results/real-scenes/sorted.json', JSON.stringify(trees, null, 1));
const made = Object.values(trees).reduce((n, t) => n + t.makeable.length, 0);
console.log({ trees: Object.keys(trees).length, total, makeable: made, not: total - made });
console.log({ differentMakeable: shapes.makeable.size, differentNot: shapes.not.size, reasons });
for (const [d, t] of Object.entries(trees)) console.log(d, t.makeable.length, Object.keys(t.not).length);
