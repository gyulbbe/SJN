/**
 * Step 141 5절 7d-F1+D1 (docs/remain-ideas-20261207.md 3-3), no AI call: back views filled by today's
 * fill (M1 + X + G2, `fillBasinHoles`) only when the shape's table entry says the product has no overflow
 * hole seen from the back. Entries here come from step-138's records (supervisor `back/` check: B19·B20
 * have one; K2 photo point: B22 has one, B23 none) — the real table is written by a person per shape.
 * Over the saved back answers and the app-path new ones: which are filled, and the others' bytes.
 *   npx tsx tests/remain-ideas/back-fill.ts
 * Output: test-results/remain-ideas/back-fill.json, filled pictures test-results/remain-ideas/back-fill/
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { fillBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { allAnswers, RUNS } from '../hole-trace/answers';

export const OVERFLOW_FROM_BACK: Record<string, boolean> = { B19: true, B20: true, B22: true, B23: false };
const APP = 'test-results/hole-trace/app';
const files: [string, string][] = allAnswers()
  .filter((a) => /\/back-\d+$/.test(a))
  .map((a) => [a, join(RUNS, `${a}.png`)]);
for (const p of readdirSync(APP).filter((p) => existsSync(join(APP, p, 'done.json'))))
  for (const r of JSON.parse(readFileSync(join(APP, p, 'done.json'), 'utf8')).requests as {
    n: number;
    direction: string;
    raw?: string;
  }[])
    if (r.raw && r.direction === 'back') files.push([`${p}/n${r.n}`, r.raw]);
mkdirSync('test-results/remain-ideas/back-fill', { recursive: true });
const rows = [];
for (const [name, file] of files) {
  const shape = name.match(/^B\d+/)![0];
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const fill = fillBasinHoles(data, info.width, info.height);
  const changed = fill
    ? [...Array(info.width * info.height).keys()].filter((i) =>
        [0, 1, 2].some((c) => fill[i * 4 + c] !== data[i * 4 + c]),
      ).length
    : 0;
  const allowed = OVERFLOW_FROM_BACK[shape] === false;
  const used = allowed && changed > 0;
  if (used)
    await sharp(Buffer.from(fill!), { raw: { width: info.width, height: info.height, channels: 4 } })
      .png()
      .toFile(`test-results/remain-ideas/back-fill/${name.replace(/\//g, '_')}.png`);
  rows.push({ name, shape, table: OVERFLOW_FROM_BACK[shape] ?? null, holePixels: changed, filled: used });
  console.log(
    `${name.padEnd(28)} ${shape} 넘침표 ${OVERFLOW_FROM_BACK[shape]} 메우기가 바꿀 픽셀 ${changed} → ${used ? '메움' : '그대로(바이트 같음)'}`,
  );
}
const filled = rows.filter((r) => r.filled).length;
console.log(`뒤 ${rows.length}장: 메움 ${filled}, 바이트 같음 ${rows.length - filled}`);
writeFileSync('test-results/remain-ideas/back-fill.json', JSON.stringify(rows, null, 1));
