/**
 * Step 173, no AI call: the whole refine (refineCurrentResult) re-run in node on the saved inputs of a tree
 * (original/, cuts/, scenes/ — as tests/side-tile-ai/refine.ts feeds it, without the browser's cut-out model:
 * the saved cut-outs are that model's answers), with a tuning. Checked against the saved app pictures with
 * --check <folder> (byte for byte; 'app': each tree's app folder in TREES).
 *   npx tsx tests/carried-hose/run.ts --trees 171171,... --suffix s173thin [--tuning '{"carried":"thin"}']
 *     [--pictures id,...] [--check refined-s172default] [--runs 1]
 * Writes <tree>/refined-<suffix>/<id>.png and test-results/carried-hose/run-<suffix>.json (per picture: ms,
 * trimmed, same-as-check).
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { refineCurrentResult } from '../../src/lib/ai-export/current-refine';
import { inputs, rgba, TREES } from './pieces';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const only = arg('trees', '').split(',').filter(Boolean);
const pictures = arg('pictures', '').split(',').filter(Boolean);
const suffix = arg('suffix', '');
const check = arg('check', '');
const runs = Number(arg('runs', '1'));
const tuning = JSON.parse(arg('tuning', '{}')) as Parameters<typeof refineCurrentResult>[0]['tuning'];
const out: Record<string, unknown> = {};
let same = 0,
  checked = 0;
for (const [name, tree, appFinished] of TREES) {
  const against = check === 'app' ? appFinished : check;
  if (only.length ? !only.includes(name) : name.startsWith('eo-')) continue;
  const root = join('test-results', ...tree.split('/'));
  const dir = suffix ? join(root, `refined-${suffix}`) : '';
  if (dir) mkdirSync(dir, { recursive: true });
  for (const file of readdirSync(join(root, 'original')).filter((f) => f.endsWith('.png'))) {
    const id = file.slice(0, -4);
    if (pictures.length && !pictures.includes(id)) continue;
    if (!existsSync(join(root, 'scenes', id.replace(/-\d+$/, '')))) continue;
    const inp = await inputs(root, file);
    const ms: number[] = [];
    let refined: ReturnType<typeof refineCurrentResult> | undefined;
    for (let r = 0; r < runs; r++) {
      const t = performance.now();
      refined = refineCurrentResult({
        raw: inp.raw,
        capture: inp.capture,
        mask: inp.mask,
        layout: inp.layout,
        fixtures: inp.fixtures,
        ...inp.scenery,
        cuts: inp.cuts,
        ...(tuning && Object.keys(tuning).length ? { tuning } : {}),
      });
      ms.push(Math.round(performance.now() - t));
    }
    const shown = refined!.shown;
    let eq: boolean | null = null;
    if (shown) {
      const png = await sharp(Buffer.from(shown.data.buffer, shown.data.byteOffset, shown.data.byteLength), {
        raw: { width: shown.width, height: shown.height, channels: 4 },
      })
        .png()
        .toBuffer();
      if (dir) writeFileSync(join(dir, file), png);
      if (against && existsSync(join(root, against, file))) {
        const saved = await rgba(join(root, against, file));
        eq = Buffer.compare(Buffer.from(saved.data), Buffer.from(shown.data)) === 0;
        checked++;
        if (eq) same++;
      }
    }
    out[`${name}/${id}`] = {
      ms: [...ms].sort((a, b) => a - b)[Math.floor(ms.length / 2)],
      trimmed: refined!.trimmed ?? [],
      verdicts: (refined!.outline?.verdicts ?? []).map((v) => ({ fixture: v.fixture, used: v.used })),
      same: eq,
    };
    console.log(name, id, JSON.stringify(out[`${name}/${id}`]));
  }
}
mkdirSync('test-results/carried-hose', { recursive: true });
writeFileSync(`test-results/carried-hose/run-${suffix || 'nosave'}.json`, JSON.stringify(out, null, 1));
console.log(JSON.stringify({ checked, same }));
