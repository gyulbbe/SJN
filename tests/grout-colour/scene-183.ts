/** Step 183 (docs/grout-colour-20261223.md 1.1): the trees and the reading of one saved answer's scene. */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import type { Pixels, RegionMask } from '../../src/lib/ai-export/color';
import type { FluxInputLayout } from '../../src/lib/ai-export/contract';
import type { FluxFixture } from '../../src/lib/ai-export/scene-contract';

/** [label, tree]; labels with cf: Cloudflare answers. */
export const TREES: [string, string][] = [
  ['155', 'hose-3d-20261208/app'],
  ['155cf', 'hose-3d-20261208/cf'],
  ['150', 'hose-3d-20261209/app'],
  ['153', 'hose-3d-20261210/app'],
  ['155155', 'hose-3d-20261211/app'],
  ['156156', 'hose-3d-20261212/app'],
  ['158158', 'hose-3d-20261213/app'],
  ['159159', 'hose-3d-20261214/app'],
  ['160160', 'hose-3d-20261215/app'],
  ['162162', 'hose-3d-20261216/app'],
  ['164164', 'hose-3d-20261217/app'],
  ['166166', 'hose-3d-20261218/app'],
  ['168168', 'hose-3d-20261219/app'],
  ['170170', 'hose-3d-20261220/app'],
  ['171171', 'hose-3d-20261221/app'],
  ['173173', 'hose-3d-20261222/app'],
  ['176176', 'hose-3d-20261224/app'],
  ['177177', 'hose-3d-20261225/app'],
  ['177178', 'hose-3d-20261226/app'],
  ['179179', 'hose-3d-20261227/app'],
  ['181181', 'hose-3d-20261228/app'],
  ['183183', 'hose-3d-20261229/app'],
].map(([label, tree]) => [label, `test-results/${tree}`]);

export const rgba = async (f: string): Promise<Pixels> => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
export const gray = async (f: string) => new Uint8Array(await sharp(f).extractChannel(0).raw().toBuffer());
export const json = <T>(f: string) => JSON.parse(readFileSync(f, 'utf8')) as T;
export const quantile = (a: readonly number[], q: number) =>
  a.length ? [...a].sort((x, y) => x - y)[Math.min(a.length - 1, Math.floor(a.length * q))] : NaN;

export function* answers(labels: readonly string[]) {
  for (const [label, root] of TREES) {
    if ((labels.length && !labels.includes(label)) || !existsSync(join(root, 'original'))) continue;
    for (const file of readdirSync(join(root, 'original')))
      if (file.endsWith('.png'))
        yield {
          label,
          root,
          file,
          id: file.slice(0, -4),
          dir: join(root, 'scenes', file.replace(/-\d+\.png$/, '')),
        };
  }
}
export type Answer = ReturnType<typeof answers> extends Generator<infer T> ? T : never;

/** What refine.ts gives refineCurrentResult, its saved cut-outs included (no browser, no model). */
export async function refineInput({ root, file, id, dir }: Answer) {
  const mask = async (name: string) =>
    ({
      ...json<Omit<RegionMask, 'data'>>(join(dir, `${name.replace('mask', 'regions')}.json`)),
      data: await gray(join(dir, `${name}.png`)),
      outside: await gray(join(dir, `${name}-outside.png`)),
    }) as RegionMask;
  return {
    raw: await rgba(join(root, 'original', file)),
    id,
    capture: await rgba(join(dir, 'capture.png')),
    joints: await rgba(join(dir, 'joints.png')),
    behind: { image: await rgba(join(dir, 'behind.png')), mask: await mask('mask-behind') },
    soft: await rgba(join(dir, 'soft.png')),
    mask: await mask('mask'),
    layout: json<{ layout: FluxInputLayout }>(join(dir, 'layout.json')).layout,
    fixtures: json<{ scene: { fixtures?: FluxFixture[] } }>(join(dir, 'grounding.json')).scene.fixtures ?? [],
  };
}
