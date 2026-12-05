/**
 * Item 9-a (step 110): two numbers around each ceramic whose cut-out failed today, for two run.mjs
 * suffixes (docs/cutout-haze-2-20261205.md 7절). No AI call.
 * - ring: the mean brightness difference (0..255, luminance) between the finished picture and the
 *   design (the capture moved as the render mask is) on the face pixels 1–6 px outside the render's
 *   own fixture: a haze or a leftover of the model's fixture there shows as a difference.
 * - cuts: the share of the render fixture's border pixels where the finished picture steps by at least
 *   CUT_STEP across the border while the model's own picture steps by less than FLAT (its fixture went
 *   on): a straight cut the render outline made through the model's fixture.
 *
 *   node tests/run-browser-test.mjs tests/cutout-haze-2/edges.ts <a> <b> <set>
 * Output: test-results/cutout-haze-2/edges-<a>-<b>-<set>.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  FIXTURE_REGION,
  framing,
  projectCapture,
  projectMask,
  shiftMask,
  type Pixels,
  type RegionMask,
} from '../../src/lib/ai-export/color';
import type { FluxInputLayout } from '../../src/lib/ai-export/contract';
import { CERAMIC_KINDS, fixtureMask } from '../../src/lib/ai-export/fixture-light';
import { FLUX_FIXTURE_KINDS, type FluxScene } from '../../src/lib/ai-export/scene-contract';
import { ROOT } from '../side-tile-ai/paths.mjs';

const CUT_STEP = 12,
  FLAT = 4,
  RING = 6;
const [a = 'b109', b = 'u1', set = 'held'] = process.argv.slice(3).filter((x) => !x.startsWith('--'));
const OUT = join(ROOT as string, 'test-results', 'cutout-haze-2');
type Entry = { verdicts?: { fixture: number; kind: string; used: boolean }[] };
const verdicts = JSON.parse(readFileSync(join(OUT, 'b109', 'verdicts-all.json'), 'utf8')) as Record<
  string,
  Entry & { set: string }
>;
const rgba = async (file: string): Promise<Pixels> => {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const gray = async (file: string) => new Uint8Array(await sharp(file).extractChannel(0).raw().toBuffer());
const lum = (p: Pixels, i: number) =>
  0.2126 * p.data[i * 4] + 0.7152 * p.data[i * 4 + 1] + 0.0722 * p.data[i * 4 + 2];
const rows: Record<string, unknown>[] = [];
for (const [key, entry] of Object.entries(verdicts)) {
  if (set !== 'all' && entry.set !== set) continue;
  const failing = (entry.verdicts ?? []).filter(
    (v) => !v.used && CERAMIC_KINDS.includes(v.kind as (typeof CERAMIC_KINDS)[number]),
  );
  if (!failing.length) continue;
  const parts = key.split('/');
  const id = parts.pop()!,
    rev = parts.pop()!,
    tree = parts.join('/');
  const root = join(ROOT as string, 'test-results', ...tree.split('/'), rev);
  const dir = join(root, 'scenes', id.replace(/-\d+$/, ''));
  const capture = await rgba(join(dir, 'capture.png'));
  const regions = JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8')) as Omit<RegionMask, 'data'>;
  const mask: RegionMask = { ...regions, data: await gray(join(dir, 'mask.png')) };
  const { layout } = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as {
    layout: FluxInputLayout;
  };
  const { scene: facts } = JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')) as {
    scene: FluxScene;
  };
  const fixtures = facts.fixtures ?? [];
  const raw = await rgba(join(root, 'original', `${id}.png`));
  const { width, height } = raw;
  const size = { width, height };
  const frame = framing(projectCapture(capture, layout, size), raw);
  const renderMask = shiftMask(projectMask(mask, layout, size), frame.dx, frame.dy);
  const design = projectCapture(capture, layout, size);
  const own = fixtureMask(renderMask, fixtures, FLUX_FIXTURE_KINDS).mask.data;
  const chosen = fixtures.filter((f) => f.box && FLUX_FIXTURE_KINDS.includes(f.kind));
  const ownIndex = (label: number) => (label ? fixtures.indexOf(chosen[label - 1]) : -1);
  const pictures = Object.fromEntries(
    await Promise.all(
      [a, b].map(async (s) => [s, await rgba(join(root, `refined-${s}`, `${id}.png`))] as const),
    ),
  );
  for (const v of failing) {
    // Distance (chessboard, capped) from the render's own fixture.
    const n = width * height;
    const distance = new Uint8Array(n).fill(255);
    for (let i = 0; i < n; i++) if (ownIndex(own[i]) === v.fixture) distance[i] = 0;
    for (let step = 1; step <= RING; step++)
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const i = y * width + x;
          if (distance[i] !== 255) continue;
          let near = false;
          for (let dy = -1; dy <= 1 && !near; dy++)
            for (let dx = -1; dx <= 1 && !near; dx++) {
              const xx = x + dx,
                yy = y + dy;
              if (xx >= 0 && yy >= 0 && xx < width && yy < height && distance[yy * width + xx] === step - 1)
                near = true;
            }
          if (near) distance[i] = step;
        }
    const result: Record<string, unknown> = { tree, rev, id, fixture: v.fixture, kind: v.kind };
    for (const s of [a, b]) {
      const picture = pictures[s];
      let ring = 0,
        ringCount = 0,
        border = 0,
        cut = 0;
      for (let y = 1; y < height - 1; y++)
        for (let x = 1; x < width - 1; x++) {
          const i = y * width + x;
          const label = renderMask.data[i];
          if (distance[i] >= 1 && distance[i] <= RING && label && label !== FIXTURE_REGION) {
            // The design pixel under it (the capture moved as the render mask is).
            const dx = x - frame.dx,
              dy = y - frame.dy;
            if (dx < 0 || dy < 0 || dx >= width || dy >= height) continue;
            ring += Math.abs(lum(picture, i) - lum(design, dy * width + dx));
            ringCount++;
          }
          if (distance[i] !== 0) continue;
          for (const [ox, oy] of [
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ]) {
            const o = (y + oy) * width + x + ox;
            if (distance[o] !== 1) continue;
            border++;
            if (
              Math.abs(lum(picture, i) - lum(picture, o)) >= CUT_STEP &&
              Math.abs(lum(raw, i) - lum(raw, o)) < FLAT
            )
              cut++;
          }
        }
      result[s] = {
        ring: +(ring / Math.max(1, ringCount)).toFixed(2),
        cuts: +(cut / Math.max(1, border)).toFixed(3),
      };
    }
    rows.push(result);
  }
}
writeFileSync(join(OUT, `edges-${a}-${b}-${set}.json`), JSON.stringify(rows, null, 1));
console.table(
  rows.map((r) => ({
    case: `${String(r.tree).slice(0, 16)} ${r.id} #${r.fixture}`,
    kind: r.kind,
    [`ring ${a}`]: (r[a] as { ring: number }).ring,
    [`ring ${b}`]: (r[b] as { ring: number }).ring,
    [`cuts ${a}`]: (r[a] as { cuts: number }).cuts,
    [`cuts ${b}`]: (r[b] as { cuts: number }).cuts,
  })),
);
