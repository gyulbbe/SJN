/**
 * Step 181 (backlog 51, docs/shower-body-20261223.md 1.1), no AI call: how much of a standard shower's thick
 * parts the finished picture shows, and at which stage the lost pixels went.
 *   npx tsx tests/shower-body/lost-181.ts [--trees 155,…] [--app refined-s180default] [--part 1/8]
 * Output: test-results/shower-body/lost-<app>[-part].json; --sum prints the tables of all parts.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { answers, gray, json, median, readScene, rgba } from './scene-181';

const arg = (name: string, fallback = '') => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const APP = arg('app', 'refined-s180default');
const [PART, PARTS] = arg('part', '1/1').split('/').map(Number);
const OUT = 'test-results/shower-body';
mkdirSync(OUT, { recursive: true });
type Row = {
  tree: string;
  id: string;
  kind: string;
  wall: string;
  face: string;
  thickPx: number;
  share: number;
  ai: number;
  hosePx: number;
  hose: number;
  outside: number;
  dots: number;
  onOther: number;
  lost: number;
  byMask: number;
  byMaskAi: number;
  byAi: number;
  later: number;
};
if (process.argv.includes('--sum')) {
  const rows = readdirSync(OUT)
    .filter((f) => f.startsWith(`lost-${APP}-`))
    .flatMap((f) => json<Row[]>(join(OUT, f)))
    .filter((r) => r.thickPx >= 30 && (!arg('trees') || arg('trees').split(',').includes(r.tree)));
  const sum = (k: keyof Row, of = rows) => of.reduce((a, r) => a + (r[k] as number), 0);
  const half = (of: Row[]) => of.filter((r) => r.share < 0.5).length;
  const line = (name: string, of: Row[]) =>
    console.log(
      name.padEnd(10),
      `${half(of)}/${of.length}`,
      'share',
      median(of.map((r) => r.share)).toFixed(3),
      'AI',
      median(of.map((r) => r.ai)).toFixed(3),
      'hose',
      median(of.filter((r) => r.hosePx >= 30).map((r) => r.hose)).toFixed(3),
      'outside',
      sum('outside', of),
      'dots',
      sum('dots', of),
      'other',
      sum('onOther', of),
    );
  line('all', rows);
  for (const key of ['kind', 'wall', 'face'] as const)
    for (const v of [...new Set(rows.map((r) => r[key]))].sort())
      line(
        v,
        rows.filter((r) => r[key] === v),
      );
  for (const [name, of] of [
    ['all', rows],
    ['under half', rows.filter((r) => r.share < 0.5)],
  ] as const) {
    const lost = sum('lost', of);
    const pct = (v: number) => `${v} (${((100 * v) / lost).toFixed(1)}%)`;
    console.log(
      `lost, ${name}:`,
      lost,
      'mask',
      pct(sum('byMask', of)),
      'of them not in the AI picture',
      pct(sum('byMaskAi', of)),
      'ai',
      pct(sum('byAi', of)),
      'later',
      pct(sum('later', of)),
    );
  }
  if (process.argv.includes('--list'))
    for (const r of [...rows].sort((a, b) => a.share - b.share))
      console.log(
        r.tree,
        r.id,
        r.thickPx,
        r.share.toFixed(2),
        'ai',
        r.ai.toFixed(2),
        'hose',
        r.hose.toFixed(2),
      );
  process.exit(0);
}
const rows: Row[] = [];
let k = 0;
for (const { root, file, id, label } of answers(arg('trees').split(',').filter(Boolean))) {
  if (k++ % PARTS !== PART - 1) continue;
  const scene = await readScene(root, id, APP);
  if (!scene) {
    console.log('skipped (not aligned)', label, id);
    continue;
  }
  const off = join(root, 'refined-s181off', file);
  const m = scene.measure(
    (await rgba(join(root, APP, file))).data,
    existsSync(off) ? (await rgba(off)).data : undefined,
  );
  const outline = await gray(join(root, `${APP}-outline`, file));
  const rawOff = scene.wallOff(scene.raw.data);
  const inAi = (i: number) => scene.size3(rawOff(i)) >= 0.5 * scene.contrast[i];
  const row: Row = {
    tree: label,
    id,
    kind: id.split('-')[0],
    wall: id.split('-')[1],
    face: id.split('-')[2],
    thickPx: m.thickPx,
    share: m.share,
    ai: scene.measure(scene.raw.data).share,
    hosePx: m.hosePx,
    hose: m.hose,
    outside: m.outside,
    dots: m.dots,
    onOther: m.onOther,
    lost: m.lost.length,
    byMask: 0,
    byMaskAi: 0,
    byAi: 0,
    later: 0,
  };
  for (const i of m.lost)
    if (outline[i] !== 255) {
      row.byMask++;
      if (!inAi(i)) row.byMaskAi++;
    } else if (!inAi(i)) row.byAi++;
    else row.later++;
  rows.push(row);
}
writeFileSync(join(OUT, `lost-${APP}-${PART}.json`), JSON.stringify(rows, null, 1));
