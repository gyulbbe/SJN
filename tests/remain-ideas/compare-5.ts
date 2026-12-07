/**
 * Step 141 5절, no AI call: the 4-a / 4-d quick checks (4a-B1, 4d-A1) against today's app on the same
 * 4 scenes × 2 seeds, from measure-raw.ts's files (measure-now8.json, measure-b1.json, measure-a1.json).
 * Per answer: does any wall/floor's broad light grow more than 5 points over the 3D input (raw, final);
 * olive walls' raw C* median and how many reach 10; raw L* over the original input; final wall L* and C*
 * change against now (largest).
 *   npx tsx tests/remain-ideas/compare-5.ts
 */
import { readFileSync, writeFileSync } from 'node:fs';

type M = { L: number; C: number; broad: number };
type Row = {
  scene: string;
  file: string;
  region: number;
  kind: string;
  input: M;
  raw: M;
  final: M;
  design?: { hex: string };
};
const load = (k: string) =>
  (JSON.parse(readFileSync(`test-results/remain-ideas/measure-${k}.json`, 'utf8')) as Row[]).filter(
    (r) => r.input.L != null && !Number.isNaN(r.input.L),
  );
const now = load('now8');
const key = (r: Row) => `${r.file}#${r.region}`;
const nowBy = new Map(now.map((r) => [key(r), r]));
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b);
  return s.length % 2 ? s[s.length >> 1] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2;
};
const out: Record<string, unknown> = {};
for (const k of ['now8', 'b1', 'a1']) {
  const rows = load(k);
  const files = [...new Set(rows.map((r) => r.file))];
  const grew = (stage: 'raw' | 'final') =>
    files.filter((f) =>
      rows.some((r) => r.file === f && r[stage].broad > nowBy.get(key(r))!.input.broad + 5),
    );
  const olive = rows.filter((r) => r.design?.hex === '#6a6b51');
  const beige = rows.filter((r) => r.design?.hex === '#d0b190');
  const dL = rows.map((r) => Math.abs(r.final.L - nowBy.get(key(r))!.final.L));
  const dC = rows.map((r) => Math.abs(r.final.C - nowBy.get(key(r))!.final.C));
  const res = {
    rawWideGrew: `${grew('raw').length}/${files.length}`,
    finalWideGrew: `${grew('final').length}/${files.length}`,
    rawWideGrewList: grew('raw'),
    oliveRawC: +median(olive.map((r) => r.raw.C)).toFixed(1),
    oliveRawC10: `${olive.filter((r) => r.raw.C >= 10).length}/${olive.length}`,
    oliveRawLOverInput: olive.map((r) => +(r.raw.L - nowBy.get(key(r))!.input.L).toFixed(1)),
    beigeRawC: +median(beige.map((r) => r.raw.C)).toFixed(1),
    finalMaxDL: +Math.max(...dL).toFixed(1),
    finalMaxDC: +Math.max(...dC).toFixed(1),
    finalOver1: rows.filter((r, i) => dL[i] > 1 || dC[i] > 1).map((r) => `${key(r)} ${r.kind}`),
  };
  out[k] = res;
  console.log(k, JSON.stringify(res));
}
writeFileSync('test-results/remain-ideas/compare-5.json', JSON.stringify(out, null, 1));
