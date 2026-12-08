/**
 * Step 146 (docs/hose-3d-20261208.md 1절), no AI call: how far each standard shower's hose stands off its
 * wall, from the app's own template model (templates.ts createTemplateModel, the scenes' default sizes):
 * the hose tube's distance from the wall plane (the model box's back face), min / median / max, and its
 * radius, in mm; the same for the handset and rail.
 *   npx tsx tests/hose-3d/standoff.ts
 * Output: test-results/hose-3d-20261208/standoff.json
 */
import { writeFileSync } from 'node:fs';
import { Box3, Mesh, Vector3 } from 'three';
import { createTemplateModel } from '../../src/lib/reconstruction/templates';

const SIZE = {
  'hand-spray': { widthMm: 180, heightMm: 450, depthMm: 120 },
  'handheld-rail': { widthMm: 250, heightMm: 1000, depthMm: 250 },
  'overhead-set': { widthMm: 350, heightMm: 1300, depthMm: 500 },
  'handheld-wall': { widthMm: 350, heightMm: 1100, depthMm: 150 },
} as const;
const out: Record<string, unknown> = {};
for (const [variant, size] of Object.entries(SIZE)) {
  const model = createTemplateModel({
    kind: 'shower',
    version: 2,
    color: '#c8ccd0',
    ...size,
    showerVariant: variant as keyof typeof SIZE,
  });
  model.updateMatrixWorld(true);
  const all = new Box3().setFromObject(model, true);
  const back = all.min.z;
  const parts: Record<string, { min: number; median: number; max: number; meshes: number }> = {};
  model.traverse((node) => {
    if (!(node instanceof Mesh) || !node.userData.showerPart) return;
    const part = node.userData.showerPart as string;
    const pos = node.geometry.getAttribute('position');
    const zs: number[] = [];
    const v = new Vector3();
    for (let i = 0; i < pos.count; i++)
      zs.push(v.fromBufferAttribute(pos, i).applyMatrix4(node.matrixWorld).z - back);
    zs.sort((a, b) => a - b);
    const prev = parts[part];
    const now = { min: zs[0], median: zs[zs.length >> 1], max: zs[zs.length - 1], meshes: 1 };
    parts[part] = prev
      ? {
          min: Math.min(prev.min, now.min),
          median: now.median,
          max: Math.max(prev.max, now.max),
          meshes: prev.meshes + 1,
        }
      : now;
  });
  // Tube radius of the hose: TubeGeometry parameters.
  let radius: number | undefined;
  model.traverse((node) => {
    if (node instanceof Mesh && node.userData.showerPart === 'hose')
      radius = (node.geometry as { parameters?: { radius?: number } }).parameters?.radius;
  });
  out[variant] = {
    box: all
      .getSize(new Vector3())
      .toArray()
      .map((n) => +n.toFixed(1)),
    hoseRadiusMm: radius && +radius.toFixed(2),
    parts: Object.fromEntries(
      Object.entries(parts).map(([k, p]) => [
        k,
        { min: +p.min.toFixed(1), median: +p.median.toFixed(1), max: +p.max.toFixed(1), meshes: p.meshes },
      ]),
    ),
  };
}
console.log(JSON.stringify(out, null, 1));
writeFileSync('test-results/hose-3d-20261208/standoff.json', JSON.stringify(out, null, 1));
