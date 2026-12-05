/**
 * Item 4-b, step 104 (docs/olive-spot-20261205.md 6절): where the empty-room composite ("실험 A") loses
 * the side walls' fine pattern. One saved model answer goes through the composite's steps as
 * composite.ts composeFluxResult runs them, and each step's picture is measured against the design
 * (the empty room the model was sent, at capture size) on the same footing: the contrast ratio (the
 * spread of L* less its 3 px blur inside the face, picture over design) and the app's joint score.
 * No AI call. Checks that the steps rebuild composeFluxResult's own corrected room byte for byte.
 *
 * Since 2026-12-05 the app composes on the capture's grid (R1); `jointGrid: 'result'` replays L0, and
 * the steps below are L0's.
 *
 *   node tests/run-browser-test.mjs tests/olive-spot/composite-stages.ts [--scenes white-0,olive-0,olive-90]
 *     [--tree <side-tile-ai rev folder>] [--seeds 424242] [--out stages]
 *
 * Step 106: --tree test-results/olive-spot/s106/app --seeds 515151,909090 --out stages-106.
 * Output: test-results/olive-spot/<out>/<scene>-<seed>/<step>.png and <out>/stages.json.
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import sharp from 'sharp';
import {
  deltaE2000,
  framing,
  projectCapture,
  projectMask,
  reviewResultColors,
  rgbToLab,
  shiftMask,
  type Pixels,
  type RegionMask,
} from '../../src/lib/ai-export/color';
import {
  composeFluxResult,
  compositeFixtures,
  fixtureGains,
  fixtureLayer,
  floorLineOffset,
  MAX_FLOOR_OFFSET,
  resultOnCapture,
  shadowLayer,
  type RoomLayers,
} from '../../src/lib/ai-export/composite';
import type { FluxInputLayout } from '../../src/lib/ai-export/contract';
import { blurInside, faceScores, restoreResultJoints } from '../../src/lib/ai-export/joints';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const ROOT = resolve(arg('tree', join('test-results', 'side-tile-ai-20261121', 'after')));
const OUT = join(process.cwd(), 'test-results', 'olive-spot', arg('out', 'stages'));
const SCENES = arg('scenes', 'white-0,olive-0,olive-90').split(',');
const SEEDS = arg('seeds', '424242').split(',');

async function rgba(file: string): Promise<Pixels & { data: Uint8ClampedArray }> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
}
const gray = async (file: string) => new Uint8Array(await sharp(file).extractChannel(0).raw().toBuffer());
const png = (p: Pixels) =>
  sharp(Buffer.from(p.data.buffer, p.data.byteOffset, p.data.length), {
    raw: { width: p.width, height: p.height, channels: 4 },
  })
    .png()
    .toBuffer();
const lightness = (p: Pixels) => {
  const L = new Float32Array(p.width * p.height);
  for (let i = 0; i < L.length; i++) L[i] = rgbToLab(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2])[0];
  return L;
};
const r2 = (v: number) => +v.toFixed(2),
  r3 = (v: number) => +v.toFixed(3);

/** The spread of L* less its 3 px blur over the pixels of label k whose window lies inside the face. */
function fineSpread(p: Pixels, labels: Uint8Array, k: number) {
  const { width, height } = p;
  const n = width * height;
  const label = new Float32Array(n),
    ones = new Float32Array(n).fill(1);
  for (let i = 0; i < n; i++) if (labels[i] === k) label[i] = 1;
  const cover = blurInside(label, ones, width, height, 3).mean;
  const L = lightness(p);
  const blur = blurInside(L, label, width, height, 3).mean;
  let sum = 0,
    count = 0;
  for (let i = 0; i < n; i++)
    if (label[i] && cover[i] >= 0.999) {
      sum += (L[i] - blur[i]) ** 2;
      count++;
    }
  return count ? Math.sqrt(sum / count) : NaN;
}

