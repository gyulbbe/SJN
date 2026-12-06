/**
 * Step 138 2단계 (docs/hole-trace-20261206.md 2-3절), no AI call: the new app-path answers' numbers.
 * For every received answer (test-results/hole-trace/app/<place>/raw-N.png): whether the screen's
 * candidate equals the app function's fill run here (fillBasinHoles), 1-1절's trace numbers when it
 * was filled, and every dark blob that fails exactly one H1 condition (a near miss, explainH1).
 *
 *   npx tsx tests/hole-trace/app-numbers.ts
 * Output: test-results/hole-trace/app-numbers.json
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { fillBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { explainH1 } from './miss';
import { traceOf } from './trace';

const APP = 'test-results/hole-trace/app';
type Req = { n: number; direction: string; seed: number; raw?: string; previous?: string };
const rgba = async (file: string) => sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const rgb = (b: Buffer) => {
  const out = Buffer.alloc((b.length / 4) * 3);
  for (let i = 0, j = 0; i < b.length; i += 4, j += 3) {
    out[j] = b[i];
    out[j + 1] = b[i + 1];
    out[j + 2] = b[i + 2];
  }
  return out;
};

const rows = [];
for (const place of readdirSync(APP).filter((p) => existsSync(join(APP, p, 'done.json')))) {
  const dir = join(APP, place);
  const done = JSON.parse(readFileSync(join(dir, 'done.json'), 'utf8'));
  const screens = readdirSync(dir).filter((f) => /^screen-\d+\.png$/.test(f));
  const screenRgb = await Promise.all(screens.map(async (f) => rgb((await rgba(join(dir, f))).data)));
  for (const r of (done.requests as Req[]).filter((q) => q.raw)) {
    const { data, info } = await rgba(r.raw!);
    const w = info.width,
      h = info.height;
    const fill = fillBasinHoles(data, w, h);
    const want = rgb(fill ? Buffer.from(fill.buffer) : data);
    const screen = screens.find((_, i) => screenRgb[i].equals(want));
    const near = explainH1(data, w, h, 40).filter((b) => b.fails.length === 1);
    const t = fill ? traceOf(data, fill, w, h) : undefined;
    const { largest, ...numbers } = t ?? { largest: undefined };
    void largest;
    rows.push({
      place,
      n: r.n,
      direction: r.direction,
      fix: !!r.previous,
      filled: !!fill,
      screenSameAsNode: screen ?? null,
      trace: t ? (numbers as Omit<NonNullable<typeof t>, 'largest'>) : undefined,
      near: near.map((b) => ({
        area: b.area,
        fill: b.fill,
        ring: b.ring,
        upper: b.upper,
        box: b.box,
        fails: b.fails,
      })),
    });
  }
}
for (const r of rows)
  console.log(
    `${r.place.padEnd(10)} ${r.n} ${r.fix ? 'fix' : '   '} ${r.filled ? 'FILLED' : '      '} screen=${r.screenSameAsNode ?? '—'}${r.trace ? ` C ${r.trace.changed} trace ${r.trace.tracePx}/${r.trace.traceLargest} seam ${r.trace.seam} lip ${r.trace.lip} darkRows ${r.trace.darkRows}/${r.trace.rows}` : ''}${r.near.length ? ` near: ${r.near.map((b) => `${b.fails[0]} (fill ${b.fill} ring ${b.ring} upper ${b.upper} area ${b.area})`).join('; ')}` : ''}`,
  );
writeFileSync('test-results/hole-trace/app-numbers.json', JSON.stringify(rows, null, 1));
