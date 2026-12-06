// Step 134 (docs/limits-ideas-20261206.md 9절), no AI call: the app's re-refine of the 105 saved answers
// against the step-133 tool pictures.
//   off134 (both off)  = m133 (main)            file bytes
//   f134 (F9 only)     = f133                   file bytes
//   p134 (pst only)    = m133-pst134            pixels (the tool writes RGB, the app RGBA)
//                      ≈ k1128-pst              pixels, differences counted (o126 came before K1)
//   d134 (app default) : F9 places vs f133: changed pixels and whether they are on the outline's
//                        bottom boundary rows (d134-outline); other places = p134 (pixels)
//   node tests/limits-ideas/check-134.mjs
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { TREES } from './trees.mjs';

const rgb = async (file) => sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
const same = (a, b) => readFileSync(a).equals(readFileSync(b));
async function pixelDiff(a, b) {
  const [A, B] = [await rgb(a), await rgb(b)];
  const out = [];
  for (let i = 0; i < A.info.width * A.info.height; i++)
    if (
      A.data[i * 3] !== B.data[i * 3] ||
      A.data[i * 3 + 1] !== B.data[i * 3 + 1] ||
      A.data[i * 3 + 2] !== B.data[i * 3 + 2]
    )
      out.push(i);
  return { width: A.info.width, out };
}
const result = {
  off: { same: 0, diff: [] },
  f9: { same: 0, diff: [] },
  pst: { same: 0, diff: [] },
  pstOld: { same: 0, diff: [] },
  def: { f9: [], other: { same: 0, diff: [] } },
};
let n = 0;
for (const root of TREES) {
  const tree = root.split('test-results')[1].replace(/\\/g, '/');
  const dir = (s) => join(root, `refined-${s}`);
  for (const file of readdirSync(dir('m133')).filter((f) => f.endsWith('.png'))) {
    n++;
    const id = `${tree}/${file}`;
    const at = (s) => join(dir(s), file);
    for (const s of ['off134', 'f134', 'p134', 'd134'])
      if (!existsSync(at(s))) throw new Error(`missing ${s} ${id}`);
    if (same(at('off134'), at('m133'))) result.off.same++;
    else result.off.diff.push(id);
    if (same(at('f134'), at('f133'))) result.f9.same++;
    else result.f9.diff.push(id);
    const p = await pixelDiff(at('p134'), at('m133-pst134'));
    if (!p.out.length) result.pst.same++;
    else result.pst.diff.push({ id, px: p.out.length });
    const q = await pixelDiff(at('p134'), at('k1128-pst'));
    if (!q.out.length) result.pstOld.same++;
    else result.pstOld.diff.push({ id, px: q.out.length });
    const f9 = !same(at('f133'), at('m133'));
    if (f9) {
      const d = await pixelDiff(at('d134'), at('f133'));
      const ol = await sharp(join(dir('d134-outline'), file))
        .extractChannel(0)
        .raw()
        .toBuffer();
      const w = d.width;
      const bottom = (i) =>
        (ol[i] === 255 && i + w < ol.length && ol[i + w] !== 255) ||
        (ol[i] !== 255 && i - w >= 0 && ol[i - w] === 255);
      result.def.f9.push({ id, px: d.out.length, onBottomRows: d.out.filter(bottom).length });
    } else {
      const d = await pixelDiff(at('d134'), at('p134'));
      if (!d.out.length) result.def.other.same++;
      else result.def.other.diff.push({ id, px: d.out.length });
    }
  }
}
console.log(`answers ${n}`);
console.log(`both off = m133: ${result.off.same}/${n}`, result.off.diff);
console.log(`F9 only = f133: ${result.f9.same}/${n}`, result.f9.diff);
console.log(`pst only = m133-pst134 (pixels): ${result.pst.same}/${n}`, result.pst.diff);
console.log(`pst only = k1128-pst (pixels): ${result.pstOld.same}/${n}`, result.pstOld.diff);
console.log(`default, F9 places vs f133:`, result.def.f9);
console.log(
  `default, other places = pst only (pixels): ${result.def.other.same}/${n - result.def.f9.length}`,
  result.def.other.diff,
);
writeFileSync('test-results/limits-ideas/check-134.json', JSON.stringify({ n, ...result }, null, 1));