type Step = { picture: Pixels; mask: RegionMask; design: Pixels; designMask: RegionMask };
const rows: Record<string, unknown>[] = [];
for (const [scene, seed] of SCENES.flatMap((scene) => SEEDS.map((seed) => [scene, seed]))) {
  const id = `${scene}-${seed}`;
  const dir = join(ROOT, 'composite', scene);
  const full = await rgba(join(dir, 'full.png'));
  const layers: RoomLayers = {
    width: full.width,
    height: full.height,
    full: full.data,
    shadowed: (await rgba(join(dir, 'shadowed.png'))).data,
    empty: (await rgba(join(dir, 'empty.png'))).data,
    coverage: await gray(join(dir, 'coverage.png')),
  };
  const regions = JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8')) as Omit<RegionMask, 'data'>;
  const mask: RegionMask = {
    ...regions,
    data: await gray(join(dir, 'mask.png')),
    outside: await gray(join(dir, 'mask-outside.png')),
  };
  const layout = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as FluxInputLayout;
  const boxes = JSON.parse(readFileSync(join(dir, 'boxes.json'), 'utf8')) as [
    number,
    number,
    number,
    number,
  ][];
  const jointsImage = await rgba(join(dir, 'joints.png'));
  const result = await rgba(join(ROOT, 'composite-raw', `${id}.png`));
  const input: Pixels = { width: layers.width, height: layers.height, data: layers.empty };
  const capSize = { width: layers.width, height: layers.height };
  const resSize = { width: result.width, height: result.height };

  // As composeFluxResult, step by step.
  const room = resultOnCapture(result, layout, capSize);
  const floor = floorLineOffset(room, mask, layers.coverage);
  const offFloor = Math.abs(floor.offset) > (MAX_FLOOR_OFFSET * layers.width) / 1024;
  const toResult = layout.scale * (result.width / layout.width);
  const frame =
    floor.columns >= 8 && !offFloor
      ? { dx: 0, dy: Math.round(floor.offset * toResult) }
      : framing(projectCapture(input, layout, result), result);
  const joints = restoreResultJoints({ capture: input, joints: jointsImage, mask, layout, result, frame });
  const review = reviewResultColors({
    capture: input,
    mask,
    layout,
    result: joints.image ?? result,
    underFixtures: true,
    alignment: { dx: frame.dx, dy: frame.dy },
  });
  const correctedRoom = resultOnCapture(review.corrected ?? joints.image!, layout, capSize);
  const base = { result, input, layers, mask, layout, boxes, joints: jointsImage };
  // The composite before 2026-12-05 (L0, the result's grid) and today's (R1, the capture's grid).
  const composed = composeFluxResult({ ...base, jointGrid: 'result' });
  // The steps rebuild the app's corrected picture byte for byte (fixtures on, as composeFluxResult).
  const shadow = shadowLayer(layers);
  const rebuilt = compositeFixtures({
    room: correctedRoom,
    fixtures: fixtureLayer(layers),
    shadow,
    gains: fixtureGains({ ai: correctedRoom, layers, mask, shadow, boxes }),
    feather: true,
  });
  const same = Buffer.compare(Buffer.from(rebuilt.data), Buffer.from(composed.corrected!.data)) === 0;
  const onCapture = composeFluxResult(base);

  // The design on each grid: at capture size, on the result's grid, and back.
  const resMask = projectMask(mask, layout, resSize);
  const designOnResult = projectCapture(input, layout, resSize);
  const designRoundTrip = resultOnCapture(designOnResult, layout, capSize);
  const inputSize = { width: layout.width, height: layout.height };
  const designOn496 = resultOnCapture(projectCapture(input, layout, inputSize), layout, capSize);
  // The restored room keeps the design where the model's room is (shifted by `frame`, result px).
  const capShift = { dx: Math.round(frame.dx / toResult), dy: Math.round(frame.dy / toResult) };
  const movedMask = shiftMask(mask, capShift.dx, capShift.dy);
  // R1's own shift (capture px): the floor line's, else its own search on the capture's grid, which
  // may differ from L0's where the model moved the room (olive-90 seed 909090 in step 106).
  const r1Shift = { dx: onCapture.review.framing.dx, dy: onCapture.review.framing.dy };
  const r1Mask = shiftMask(mask, r1Shift.dx, r1Shift.dy);
  const movedResMask = shiftMask(resMask, frame.dx, frame.dy);

  const steps: Record<string, Step> = {
    'a-design-on-result': { picture: designOnResult, mask: resMask, design: input, designMask: mask },
    'b-design-round-trip': { picture: designRoundTrip, mask, design: input, designMask: mask },
    'c-design-via-496': { picture: designOn496, mask, design: input, designMask: mask },
    'd-ai-answer-on-capture': { picture: room, mask: movedMask, design: input, designMask: mask },
    'e-restored-on-result': {
      picture: joints.image!,
      mask: movedResMask,
      design: input,
      designMask: mask,
    },
    'f-corrected-on-result': {
      picture: review.corrected ?? joints.image!,
      mask: movedResMask,
      design: input,
      designMask: mask,
    },
    'g-corrected-on-capture': { picture: correctedRoom, mask: movedMask, design: input, designMask: mask },
    'h-final-L0': { picture: composed.corrected!, mask: movedMask, design: input, designMask: mask },
    'i-final-R1-capture': { picture: onCapture.corrected!, mask: r1Mask, design: input, designMask: mask },
  };
  const out = join(OUT, id);
  mkdirSync(out, { recursive: true });
  const walls = mask.regions.flatMap((r, i) => (r.kind === 'wall' ? [i + 1] : []));
  const designSpread = new Map(walls.map((k) => [k, fineSpread(input, mask.data, k)]));
  // The result-grid design against itself: what "1" means for a picture on that grid.
  const designOnResultSpread = new Map(walls.map((k) => [k, fineSpread(designOnResult, resMask.data, k)]));
  for (const [name, step] of Object.entries(steps)) {
    writeFileSync(join(out, `${name}.png`), await png(step.picture));
    const onResult = step.picture.width === result.width;
    const scoreDesign = onResult ? designOnResult : input;
    const scores = new Map(
      faceScores(
        scoreDesign,
        step.picture,
        onResult ? resMask : mask,
        onResult && name !== 'a-design-on-result'
          ? frame.dx
          : name === 'a-design-on-result'
            ? 0
            : capShift.dx,
        onResult && name !== 'a-design-on-result'
          ? frame.dy
          : name === 'a-design-on-result'
            ? 0
            : capShift.dy,
      ).map((f) => [f.key, f.score]),
    );
    rows.push({
      scene: id,
      step: name,
      size: [step.picture.width, step.picture.height],
      walls: walls.map((k) => {
        const spread = fineSpread(step.picture, step.mask.data, k);
        return {
          wall: k,
          contrast: r2(spread / designSpread.get(k)!),
          ...(onResult ? { contrastOnResultGrid: r2(spread / designOnResultSpread.get(k)!) } : {}),
          joints: r3(scores.get(mask.regions[k - 1].key) ?? NaN),
        };
      }),
    });
  }
  rows.push({
    scene: id,
    check: 'steps rebuild the app composite',
    same,
    frame,
    floor,
    restored: joints.restored.map((f) => f.key),
    restoredR1: onCapture.joints?.restored.map((f) => f.key) ?? [],
    reviewL0: composed.review.changes,
    reviewR1: onCapture.review.changes,
  });
  // The finished pictures against L0: every face's mean L*, chroma and fine contrast, and the
  // products' pixels (fully covered) as ΔE.
  const finals = { L0: composed.corrected!, R1: onCapture.corrected! };
  const lab = (p: Pixels, i: number) => rgbToLab(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]);
  const compare: Record<string, unknown> = {};
  // A face's mean L* and chroma off the fixtures, in a picture with its regions `labels`.
  const faceMean = (picture: Pixels, labels: Uint8Array, k: number) => {
    let n = 0,
      sl = 0,
      sc = 0;
    for (let i = 0; i < labels.length; i++)
      if (labels[i] === k && layers.coverage[i] === 0) {
        const [l, a, b] = lab(picture, i);
        n++;
        sl += l;
        sc += Math.hypot(a, b);
      }
    return { L: sl / Math.max(1, n), C: sc / Math.max(1, n) };
  };
  for (const [name, picture] of Object.entries(finals)) {
    const shift = name === 'R1' ? r1Shift : capShift,
      moved = name === 'R1' ? r1Mask : movedMask;
    const scores = new Map(faceScores(input, picture, mask, shift.dx, shift.dy).map((f) => [f.key, f.score]));
    const faces = mask.regions.map((region, j) => {
      const k = j + 1;
      const own = faceMean(picture, moved.data, k),
        design = faceMean(input, mask.data, k);
      return {
        face: region.kind === 'floor' ? 'floor' : `wall${k}`,
        L: r2(own.L),
        C: r2(own.C),
        // After the colour check: how far the face's mean stays from the design's.
        dLdesign: r2(own.L - design.L),
        dCdesign: r2(own.C - design.C),
        contrast: r2(fineSpread(picture, moved.data, k) / fineSpread(input, mask.data, k)),
        joints: r3(scores.get(region.key) ?? NaN),
      };
    });
    let de = 0,
      n = 0;
    for (let i = 0; i < layers.coverage.length; i++)
      if (layers.coverage[i] === 255) {
        de += deltaE2000(lab(picture, i), lab(finals.L0, i));
        n++;
      }
    compare[name] = { faces, fixtureDE: r2(de / Math.max(1, n)) };
  }
  rows.push({ scene: id, finals: compare });
  console.log(
    id,
    same ? 'same as composeFluxResult' : 'DIFFERS from composeFluxResult',
    JSON.stringify(frame),
  );
  console.log(id, JSON.stringify(compare));
}
writeFileSync(join(OUT, 'stages.json'), JSON.stringify(rows, null, 1));
for (const row of rows)
  if ('walls' in row)
    console.log(
      `${row.scene} ${row.step} ${JSON.stringify(row.size)} ` +
        (row.walls as { contrast: number; contrastOnResultGrid?: number; joints: number }[])
          .map(
            (w) =>
              `c${w.contrast}${w.contrastOnResultGrid !== undefined ? `/${w.contrastOnResultGrid}` : ''} j${w.joints}`,
          )
          .join('  '),
    );
