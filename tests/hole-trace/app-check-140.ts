/**
 * Step 140 byte check, no AI call. On the saved 92 + the new app-path 37 answers:
 *   1. the app function = the test tool (`variants.ts` detect radius 80 + fillVariant X + G2)
 *   2. answers with no hole: kept as received, as on main 2938ddb (a copy of 2938ddb's file at
 *      test-results/hole-trace/basin-hole-2938ddb.ts)
 *   3. the filled answers' trace numbers (lip, largest trace) and B12 rep's rim-band count equal 9-3절's
 *      X+G2 (test-results/hole-trace/guard.json)
 *   npx tsx tests/hole-trace/app-check-140.ts
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { fillBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { allAnswers, RUNS } from './answers';
import { XG2 } from './guard';
import { traceOf } from './trace';
import { detect, fillVariant } from './variants';

const OLD = '../../test-results/hole-trace/basin-hole-2938ddb';
const old = (await import(OLD)) as typeof import('../../src/lib/direction-photo/basin-hole');
const guard = JSON.parse(readFileSync('test-results/hole-trace/guard.json', 'utf8')) as {
  rows: { answer: string; XG2: { lip: number; traceLargest: number; changed: number } }[];
};
const APP = 'test-results/hole-trace/app';
const files: [string, string][] = allAnswers().map((a) => [a, join(RUNS, `${a}.png`)]);
for (const place of readdirSync(APP).filter((p) => existsSync(join(APP, p, 'done.json'))))
  for (const r of JSON.parse(readFileSync(join(APP, place, 'done.json'), 'utf8')).requests as {
    n: number;
    raw?: string;
  }[])
    if (r.raw) files.push([`${place}/n${r.n}`, r.raw]);
const same = (a?: ArrayLike<number>, b?: ArrayLike<number>) =>
  a === b || (!!a && !!b && a.length === b.length && Array.from(a).every((v, i) => v === b[i]));
let appTool = 0,
  noHole = 0,
  noHoleSame = 0,
  filled = 0,
  numbersSame = 0,
  sides = 0;
const differ: string[] = [];
for (const [name, file] of files) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width,
    h = info.height;
  const app = fillBasinHoles(data, w, h);
  const holes = detect(data, w, h, { radius: 80 });
  const tool = holes.length ? fillVariant(data, w, h, holes, XG2) : undefined;
  if (same(app, tool)) appTool++;
  else console.log('app ≠ tool', name);
  if (!holes.length) {
    noHole++;
    if (!app && !old.fillBasinHoles(data, w, h)) noHoleSame++;
    continue;
  }
  filled++;
  const row = guard.rows.find((r) => r.answer === name);
  if (!row) continue; // backs: the app does not fill them (fillsBasinHoles), guard.ts measured sides only
  sides++;
  const t = traceOf(data, app!, w, h);
  if (t.lip === row.XG2.lip && t.traceLargest === row.XG2.traceLargest && t.changed === row.XG2.changed)
    numbersSame++;
  else differ.push(`${name} lip ${t.lip}/${row.XG2.lip} tr ${t.traceLargest}/${row.XG2.traceLargest}`);
}
console.log(
  JSON.stringify({ answers: files.length, appTool, noHole, noHoleSame, filled, sides, numbersSame, differ }),
);
