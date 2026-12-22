/**
 * Step 179 (docs/basin-band-20261223.md 4.1절), no AI call: how much 'b1' changes a pasted ceramic where the app
 * already pasted it (`kept`: its owner by the unmoved boxes, nothing in front), app against refined-s179b1.
 * Per picture: the changed share, the signed change (mean of R, G, B) median and the largest channel change, and
 * the mean distance to the render's own pixels (moved by the shift) before and after.
 *   npx tsx tests/basin-band/whole-179.ts      Output: test-results/basin-band/whole.json
 */
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  projectCapture,
  projectMask,
  shiftMask,
  type Pixels,
  type RegionMask,
} from '../../src/lib/ai-export/color';
import { CERAMIC_KINDS, fixtureMask } from '../../src/lib/ai-export/fixture-light';
import type { FluxFixture } from '../../src/lib/ai-export/scene-contract';

const rgba = async (f: string): Promise<Pixels> => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const gray = async (f: string) => new Uint8Array(await sharp(f).extractChannel(0).raw().toBuffer());
const json = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0);
type Row = Record<
  'dx' | 'dy' | 'n' | 'changed' | 'median' | 'most' | 'before' | 'after' | 'closer' | 'farther',
  number
> & { id: string };
const rows: Row[] = [];
for (const day of readdirSync('test-results').filter((d) => d.startsWith('hose-3d-')))
  for (const rev of ['app', 'cf']) {
    const root = join('test-results', day, rev);
    const app = existsSync(join(root, 'refined-s178default')) ? 's178default' : 's179main';
    if (!existsSync(join(root, 'refined-s179b1'))) continue;
    const summary = json(join(root, '..', `refine-${rev}-${app}.json`));
    for (const [name, v] of Object.entries<{ metal?: number[] }>(summary)) {
      if (!v.metal?.length) continue;
      const id = name.split('/')[1];
      const a = await rgba(join(root, `refined-${app}`, `${id}.png`)),
        b = await rgba(join(root, 'refined-s179b1', `${id}.png`));
      const { width: w, height: h } = a;
      if (Buffer.from(a.data).equals(Buffer.from(b.data))) continue;
      const dir = join(root, 'scenes', id.replace(/-\d+$/, ''));
      const { dx, dy } = json(join(root, `refined-${app}-faces`, `${id}.json`)).frame;
      const { layout } = json(join(dir, 'layout.json'));
      const fixtures: FluxFixture[] = json(join(dir, 'grounding.json')).scene.fixtures;
      const mask: RegionMask = {
        ...json(join(dir, 'regions.json')),
        data: await gray(join(dir, 'mask.png')),
      };
      const own = fixtureMask(shiftMask(projectMask(mask, layout, { width: w, height: h }), dx, dy), fixtures)
        .mask.data;
      const chosen = fixtures
        .map((f, index) => ({ f, index }))
        .filter(({ f }) => f.box && CERAMIC_KINDS.includes(f.kind));
      const render = projectCapture(await rgba(join(dir, 'capture.png')), layout, a).data;
      const shower = fixtures.filter((f) => f.kind === 'shower' && f.box);
      const signed: number[] = [];
      let n = 0,
        changed = 0,
        most = 0,
        before = 0,
        after = 0,
        closer = 0,
        farther = 0;
      for (let i = 0; i < w * h; i++) {
        if (!own[i] || !v.metal.includes(chosen[own[i] - 1].index)) continue;
        const x = i % w,
          y = (i / w) | 0;
        if (x < dx || y < dy || x - dx >= w || y - dy >= h) continue;
        // The showers' boxes are left out: the hose step changes pixels there on its own.
        if (
          shower.some(
            ({ box }) =>
              x >= box![0] * w + dx - 9 &&
              x <= box![2] * w + dx + 9 &&
              y >= box![1] * h + dy - 9 &&
              y <= box![3] * h + dy + 9,
          )
        )
          continue;
        const j = ((y - dy) * w + x - dx) * 4,
          k = i * 4;
        n++;
        let s = 0,
          p = 0,
          q = 0,
          m = 0;
        for (let c = 0; c < 3; c++) {
          s += (b.data[k + c] - a.data[k + c]) / 3;
          m = Math.max(m, Math.abs(b.data[k + c] - a.data[k + c]));
          p += Math.abs(a.data[k + c] - render[j + c]) / 3;
          q += Math.abs(b.data[k + c] - render[j + c]) / 3;
        }
        before += p;
        after += q;
        if (!m) continue;
        changed++;
        signed.push(s);
        most = Math.max(most, m);
        if (q < p) closer++;
        else if (q > p) farther++;
      }
      rows.push({
        id,
        dx,
        dy,
        n,
        changed,
        median: +median(signed).toFixed(2),
        most,
        before: +(before / Math.max(1, n)).toFixed(2),
        after: +(after / Math.max(1, n)).toFixed(2),
        closer,
        farther,
      });
    }
  }
writeFileSync('test-results/basin-band/whole.json', JSON.stringify(rows, null, 1));
const whole = rows.filter((r) => r.changed > r.n / 2);
const sum = (k: 'n' | 'changed' | 'closer' | 'farther', a = rows) => a.reduce((s, r) => s + r[k], 0);
console.log('pictures', rows.length, 'kept px', sum('n'), 'changed', sum('changed'));
console.log(
  'over half changed',
  whole.length,
  'median of medians',
  median(whole.map((r) => Math.abs(r.median))),
);
console.log('closer px', sum('closer'), 'farther px', sum('farther'));
console.log(
  'whole: nearer',
  whole.filter((r) => r.after < r.before).length,
  'farther',
  whole.filter((r) => r.after > r.before).length,
  'mean distance',
  median(whole.map((r) => r.before)),
  median(whole.map((r) => r.after)),
);
console.log('largest', [...rows].sort((p, q) => q.most - p.most).slice(0, 6));
console.log('largest median', [...whole].sort((p, q) => Math.abs(q.median) - Math.abs(p.median)).slice(0, 5));
console.log(rows.filter((r) => /grey-back-u30-179179|set-black-back-toilet-158158/.test(r.id)));
