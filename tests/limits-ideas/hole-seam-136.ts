/**
 * Step 136 (docs/limits-ideas-20261206.md 12절), no AI call: the seam each fill leaves. For the box fill
 * of step 134 (hole-fill.mjs) and the app's widened fill (hole-fill-136.ts), on the pixels each changed:
 * the mean |ΔL*| across the changed area's edge (a changed pixel and its 4-way unchanged neighbour), and
 * how many pixels changed. Lower ΔL* = a fainter outline.
 *   npx tsx tests/limits-ideas/hole-seam-136.ts
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const RUNS = 'test-results/basin-side-20261204/runs/cf';
const L = (r: number, g: number, b: number) => {
  const lin = (v: number) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const Y = 0.2126 * lin(r) + 0.7152 * lin(g) + 0.0722 * lin(b);
  return Y > 216 / 24389 ? 116 * Math.cbrt(Y) - 16 : (24389 / 27) * Y;
};
const rgb = async (f: string) => sharp(f).removeAlpha().raw().toBuffer({ resolveWithObject: true });
async function seam(answer: string, filled: string) {
  const a = await rgb(join(RUNS, `${answer}.png`));
  const b = (await rgb(filled)).data;
  const w = a.info.width,
    h = a.info.height,
    d = a.data;
  const ch = new Uint8Array(w * h);
  let changed = 0;
  for (let i = 0; i < w * h; i++)
    if (d[i * 3] !== b[i * 3] || d[i * 3 + 1] !== b[i * 3 + 1] || d[i * 3 + 2] !== b[i * 3 + 2]) {
      ch[i] = 1;
      changed++;
    }
  let sum = 0,
    pairs = 0;
  for (let i = 0; i < w * h; i++) {
    if (!ch[i]) continue;
    const x = i % w;
    for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
      if (j < 0 || j >= w * h || ch[j]) continue;
      sum += Math.abs(L(b[i * 3], b[i * 3 + 1], b[i * 3 + 2]) - L(b[j * 3], b[j * 3 + 1], b[j * 3 + 2]));
      pairs++;
    }
  }
  return { changed, seam: +(sum / Math.max(1, pairs)).toFixed(2) };
}
const rows = JSON.parse(readFileSync('test-results/limits-ideas/hole-fill-136.json', 'utf8')).rows.filter(
  (r: { changed?: number }) => r.changed,
);
const out = [];
for (const r of rows) {
  const box = join('test-results/limits-ideas/hole-fill', `${r.answer}.png`);
  const wide = join('test-results/limits-ideas/hole-fill-136', `${r.answer}.png`);
  const row = {
    answer: r.answer,
    set: r.answer.endsWith('-1003') ? 'check (134)' : 'dev (133)',
    box: existsSync(box) ? await seam(r.answer, box) : undefined,
    wide: await seam(r.answer, wide),
  };
  out.push(row);
  console.log(row.set, row.answer, 'box', JSON.stringify(row.box), 'wide', JSON.stringify(row.wide));
}
writeFileSync('test-results/limits-ideas/hole-seam-136.json', JSON.stringify(out, null, 1));
