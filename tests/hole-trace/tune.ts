/**
 * Step 138 4절, no AI call: T1's lip pick-up tuned on the saved answers only (the new ones untouched):
 * brightNear (steps from the blob) × brightBelow (luma above the band), with T2, on the 15 saved
 * answers H1 fills. Prints 1-1·1-3절's numbers per setting.
 *   npx tsx tests/hole-trace/tune.ts
 */
import sharp from 'sharp';
import { join } from 'node:path';
import { findBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { allAnswers, RUNS } from './answers';
import { traceOf } from './trace';
import { fillVariant } from './variants';

const pics = [];
for (const a of allAnswers()) {
  const { data, info } = await sharp(join(RUNS, `${a}.png`))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const holes = findBasinHoles(data, info.width, info.height);
  if (holes.length) pics.push({ a, data, w: info.width, h: info.height, holes });
}
for (const near of (process.env.NEAR ?? '0,6,8').split(',').map(Number))
  for (const below of (process.env.BELOW ?? '6,3').split(',').map(Number)) {
    let lipOk = 0,
      trOk = 0,
      darkOk = 0,
      worst = 0;
    const lips: number[] = [];
    for (const p of pics) {
      const now = traceOf(p.data, fillVariant(p.data, p.w, p.h, p.holes)!, p.w, p.h);
      const t = traceOf(
        p.data,
        fillVariant(p.data, p.w, p.h, p.holes, { brightNear: near, brightBelow: below, ringFilter: true })!,
        p.w,
        p.h,
      );
      lips.push(t.lip);
      if (t.lip <= 5) lipOk++;
      if (t.traceLargest <= 3) trOk++;
      if (t.darkRows <= 1) darkOk++;
      worst = Math.max(worst, t.changed / now.changed);
    }
    console.log(
      `near ${near} below ${below}: lip≤5 ${lipOk}/${pics.length} largest≤3 ${trOk} dark≤1 ${darkOk} changed× max ${worst.toFixed(2)} lips ${lips.join(',')}`,
    );
  }
