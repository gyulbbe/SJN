/**
 * Step 183 (docs/grout-colour-20261223.md 4절), no AI call: a candidate's pictures (run-183.ts) against the app's.
 *   npx tsx tests/grout-colour/compare-183.ts --names g2,t1,g2t1 [--trees …] [--part 1/8]   pixels → pixels-<name>-<part>.json
 *   npx tsx tests/grout-colour/compare-183.ts --sum g2,t1,g2t1 [--trees …]                  with measure-*.json and run-*.json
 * Pixels: changed by more than 3 in a channel, on each measured face without the design colour (under 80 px of
 * grout and of pattern with a*b* 4 or more from its surroundings) and on the model's fixtures (outline 255).
 */
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { measureFaces, readDesign, readRows, tileName } from './measure-183';
import { answers, json, quantile, rgba } from './scene-183';

const OUT = 'test-results/grout-colour',
  APP = 'refined-s182default';
const arg = (name: string, fallback = '') => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const trees = arg('trees').split(',').filter(Boolean);
type Row = {
  label: string;
  id: string;
  plain: { face: string; tile: string; px: number; changed: number; max: number }[];
  fixturePx: number;
  fixtureChanged: number;
  fixtureMax: number;
};
const read = <T>(kind: string, name: string) =>
  readdirSync(OUT)
    .filter((f) => new RegExp(`^${kind}-${name}-\\d+\\.json$`).test(f))
    .map((f) => json<T>(join(OUT, f)));

if (arg('names')) {
  const [part, parts] = arg('part', '1/1').split('/').map(Number);
  const names = arg('names').split(',');
  const rows: Record<string, Row[]> = Object.fromEntries(names.map((name) => [name, []]));
  let k = 0;
  for (const answer of answers(trees)) {
    if (k++ % parts !== part - 1) continue;
    const scene = await readDesign(answer);
    if (!scene) continue;
    const app = await rgba(join(answer.root, APP, answer.file));
    const faces = (await measureFaces(answer, app, scene)) ?? [];
    for (const name of names) {
      const file = join(OUT, name, answer.label, answer.file);
      if (!existsSync(file)) continue;
      const now = await rgba(file);
      const count = (where: (i: number) => boolean) => {
        let px = 0,
          changed = 0,
          max = 0;
        for (let i = 0; i < scene.n; i++) {
          if (!where(i)) continue;
          px++;
          const d = Math.max(...[0, 1, 2].map((c) => Math.abs(now.data[i * 4 + c] - app.data[i * 4 + c])));
          if (d > 3) changed++;
          if (d > max) max = d;
        }
        return { px, changed, max };
      };
      const fixture = count((i) => scene.label[i] === 255);
      rows[name].push({
        label: answer.label,
        id: answer.id,
        plain: faces
          .filter((f) => f.lineN < 80 && f.patternN < 80)
          .map((f) => ({ face: f.face, tile: f.tile, ...count((i) => !!f.at[i]) })),
        fixturePx: fixture.px,
        fixtureChanged: fixture.changed,
        fixtureMax: fixture.max,
      });
    }
  }
  for (const name of names)
    writeFileSync(join(OUT, `pixels-${name}-${part}.json`), JSON.stringify(rows[name]));
}
if (arg('sum')) {
  const keep = <T extends { label: string }>(rows: T[]) =>
    rows.filter((r) => !trees.length || trees.includes(r.label));
  const app = new Map(keep(readRows('app')).map((r) => [`${r.label}/${r.id}/${r.face}`, r]));
  type Run = {
    ms: number;
    warnings: number[];
    unmatched: number[];
    trimmed: unknown;
    metal: unknown;
    reshaped: unknown;
    used: unknown;
    hoses: unknown;
  };
  const runs = (name: string) =>
    Object.assign({}, ...read<Record<string, Run>>('run', name)) as Record<string, Run>;
  const base = runs('base');
  for (const name of arg('sum').split(',')) {
    const rows = keep(readRows(name));
    let more = 0,
      moreMax = 0,
      grew = 0,
      lightLess = 0;
    const list: string[] = [];
    for (const r of rows) {
      const a = app.get(`${r.label}/${r.id}/${r.face}`);
      if (!a) continue;
      const d = r.mean - a.mean;
      if (d > 0.5) more++;
      moreMax = Math.max(moreMax, d);
      if (r.p99 > a.p99 + 0.3) {
        grew++;
        list.push(`${r.label}/${r.id} ${r.face} ${a.p99.toFixed(2)}→${r.p99.toFixed(2)}`);
      }
      if (r.light !== null && a.light !== null && r.light < a.light - 0.05) lightLess++;
    }
    console.log(
      `\n${name}: ${rows.length} faces | mean +>0.5: ${more}, most +${moreMax.toFixed(2)} | blotch grew >0.3: ${grew} | L* share −>0.05: ${lightLess}`,
    );
    for (const line of list.slice(0, 8)) console.log('  ', line);
    const px = keep(read<Row[]>('pixels', name).flat());
    const plain = px.flatMap((r) => r.plain.map((p) => ({ ...p, id: `${r.label}/${r.id}` })));
    const over = plain.filter((p) => p.changed / p.px > 0.01);
    console.log(
      `  colourless faces ${plain.length}: >1% px changed ${over.length}, median ${(
        100 *
        quantile(
          plain.map((p) => p.changed / p.px),
          0.5,
        )
      ).toFixed(2)} %, 90% ${(
        100 *
        quantile(
          plain.map((p) => p.changed / p.px),
          0.9,
        )
      ).toFixed(2)} %, most ${(100 * Math.max(0, ...plain.map((p) => p.changed / p.px))).toFixed(1)} %`,
    );
    const tiles: Record<string, number> = {};
    for (const p of over) tiles[tileName(p.tile)] = (tiles[tileName(p.tile)] ?? 0) + 1;
    console.log('  ', JSON.stringify(tiles));
    const touched = px.filter((r) => r.fixtureChanged);
    console.log(
      `  fixtures: changed px per picture median ${quantile(
        px.map((r) => r.fixtureChanged),
        0.5,
      )}, 90% ${quantile(
        px.map((r) => r.fixtureChanged),
        0.9,
      )}, most ${Math.max(0, ...px.map((r) => r.fixtureChanged))} (${touched.length}/${px.length} pictures); share most ${(100 * Math.max(0, ...px.map((r) => r.fixtureChanged / Math.max(1, r.fixturePx)))).toFixed(1)} %`,
    );
    for (const r of [...touched].sort((x, y) => y.fixtureChanged - x.fixtureChanged).slice(0, 5))
      console.log('  ', r.label, r.id, r.fixtureChanged, '/', r.fixturePx, 'max', r.fixtureMax);
    const now = runs(name);
    const differ: Record<string, number> = {};
    let pictures = 0;
    for (const id of Object.keys(now)) {
      if (!base[id] || (trees.length && !trees.includes(id.split('/')[0]))) continue;
      pictures++;
      for (const key of ['warnings', 'unmatched', 'trimmed', 'metal', 'reshaped', 'used', 'hoses'] as const)
        if (JSON.stringify(base[id][key]) !== JSON.stringify(now[id][key]))
          differ[key] = (differ[key] ?? 0) + 1;
    }
    console.log(`  run numbers against no switch, ${pictures} pictures, differ:`, JSON.stringify(differ));
  }
}
