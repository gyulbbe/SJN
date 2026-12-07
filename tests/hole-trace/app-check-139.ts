/**
 * Step 139 byte check, no AI call. On the saved 92 + the new app-path 37 answers:
 *   1. the app function (radius 80 since step 139) = the test tool (`variants.ts` detect radius 80 +
 *      fillVariant with today's fill, no X)
 *   2. answers neither H1 (radius 40) nor M1 (radius 80) finds a hole in: kept as received, as on main
 *      f8288ef (a copy of f8288ef's file at test-results/hole-trace/basin-hole-f8288ef.ts)
 *   npx tsx tests/hole-trace/app-check-139.ts
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { fillBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { allAnswers, RUNS } from './answers';
import { detect, fillVariant } from './variants';

const OLD = '../../test-results/hole-trace/basin-hole-f8288ef';
const old = (await import(OLD)) as typeof import('../../src/lib/direction-photo/basin-hole');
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
  neither = 0,
  neitherSame = 0;
const changed: string[] = [];
for (const [name, file] of files) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width,
    h = info.height;
  const app = fillBasinHoles(data, w, h);
  const holes = detect(data, w, h, { radius: 80 });
  const tool = holes.length ? fillVariant(data, w, h, holes, {}) : undefined;
  if (same(app, tool)) appTool++;
  else console.log('app ≠ tool', name);
  const before = old.fillBasinHoles(data, w, h);
  if (!old.findBasinHoles(data, w, h).length && !holes.length) {
    neither++;
    if (!before && !app) neitherSame++;
  } else if (!same(before, app)) changed.push(name);
}
console.log(JSON.stringify({ answers: files.length, appTool, neither, neitherSame, changed }));
