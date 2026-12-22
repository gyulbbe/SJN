/**
 * Step 177 (docs/hose-3d-20261208.md 34절), no AI call: the time of the hose step alone, 'paste3' against
 * 'paste5' in turn (3 times each, the order swapped every time) on 177177 and 177178; per picture the medians.
 * Run it with nothing else running.
 *   npx tsx tests/hose-3d/time-177.ts
 */
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import type { Pixels, RegionMask } from '../../src/lib/ai-export/color';
import { finishHoses } from '../../src/lib/ai-export/hose-finish';

const rgba = async (f: string): Promise<Pixels> => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const gray = async (f: string) => new Uint8Array(await sharp(f).extractChannel(0).raw().toBuffer());
const json = (f: string) => JSON.parse(readFileSync(f, 'utf8'));
const median = (a: number[]) => [...a].sort((x, y) => x - y)[a.length >> 1];
const more: number[] = [];
for (const tree of ['20261225', '20261226']) {
  const root = `test-results/hose-3d-${tree}/app`;
  for (const file of readdirSync(join(root, 'refined-s177off')).filter((f) => f.endsWith('.png'))) {
    const id = file.slice(0, -4);
    const dir = join(root, 'scenes', id.replace(/-\d+$/, ''));
    const input = {
      raw: await rgba(join(root, 'original', file)),
      shown: await rgba(join(root, 'refined-s177off', file)),
      capture: await rgba(join(dir, 'capture.png')),
      behind: await rgba(join(dir, 'behind.png')),
      mask: {
        ...json(join(dir, 'regions.json')),
        data: await gray(join(dir, 'mask.png')),
        outside: await gray(join(dir, 'mask-outside.png')),
      } as RegionMask,
      layout: json(join(dir, 'layout.json')).layout,
      fixtures: json(join(dir, 'grounding.json')).scene.fixtures,
      frame: json(join(root, 'refined-s177app-faces', `${id}.json`)).frame,
    };
    const ms: Record<'paste3' | 'paste5', number[]> = { paste3: [], paste5: [] };
    for (let k = 0; k < 3; k++)
      for (const mode of k % 2 ? (['paste5', 'paste3'] as const) : (['paste3', 'paste5'] as const)) {
        const t = performance.now();
        finishHoses({ ...input, mode });
        ms[mode].push(performance.now() - t);
      }
    more.push(median(ms.paste5) - median(ms.paste3));
    console.log(id, Math.round(median(ms.paste3)), Math.round(median(ms.paste5)), 'ms');
  }
}
console.log(`paste5 − paste3, ms: median ${Math.round(median(more))}, most ${Math.round(Math.max(...more))}`);
