/**
 * Step 136 (docs/limits-ideas-20261206.md 12절), no AI call: the app's side-hole fill
 * (src/lib/direction-photo/basin-hole.ts) over the saved Cloudflare N1-family answers: step 133's 71
 * (seeds 1001/1002) and step 134's 21 (seed 1003). Only the side views (left/right) are filled, as the
 * app does. Checks H1's port against tests/limits-ideas/hole-detect.ts's results, writes the filled
 * pictures and, for the new answers, compares with step 134's fill (hole-fill.mjs, the box rule).
 *
 *   npx tsx tests/limits-ideas/hole-fill-136.ts [--only dev]
 * Output: test-results/limits-ideas/hole-fill-136/<answer>.png, hole-fill-136.json
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { fillBasinHoles, findBasinHoles } from '../../src/lib/direction-photo/basin-hole';

const RUNS = 'test-results/basin-side-20261204/runs/cf';
const OUT = 'test-results/limits-ideas/hole-fill-136';
const onlyDev = process.argv.includes('--only') && process.argv[process.argv.indexOf('--only') + 1] === 'dev';
const tool = new Map<string, number>();
for (const f of ['hole-detect-tuned.json', 'hole-detect-seed1003.json'])
  for (const r of JSON.parse(readFileSync(join('test-results/limits-ideas', f), 'utf8')).rows)
    tool.set(r.answer, r.hits.length);
const answers: string[] = [];
for (const cls of readdirSync(RUNS))
  for (const set of ['other', 'rep'])
    for (const m of ['N1', 'N1R', 'N1C1', 'N1C2']) {
      const dir = join(RUNS, cls, set, m);
      if (!existsSync(dir)) continue;
      for (const f of readdirSync(dir))
        if (f.endsWith('.png')) answers.push(`${cls}/${set}/${m}/${f.slice(0, -4)}`);
    }
const rows = [];
let mismatch = 0;
for (const a of answers.sort()) {
  const isNew = a.endsWith('-1003');
  if (onlyDev && isNew) continue;
  const side = /\/(left|right)-\d+$/.test(a);
  const { data, info } = await sharp(join(RUNS, `${a}.png`))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width,
    h = info.height;
  const holes = findBasinHoles(data, w, h);
  if (tool.has(a) && tool.get(a) !== holes.length) mismatch++;
  const row: Record<string, unknown> = { answer: a, side, holes: holes.length, toolHoles: tool.get(a) };
  if (side && holes.length) {
    const out = fillBasinHoles(data, w, h, holes)!;
    let changed = 0;
    for (let i = 0; i < w * h; i++)
      if (
        out[i * 4] !== data[i * 4] ||
        out[i * 4 + 1] !== data[i * 4 + 1] ||
        out[i * 4 + 2] !== data[i * 4 + 2]
      )
        changed++;
    row.changed = changed;
    const file = join(OUT, `${a}.png`);
    mkdirSync(dirname(file), { recursive: true });
    await sharp(Buffer.from(out.buffer), { raw: { width: w, height: h, channels: 4 } })
      .png()
      .toFile(file);
    // Against step 134's box fill: changed pixels between the two, and the ring band 3–6 px outside the
    // blob's box: mean |ΔL*| between the fill and the answer's own ceramic there (lower = seam less).
    const old = join('test-results/limits-ideas/hole-fill', `${a}.png`);
    if (existsSync(old)) {
      const o = await sharp(old).removeAlpha().raw().toBuffer();
      let diff = 0;
      for (let i = 0; i < w * h; i++)
        if (o[i * 3] !== out[i * 4] || o[i * 3 + 1] !== out[i * 4 + 1] || o[i * 3 + 2] !== out[i * 4 + 2])
          diff++;
      row.vsBoxFill = diff;
    }
  }
  rows.push(row);
}
const filled = rows.filter((r) => r.changed);
console.log(`answers ${rows.length}, H1 port mismatches ${mismatch}, side answers filled ${filled.length}`);
for (const r of filled)
  console.log(r.answer, r.holes, 'changed', r.changed, 'vs box fill', r.vsBoxFill ?? '-');
const keptSame = rows.filter((r) => !r.changed).length;
console.log(`kept as received: ${keptSame}`);
writeFileSync('test-results/limits-ideas/hole-fill-136.json', JSON.stringify({ rows }, null, 1));
