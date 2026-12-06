/**
 * Step 138 5단계 (docs/hole-trace-20261206.md 3-4·4절), no AI call: the free quick checks.
 *   0. variants.ts with every switch off = the app (holes and filled bytes) on all answers.
 *   1. 흔적 X (T1+T2) and Y (X+T3+T4) on the answers H1 flags: 1-1·1-3절's numbers, against now.
 *   2. 놓침 M1 (radius 80) and M2 (two thresholds 30/15): which answers each flags, against now.
 * Saved answers (the 92) tune; the new app-path answers (test-results/hole-trace/app) only check.
 *
 *   npx tsx tests/hole-trace/quick.ts
 * Output: test-results/hole-trace/quick.json, pictures in test-results/hole-trace/quick/<X|Y|M1|M2>/
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import sharp from 'sharp';
import { fillBasinHoles, findBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { allAnswers, RUNS } from './answers';
import { traceOf } from './trace';
import { detect, fillVariant, type FillOptions } from './variants';

const OUT = 'test-results/hole-trace/quick';
const APP = 'test-results/hole-trace/app';
type Answer = { name: string; file: string; set: 'saved' | 'new'; side: boolean };
const answers: Answer[] = allAnswers().map((a) => ({
  name: a,
  file: join(RUNS, `${a}.png`),
  set: 'saved',
  side: /\/(left|right)-\d+$/.test(a),
}));
for (const place of readdirSync(APP).filter((p) => existsSync(join(APP, p, 'done.json')))) {
  const done = JSON.parse(readFileSync(join(APP, place, 'done.json'), 'utf8'));
  for (const r of done.requests as { n: number; direction: string; raw?: string }[])
    if (r.raw)
      answers.push({ name: `${place}/n${r.n}`, file: r.raw, set: 'new', side: r.direction !== 'back' });
}
const CANDIDATES: Record<string, FillOptions> = {
  now: {},
  // T1 as tuned on the saved answers (tune.ts: brightNear 8, brightBelow 3) + T2.
  X: { brightNear: 8, brightBelow: 3, ringFilter: true },
  Y: { brightNear: 8, brightBelow: 3, ringFilter: true, smooth: true, grain: true },
};
const save = async (name: string, kind: string, px: Uint8ClampedArray, w: number, h: number) => {
  const file = join(OUT, kind, `${name}.png`);
  mkdirSync(dirname(file), { recursive: true });
  await sharp(Buffer.from(px.buffer, px.byteOffset, px.byteLength), {
    raw: { width: w, height: h, channels: 4 },
  })
    .png()
    .toFile(file);
};

let same = 0,
  sameFill = 0;
const trace: Record<string, unknown>[] = [];
const miss: Record<string, unknown>[] = [];
for (const a of answers) {
  const { data, info } = await sharp(a.file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width,
    h = info.height;
  const app = findBasinHoles(data, w, h);
  const mine = detect(data, w, h);
  if (JSON.stringify(app.map((b) => b.box)) === JSON.stringify(mine.map((b) => b.box))) same++;
  const appFill = fillBasinHoles(data, w, h, app);
  const myFill = fillVariant(data, w, h, mine);
  if (
    (!appFill && !myFill) ||
    (appFill && myFill && Buffer.from(appFill.buffer).equals(Buffer.from(myFill.buffer)))
  )
    sameFill++;
  const m1 = detect(data, w, h, { radius: 80 }),
    m2 = detect(data, w, h, { low: 15 });
  const boxes = (hs: typeof app) => hs.map((b) => b.box);
  miss.push({ answer: a.name, set: a.set, side: a.side, now: boxes(app), M1: boxes(m1), M2: boxes(m2) });
  for (const [kind, hs] of [
    ['M1', m1],
    ['M2', m2],
  ] as const)
    if (hs.length && !app.length) {
      const f = fillVariant(data, w, h, hs, CANDIDATES.X)!;
      await save(a.name, kind, f, w, h);
    }
  if (!app.length) continue;
  const row: Record<string, unknown> = { answer: a.name, set: a.set, side: a.side };
  for (const [kind, o] of Object.entries(CANDIDATES)) {
    const f = fillVariant(data, w, h, app, o)!;
    const { largest, ...t } = traceOf(data, f, w, h);
    void largest;
    row[kind] = t;
    await save(a.name, kind, f, w, h);
  }
  trace.push(row);
}
console.log(`answers ${answers.length}: holes same as the app ${same}, fill bytes same ${sameFill}`);
type T = {
  changed: number;
  tracePx: number;
  traceLargest: number;
  seam: number;
  lip: number;
  darkRows: number;
  rows: number;
};
for (const r of trace) {
  const line = (k: string) => {
    const t = r[k] as T;
    return `${k} C ${t.changed} tr ${t.tracePx}/${t.traceLargest} seam ${t.seam} lip ${t.lip} dark ${t.darkRows}/${t.rows}`;
  };
  console.log(`${String(r.answer).padEnd(30)} ${r.set} | ${line('now')} | ${line('X')} | ${line('Y')}`);
}
for (const r of miss) {
  const k = (v: unknown) => JSON.stringify(v);
  if (k(r.now) !== k(r.M1) || k(r.now) !== k(r.M2))
    console.log(
      `miss ${String(r.answer).padEnd(30)} ${r.set} ${r.side ? 'side' : 'back'} now ${k(r.now)} M1 ${k(r.M1)} M2 ${k(r.M2)}`,
    );
}
writeFileSync('test-results/hole-trace/quick.json', JSON.stringify({ same, sameFill, trace, miss }, null, 1));
