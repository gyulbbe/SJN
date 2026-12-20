/**
 * Step 173 (docs/carried-hose-20261220.md 2절), no AI call: a candidate's finished pictures against the app's,
 * per picture: changed px (any channel), changed px within the render's fixtures + 3 px (chessboard, on the
 * answer's grid moved by the shift; must be 0), changed px outside every cut-out crop + 8 px (must be 0) and
 * changed px within a shower's box + 8 px (when 0 the hose numbers are the app's).
 *   npx tsx tests/carried-hose/compare.ts --cand refined-s173thin [--app refined-s172default] [--trees ...]
 *     [--json out.json]
 */
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { FIXTURE_REGION } from '../../src/lib/ai-export/color';
import { outlineCrops } from '../../src/lib/ai-export/fixture-outline';
import { grow, inputs, rgba, TREES } from './pieces';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const cand = arg('cand', '');
const appArg = arg('app', '');
const only = arg('trees', '').split(',').filter(Boolean);
const rows: Record<string, { changed: number; inFixture: number; outsideCrops: number; inShower: number }> =
  {};
const total = { pictures: 0, changedPictures: 0, changed: 0, inFixture: 0, outsideCrops: 0, inShower: 0 };
for (const [name, tree, appFinished] of TREES) {
  if (only.length ? !only.includes(name) : name.startsWith('eo-')) continue;
  const root = join('test-results', ...tree.split('/'));
  const app = appArg || appFinished;
  if (!existsSync(join(root, cand))) continue;
  for (const file of readdirSync(join(root, cand)).filter((f) => f.endsWith('.png'))) {
    if (!existsSync(join(root, app, file))) continue;
    const a = await rgba(join(root, app, file));
    const c = await rgba(join(root, cand, file));
    total.pictures++;
    const { width, height } = a;
    const diff = new Uint8Array(width * height);
    let changed = 0;
    for (let i = 0; i < width * height; i++)
      for (let k = 0; k < 4; k++)
        if (a.data[i * 4 + k] !== c.data[i * 4 + k]) {
          diff[i] = 1;
          changed++;
          break;
        }
    if (!changed) continue;
    const inp = await inputs(root, file);
    const fixtures = inp.renderMask
      ? grow(
          Uint8Array.from(inp.renderMask.data, (v) => (v === FIXTURE_REGION ? 1 : 0)),
          width,
          height,
          3,
        )
      : new Uint8Array(width * height);
    const crops = new Uint8Array(width * height);
    for (const crop of outlineCrops(inp.fixtures, inp.raw))
      for (let y = Math.max(0, crop.top - 8); y < Math.min(height, crop.top + crop.height + 8); y++)
        for (let x = Math.max(0, crop.left - 8); x < Math.min(width, crop.left + crop.width + 8); x++)
          crops[y * width + x] = 1;
    const shower = new Uint8Array(width * height);
    for (const f of inp.fixtures)
      if (f.kind === 'shower' && f.box) {
        const x0 = Math.floor(f.box[0] * width) - 8 + inp.frame.dx,
          x1 = Math.ceil(f.box[2] * width) + 8 + inp.frame.dx,
          y0 = Math.floor(f.box[1] * height) - 8 + inp.frame.dy,
          y1 = Math.ceil(f.box[3] * height) + 8 + inp.frame.dy;
        for (let y = Math.max(0, y0); y < Math.min(height, y1); y++)
          for (let x = Math.max(0, x0); x < Math.min(width, x1); x++) shower[y * width + x] = 1;
      }
    const row = { changed, inFixture: 0, outsideCrops: 0, inShower: 0 };
    for (let i = 0; i < width * height; i++) {
      if (!diff[i]) continue;
      if (fixtures[i]) row.inFixture++;
      if (!crops[i]) row.outsideCrops++;
      if (shower[i]) row.inShower++;
    }
    rows[`${name}/${file.slice(0, -4)}`] = row;
    total.changedPictures++;
    total.changed += row.changed;
    total.inFixture += row.inFixture;
    total.outsideCrops += row.outsideCrops;
    total.inShower += row.inShower;
    console.log(name, file.slice(0, -4), JSON.stringify(row));
  }
}
console.log(JSON.stringify(total));
const out = arg('json', '');
if (out) writeFileSync(out, JSON.stringify({ total, rows }, null, 1));
