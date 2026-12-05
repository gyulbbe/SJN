/**
 * Item 9-a (step 109): why the cut-out misses each ceramic that still keeps the render's outline
 * (docs/cutout-haze-2-20261205.md 2절). No AI call. For every failing ceramic in a run.mjs verdicts
 * file it rebuilds what refine.ts gave cutoutMask (the model's answer after the backdrop, the render
 * mask moved by the model's shift, the crop and the saved cut-out) and measures:
 * - the cut-out: its share of the crop, the share of it on its render fixture, its overlap, the share
 *   of the fixture (and of its top quarter) it covers;
 * - the contrast the cut-out model had: the mean sRGB distance of the model's pixels on the render
 *   fixture from the model's wall around it (inside the crop), for the whole fixture and its top quarter;
 * - the crop's shape (a thin basin's crop is wide and short).
 * It also writes a strip per fixture: the model's crop, the cut-out (green) over it with the render
 * fixture's outline (red), and the refined picture's crop.
 *
 *   node tests/run-browser-test.mjs tests/cutout-haze-2/cause.ts <suffix> [set]
 * Output: test-results/cutout-haze-2/<suffix>/cause.json, cause/<tree>~<id>~<fixture>.png
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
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
import { outlineCrops } from '../../src/lib/ai-export/fixture-outline';
import { FLUX_FIXTURE_KINDS, type FluxScene } from '../../src/lib/ai-export/scene-contract';
import { ROOT } from '../side-tile-ai/paths.mjs';

const [suffix = 'b109', set = 'all'] = process.argv.slice(3).filter((a) => !a.startsWith('--'));
const OUT = join(ROOT as string, 'test-results', 'cutout-haze-2', suffix);
const verdicts = JSON.parse(readFileSync(join(OUT, `verdicts-${set}.json`), 'utf8')) as Record<
  string,
  { set: string; verdicts?: { fixture: number; kind: string; iou: number; used: boolean }[] }
>;
const rgba = async (file: string): Promise<Pixels> => {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const gray = async (file: string) => new Uint8Array(await sharp(file).extractChannel(0).raw().toBuffer());
mkdirSync(join(OUT, 'cause'), { recursive: true });
const rows: Record<string, unknown>[] = [];
for (const [key, entry] of Object.entries(verdicts)) {
  const failing = (entry.verdicts ?? []).filter(
    (v) => !v.used && CERAMIC_KINDS.includes(v.kind as (typeof CERAMIC_KINDS)[number]),
  );
  if (!failing.length) continue;
  const parts = key.split('/');
  const id = parts.pop()!,
    rev = parts.pop()!,
    tree = parts.join('/');
  const root = join(ROOT as string, 'test-results', ...tree.split('/'), rev);
  const scene = id.replace(/-\d+$/, '');
  const dir = join(root, 'scenes', scene);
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
  const size = { width: raw.width, height: raw.height };
  const frame = framing(projectCapture(capture, layout, size), raw);
  const renderMask = shiftMask(projectMask(mask, layout, size), frame.dx, frame.dy);
  const own = fixtureMask(renderMask, fixtures, FLUX_FIXTURE_KINDS).mask.data;
  const chosen = fixtures.filter((f) => f.box && FLUX_FIXTURE_KINDS.includes(f.kind));
  const ownIndex = (label: number) => (label ? fixtures.indexOf(chosen[label - 1]) : -1);
  const refined = await rgba(join(root, `refined-${suffix}`, `${id}.png`));
  for (const v of failing) {
    const crop = outlineCrops(fixtures, raw).find((c) => c.fixture === v.fixture)!;
    const cutImage = await rgba(join(root, 'cuts', `${id}-${v.fixture}.png`));
    const alpha = (x: number, y: number) => {
      const sx = Math.min(cutImage.width - 1, Math.floor(((x + 0.5) * cutImage.width) / crop.width)),
        sy = Math.min(cutImage.height - 1, Math.floor(((y + 0.5) * cutImage.height) / crop.height));
      return cutImage.data[(sy * cutImage.width + sx) * 4 + 3];
    };
    let cutArea = 0,
      onFixture = 0,
      mine = 0,
      top = Infinity,
      bottom = -1;
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++) {
        const i = (crop.top + y) * size.width + crop.left + x;
        const r = ownIndex(own[i]) === v.fixture,
          c = alpha(x, y) >= 128;
        if (c) cutArea++;
        if (c && r) onFixture++;
        if (r) {
          mine++;
          top = Math.min(top, y);
          bottom = Math.max(bottom, y);
        }
      }
    // The model's wall around (render face pixels in the crop) and its pixels on the render fixture.
    const mean = (pick: (x: number, y: number, i: number) => boolean) => {
      const sum = [0, 0, 0];
      let count = 0;
      for (let y = 0; y < crop.height; y++)
        for (let x = 0; x < crop.width; x++) {
          const i = (crop.top + y) * size.width + crop.left + x;
          if (!pick(x, y, i)) continue;
          for (let c = 0; c < 3; c++) sum[c] += raw.data[i * 4 + c];
          count++;
        }
      return { colour: sum.map((s) => s / Math.max(1, count)), count };
    };
    const isWall = (_x: number, _y: number, i: number) => {
      const label = renderMask.data[i];
      return !!label && label !== FIXTURE_REGION;
    };
    const quarter = top + (bottom - top + 1) / 4;
    const wall = mean(isWall);
    const body = mean((_x, _y, i) => ownIndex(own[i]) === v.fixture);
    const head = mean((_x, y, i) => ownIndex(own[i]) === v.fixture && y < quarter);
    const dist = (a: number[], b: number[]) => +Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]).toFixed(1);
    const row = {
      tree,
      rev,
      id,
      set: entry.set,
      fixture: v.fixture,
      kind: v.kind,
      iou: v.iou,
      crop: [crop.width, crop.height],
      cropAspect: +(crop.width / crop.height).toFixed(2),
      cutShare: +(cutArea / (crop.width * crop.height)).toFixed(3),
      cutOnFixture: cutArea ? +(onFixture / cutArea).toFixed(3) : 0,
      recall: mine ? +(onFixture / mine).toFixed(3) : 0,
      fixtureShare: +(mine / (crop.width * crop.height)).toFixed(3),
      wall: wall.colour.map(Math.round),
      contrast: dist(body.colour, wall.colour),
      contrastTop: dist(head.colour, wall.colour),
    };
    rows.push(row);
    // The strip: model crop | cut-out (green) + render outline (red) | refined crop, 3× nearest.
    const tile = (from: Pixels, overlay: boolean) => {
      const data = new Uint8ClampedArray(crop.width * crop.height * 4);
      for (let y = 0; y < crop.height; y++)
        for (let x = 0; x < crop.width; x++) {
          const i = (crop.top + y) * size.width + crop.left + x,
            o = (y * crop.width + x) * 4;
          for (let c = 0; c < 4; c++) data[o + c] = from.data[i * 4 + c];
          data[o + 3] = 255;
          if (!overlay) continue;
          if (alpha(x, y) >= 128) {
            data[o] *= 0.6;
            data[o + 2] *= 0.6;
          }
          const r = ownIndex(own[i]) === v.fixture;
          const edge =
            r &&
            [
              [1, 0],
              [-1, 0],
              [0, 1],
              [0, -1],
            ].some(([dx, dy]) => {
              const xx = crop.left + x + dx,
                yy = crop.top + y + dy;
              return (
                xx < 0 ||
                yy < 0 ||
                xx >= size.width ||
                yy >= size.height ||
                ownIndex(own[yy * size.width + xx]) !== v.fixture
              );
            });
          if (edge) data.set([255, 0, 0, 255], o);
        }
      return sharp(data, { raw: { width: crop.width, height: crop.height, channels: 4 } })
        .resize(crop.width * 3, crop.height * 3, { kernel: 'nearest' })
        .png()
        .toBuffer();
    };
    const gap = 8;
    const tiles = await Promise.all([tile(raw, false), tile(raw, true), tile(refined, false)]);
    await sharp({
      create: {
        width: crop.width * 9 + gap * 2,
        height: crop.height * 3,
        channels: 3,
        background: '#fff',
      },
    })
      .composite(tiles.map((input, k) => ({ input, left: k * (crop.width * 3 + gap), top: 0 })))
      .png()
      .toFile(join(OUT, 'cause', `${tree.replace(/\//g, '_')}~${rev}~${id}~${v.fixture}.png`));
  }
}
writeFileSync(join(OUT, 'cause.json'), JSON.stringify(rows, null, 1));
console.table(
  rows.map((r) => ({
    case: `${r.set} ${String(r.tree).slice(0, 14)} ${r.id} #${r.fixture}`,
    kind: r.kind,
    iou: r.iou,
    aspect: r.cropAspect,
    cut: r.cutShare,
    onFix: r.cutOnFixture,
    recall: r.recall,
    contrast: r.contrast,
    top: r.contrastTop,
  })),
);
