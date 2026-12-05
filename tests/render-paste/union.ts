/**
 * Open issue 2-d, step 125 (docs/render-paste-20261205.md 6절): is E12 (E1 and E2 together) the union of
 * what E1 and E2 change, one not undoing the other? On the 19 answers C2 puts back, the pixels each run
 * changes against today's (`refined-r122`):
 * - union: changed by E1 or by E2; e12: changed by E12;
 * - added: E12 changes, neither E1 nor E2 does; lost: E1 or E2 changes, E12 leaves as today's;
 * - edge: E1's pixels outside the basin (its filled band), and how many of them E12 fills too.
 *
 *   npx tsx tests/render-paste/union.ts [e1] [e2] [e12]   (defaults pe1 pe2 pe12)
 * Output: test-results/render-paste/union.json and a table on stdout.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { RESHAPED } from './cause';

const [e1 = 'pe1', e2 = 'pe2', e12 = 'pe12'] = process.argv.slice(2);
const TR = join(ROOT as string, 'test-results');
const read = async (tree: string, suffix: string, id: string) =>
  new Uint8Array(
    await sharp(join(TR, tree, `refined-${suffix}`, `${id}.png`))
      .removeAlpha()
      .raw()
      .toBuffer(),
  );
const changed = (a: Uint8Array, b: Uint8Array) => {
  const out = new Uint8Array(a.length / 3);
  for (let i = 0; i < out.length; i++)
    out[i] = +(a[i * 3] !== b[i * 3] || a[i * 3 + 1] !== b[i * 3 + 1] || a[i * 3 + 2] !== b[i * 3 + 2]);
  return out;
};
const rows = [];
for (const [p, [tree, id]] of RESHAPED.entries()) {
  const now = await read(tree, 'r122', id);
  const [c1, c2, c12] = await Promise.all(
    [e1, e2, e12].map(async (s) => changed(now, await read(tree, s, id))),
  );
  const r = {
    place: `p${String(p + 1).padStart(2, '0')}`,
    tree,
    id,
    union: 0,
    e12: 0,
    added: 0,
    lost: 0,
    edge: 0,
    edgeFilled: 0,
  };
  for (let i = 0; i < c12.length; i++) {
    const u = c1[i] || c2[i];
    r.union += u;
    r.e12 += c12[i];
    if (c12[i] && !u) r.added++;
    if (u && !c12[i]) r.lost++;
    // E1's band: what E1 changes where E2 does not (E2 changes the basin only).
    if (c1[i] && !c2[i]) {
      r.edge++;
      r.edgeFilled += c12[i];
    }
  }
  rows.push(r);
}
mkdirSync(join(TR, 'render-paste'), { recursive: true });
writeFileSync(join(TR, 'render-paste', 'union.json'), JSON.stringify(rows, null, 1));
for (const r of rows)
  console.log(
    `${r.place} ${(r.tree.split('/')[0].slice(0, 12) + ' ' + r.id).padEnd(46)} union ${r.union} e12 ${r.e12} added ${r.added} lost ${r.lost} edge ${r.edgeFilled}/${r.edge}`,
  );
