/**
 * Step 181 (docs/shower-body-20261223.md 3절), no AI call: the candidates on the saved answers. The hose step is
 * re-run in node from the picture before it (refined-s181off) as the app ('paste5', checked against the saved app
 * picture) and as --modes; each picture is measured as lost-181.ts does (lost-<mode>-<part>.json, --sum there)
 * and saved (test-results/shower-body/<mode>/<tree>/<id>.png).
 * (body1 and body2 are out of the code since step 182.)
 *   npx tsx tests/shower-body/cand-181.ts [--modes body3,body4] [--trees 155,…] [--part 1/8] [--app dir]
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { finishHoses, type HoseMode } from '../../src/lib/ai-export/hose-finish';
import { answers, readScene, rgba } from './scene-181';

const arg = (name: string, fallback = '') => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const MODES = ['paste5', ...arg('modes', 'body3,body4').split(',')] as Exclude<HoseMode, 'off'>[];
const [PART, PARTS] = arg('part', '1/1').split('/').map(Number);
const OUT = 'test-results/shower-body';
const rows: Record<string, unknown[]> = Object.fromEntries(MODES.map((m) => [m, []]));
let k = 0,
  same = 0,
  all = 0;
for (const { root, file, id, label } of answers(arg('trees').split(',').filter(Boolean))) {
  if (k++ % PARTS !== PART - 1) continue;
  const appDir = label === '181181' ? 'refined-s181main' : arg('app', 'refined-s180default');
  const scene = await readScene(root, id, appDir);
  if (!scene || !existsSync(join(root, 'refined-s181off', file))) continue;
  const off = await rgba(join(root, 'refined-s181off', file));
  const ai = scene.measure(scene.raw.data).share;
  let app: Uint8ClampedArray | undefined;
  for (const mode of MODES) {
    const t0 = performance.now();
    const { image, body } = finishHoses({
      raw: scene.raw,
      shown: off,
      capture: scene.capture,
      behind: scene.behind,
      mask: scene.mask,
      layout: scene.layout,
      fixtures: scene.fixtures,
      frame: scene.frame,
      mode,
    });
    const ms = Math.round(performance.now() - t0);
    const data = image.data as Uint8ClampedArray;
    if (mode === 'paste5') {
      app = data;
      all++;
      const saved = await rgba(join(root, appDir, file));
      if (Buffer.from(saved.data.buffer).equals(Buffer.from(data.buffer))) same++;
      else console.log('app differs from saved', label, id);
    }
    let changed = 0;
    for (let i = 0; i < scene.n; i++)
      if ([0, 1, 2].some((c) => app![i * 4 + c] !== data[i * 4 + c])) changed++;
    const m = scene.measure(data, off.data);
    const lines = scene.lineChanged(app!, data).length;
    rows[mode].push({
      tree: label,
      id,
      kind: id.split('-')[0],
      wall: id.split('-')[1],
      face: id.split('-')[2],
      thickPx: m.thickPx,
      share: m.share,
      ai,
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
      changed,
      lines,
      ms,
      body,
    });
    mkdirSync(join(OUT, mode, label), { recursive: true });
    await sharp(Buffer.from(data), { raw: { width: scene.w, height: scene.h, channels: 4 } })
      .png()
      .toFile(join(OUT, mode, label, file));
  }
}
console.log(`part ${PART}: app = saved ${same}/${all}`);
for (const mode of MODES)
  writeFileSync(join(OUT, `lost-${mode}-${PART}.json`), JSON.stringify(rows[mode], null, 1));
