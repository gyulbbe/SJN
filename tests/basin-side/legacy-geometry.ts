/**
 * Step 89 check (docs/basin-side-20261204.md 6절): the app's basin guide shapes
 * (src/lib/direction-photo/basin-shapes.ts) are the very shapes the trial checked. The two trial shape
 * files are taken from git as they were before the move (default commit 18b3ff0), bundled apart, and
 * every one of the 23 shapes is built by both at each basin class's size and a second size; every mesh's
 * positions, normals and index must be equal, value for value. Node only, no browser.
 *
 *   node tests/run-browser-test.mjs tests/basin-side/legacy-geometry.ts [commit]
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import type { BufferAttribute, Group, Mesh } from 'three';
import {
  BASIN_GUIDE_SHAPES,
  createBasinGuideShape,
  type BasinGuideShape,
} from '../../src/lib/direction-photo/basin-shapes';
import { CLASSES } from '../sanitary-guides/classes';
import { OUT } from './paths.mjs';

const commit = process.argv[3] ?? '18b3ff0';
const dir = path.join(OUT, 'legacy-shapes');
mkdirSync(dir, { recursive: true });
const show = (file: string) => execFileSync('git', ['show', `${commit}:${file}`], { encoding: 'utf8' });
const trial = show('tests/direction-photo-methods/shapes.ts').replace(
  "import type { B2Shape } from './products';",
  'type B2Shape = string;',
);
if (trial.includes('basin-shapes')) throw new Error(`${commit}: the trial shapes are already moved`);
writeFileSync(path.join(dir, 'trial.ts'), trial);
writeFileSync(
  path.join(dir, 'sanitary.ts'),
  show('tests/sanitary-guides/shapes.ts').replace(
    "from '../direction-photo-methods/shapes'",
    "from './trial'",
  ),
);
writeFileSync(
  path.join(dir, 'entry.ts'),
  "export { createTrialShape } from './trial';\nexport { createSanitaryShape, SANITARY_SHAPES } from './sanitary';\n",
);
const bundled = path.join(dir, 'legacy.mjs');
await build({
  entryPoints: [path.join(dir, 'entry.ts')],
  bundle: true,
  platform: 'node',
  format: 'esm',
  packages: 'external',
  outfile: bundled,
  logLevel: 'warning',
});
// three from this checkout, so both sides use the same library.
const legacy = (await import(pathToFileURL(bundled).href)) as {
  createTrialShape: (shape: string, size: readonly number[]) => Group;
  createSanitaryShape: (shape: string, size: readonly number[]) => Group;
  SANITARY_SHAPES: readonly string[];
};

const meshes = (group: Group) => {
  const out: Mesh[] = [];
  group.traverse((node) => {
    if ((node as Mesh).isMesh) out.push(node as Mesh);
  });
  return out;
};
const same = (a?: BufferAttribute | null, b?: BufferAttribute | null) =>
  (!a && !b) ||
  (!!a &&
    !!b &&
    a.itemSize === b.itemSize &&
    a.array.length === b.array.length &&
    a.array.every((v, i) => v === b.array[i]));

const sizes = new Map<BasinGuideShape, [number, number, number][]>();
for (const c of CLASSES) {
  const shape = (c.model as { shape?: string }).shape;
  if (c.category !== 'basin' || !shape) continue;
  const list = sizes.get(shape as BasinGuideShape) ?? [];
  list.push(c.sizeMm as [number, number, number], [c.sizeMm[0] * 0.8, c.sizeMm[1] * 1.1, c.sizeMm[2] * 0.9]);
  sizes.set(shape as BasinGuideShape, list);
}
let ok = 0;
const failed: string[] = [];
for (const shape of BASIN_GUIDE_SHAPES) {
  const list = sizes.get(shape);
  if (!list) {
    failed.push(`${shape}: no basin class`);
    continue;
  }
  const make = legacy.SANITARY_SHAPES.includes(shape) ? legacy.createSanitaryShape : legacy.createTrialShape;
  let good = true;
  for (const size of list) {
    const before = meshes(make(shape, size)),
      after = meshes(createBasinGuideShape(shape, size));
    const equal =
      before.length === after.length &&
      before.every((m, i) => {
        const n = after[i];
        const g = m.geometry,
          h = n.geometry;
        const ma = m.material as unknown as {
            color: { getHexString(): string };
            metalness: number;
            roughness: number;
          },
          na = n.material as unknown as typeof ma;
        return (
          same(
            g.getAttribute('position') as BufferAttribute,
            h.getAttribute('position') as BufferAttribute,
          ) &&
          same(g.getAttribute('normal') as BufferAttribute, h.getAttribute('normal') as BufferAttribute) &&
          same(g.getIndex(), h.getIndex()) &&
          ma.color.getHexString() === na.color.getHexString() &&
          ma.metalness === na.metalness &&
          ma.roughness === na.roughness
        );
      });
    if (!equal) {
      good = false;
      failed.push(`${shape} ${size.join('×')}`);
    }
  }
  if (good) ok++;
}
console.log(`${ok}/${BASIN_GUIDE_SHAPES.length} shapes equal to ${commit}'s trial code`);
if (failed.length) {
  console.log('different:', failed.join(', '));
  process.exit(1);
}
