/**
 * Step 173 (docs/carried-hose-20261220.md), no AI call: the rows of blind sheet 20 — per picture where the
 * candidate differs from the app, the changed box's centre and the render fixture's edge pixel nearest to it
 * (both on the answer's grid), for tests/carried-hose/sheet.py.
 *   npx tsx tests/carried-hose/rows.ts --cand refined-s173carried2 [--trees ...] --out rows.json
 */
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIXTURE_REGION } from '../../src/lib/ai-export/color';
import { inputs, rgba, TREES } from './pieces';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const cand = arg('cand', '');
const only = arg('trees', '').split(',').filter(Boolean);
const rows: {
  tree: string;
  root: string;
  app: string;
  cand: string;
  file: string;
  changed: number;
  centre: [number, number];
  edge: [number, number];
  layout: { scale: number; x: number; y: number };
}[] = [];
for (const [name, tree, app] of TREES) {
  if (only.length ? !only.includes(name) : name.startsWith('eo-')) continue;
  const root = join('test-results', ...tree.split('/'));
  if (!existsSync(join(root, cand))) continue;
  for (const file of readdirSync(join(root, cand)).filter((f) => f.endsWith('.png'))) {
    if (!existsSync(join(root, app, file))) continue;
    const [a, c] = await Promise.all([rgba(join(root, app, file)), rgba(join(root, cand, file))]);
    const { width, height } = a;
    let changed = 0,
      sx = 0,
      sy = 0;
    for (let i = 0; i < width * height; i++)
      for (let k = 0; k < 4; k++)
        if (a.data[i * 4 + k] !== c.data[i * 4 + k]) {
          changed++;
          sx += i % width;
          sy += Math.floor(i / width);
          break;
        }
    if (!changed) continue;
    const centre: [number, number] = [Math.round(sx / changed), Math.round(sy / changed)];
    const inp = await inputs(root, file);
    let best = Infinity,
      edge: [number, number] = centre;
    const m = inp.renderMask!.data;
    for (let y = 1; y < height - 1; y++)
      for (let x = 1; x < width - 1; x++) {
        const i = y * width + x;
        if (m[i] !== FIXTURE_REGION) continue;
        if (
          m[i - 1] === FIXTURE_REGION &&
          m[i + 1] === FIXTURE_REGION &&
          m[i - width] === FIXTURE_REGION &&
          m[i + width] === FIXTURE_REGION
        )
          continue;
        const d = (x - centre[0]) ** 2 + (y - centre[1]) ** 2;
        if (d < best) {
          best = d;
          edge = [x, y];
        }
      }
    rows.push({ tree: name, root, app, cand, file, changed, centre, edge, layout: inp.layout });
  }
}
writeFileSync(arg('out', 'rows.json'), JSON.stringify(rows, null, 1));
console.log(rows.map((r) => `${r.tree} ${r.file} ${r.changed} ${r.centre} ${r.edge}`).join('\n'));
