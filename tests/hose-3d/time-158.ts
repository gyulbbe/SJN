/**
 * Step 158 (docs/hose-3d-20261208.md 18절), no AI call: the hose step's own time, `rest-light` (the app)
 * against a candidate, on the saved inputs. A whole refine of one picture moves by up to ±1 s between runs of
 * the same code on this PC (18.2), so the hose step is timed alone: finishHoses on the refine without hoses
 * (`refined-<off>`), the model's picture (`original`), the scene's capture, behind and mask, the saved frame.
 * Each picture runs `--runs` times per mode, the modes alternating; the median counts. The app's output is
 * checked against the saved app picture (`--app`), so the inputs are the refine's.
 *   npx tsx tests/hose-3d/time-158.ts [--tree test-results/hose-3d-20261210/app] [--off refined-s152off]
 *     [--app refined-s157default] [--mode dark2-g1] [--runs 5]
 *     step 159: [--only photo] (file names containing it) [--write refined-<dir>] (the candidate's pictures,
 *     and the app's frame as <dir>-faces, for the measuring tools: the same pixels the refine writes, as the
 *     app's check shows)
 *     step 162: [--appMode photo-dark] (the app's mode; absent: rest-light)
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import type { Pixels, RegionMask } from '../../src/lib/ai-export/color';
import type { FluxInputLayout } from '../../src/lib/ai-export/contract';
import { finishHoses, type HoseMode } from '../../src/lib/ai-export/hose-finish';
import type { FluxFixture } from '../../src/lib/ai-export/scene-contract';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const TREE = arg('tree', 'test-results/hose-3d-20261210/app');
const OFF = arg('off', 'refined-s152off');
const APP = arg('app', 'refined-s157default');
const MODE = arg('mode', 'dark2-g1') as Exclude<HoseMode, 'off'>;
// step 162: the app's mode the candidate is timed against and checked with (absent: 'rest-light', the app
// of steps 157–160).
const APP_MODE = arg('appMode', 'rest-light') as Exclude<HoseMode, 'off'>;
const RUNS = +arg('runs', '5');
const ONLY = arg('only', '');
const WRITE = arg('write', '');

const rgba = async (f: string): Promise<Pixels> => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const gray = async (f: string) => {
  const { data } = await sharp(f).extractChannel(0).raw().toBuffer({ resolveWithObject: true });
  return new Uint8Array(data);
};
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];

const rows: { id: string; app: number; cand: number; same: boolean; changed: boolean }[] = [];
for (const file of readdirSync(join(TREE, APP)).filter((f) => f.endsWith('.png'))) {
  const id = file.slice(0, -4);
  const dir = join(TREE, 'scenes', id.replace(/-\d+$/, ''));
  const facesFile = join(TREE, `${APP}-faces`, `${id}.json`);
  if (!existsSync(join(TREE, OFF, file)) || !existsSync(facesFile) || !file.includes(ONLY)) continue;
  const fixtures = (
    JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')) as { scene: { fixtures: FluxFixture[] } }
  ).scene.fixtures;
  if (!fixtures.some((f) => f.kind === 'shower')) continue;
  const regions = JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8')) as Omit<RegionMask, 'data'>;
  const input = {
    raw: await rgba(join(TREE, 'original', file)),
    shown: await rgba(join(TREE, OFF, file)),
    capture: await rgba(join(dir, 'capture.png')),
    behind: await rgba(join(dir, 'behind.png')),
    mask: {
      ...regions,
      data: await gray(join(dir, 'mask.png')),
      outside: await gray(join(dir, 'mask-outside.png')),
    } as RegionMask,
    layout: (JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as { layout: FluxInputLayout })
      .layout,
    fixtures,
    frame: (JSON.parse(readFileSync(facesFile, 'utf8')) as { frame: { dx: number; dy: number } }).frame,
  };
  const times: Record<'app' | 'cand', number[]> = { app: [], cand: [] };
  let appOut: Pixels | undefined, candOut: Pixels | undefined;
  for (let r = 0; r < RUNS; r++)
    for (const [key, mode] of [
      ['app', APP_MODE],
      ['cand', MODE],
    ] as const) {
      const t0 = performance.now();
      const out = finishHoses({ ...input, mode }).image;
      times[key].push(performance.now() - t0);
      if (key === 'app') appOut = out;
      else candOut = out;
    }
  const saved = await rgba(join(TREE, APP, file));
  const eq = (a: Pixels, b: Pixels) => {
    for (let i = 0; i < a.data.length; i += 4)
      if (a.data[i] !== b.data[i] || a.data[i + 1] !== b.data[i + 1] || a.data[i + 2] !== b.data[i + 2])
        return false;
    return true;
  };
  const row = {
    id,
    app: Math.round(median(times.app)),
    cand: Math.round(median(times.cand)),
    same: eq(appOut!, saved),
    changed: !eq(appOut!, candOut!),
  };
  rows.push(row);
  console.log(JSON.stringify({ ...row, pasted: finishHoses({ ...input, mode: MODE }).pasted ?? 0 }));
  if (WRITE) {
    mkdirSync(join(TREE, WRITE), { recursive: true });
    mkdirSync(join(TREE, `${WRITE}-faces`), { recursive: true });
    const { width, height, data } = candOut!;
    await sharp(Buffer.from(data), { raw: { width, height, channels: 4 } })
      .removeAlpha()
      .png()
      .toFile(join(TREE, WRITE, file));
    copyFileSync(facesFile, join(TREE, `${WRITE}-faces`, `${id}.json`));
  }
}
const d = rows.map((r) => r.cand - r.app).sort((a, b) => a - b);
console.log(
  JSON.stringify({
    pictures: rows.length,
    appEqualsSaved: rows.filter((r) => r.same).length,
    changed: rows.filter((r) => r.changed).length,
    diffMs: { median: d[d.length >> 1], max: d[d.length - 1] },
    appMs: median(rows.map((r) => r.app)),
  }),
);
