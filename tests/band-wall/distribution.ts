/**
 * Step 188 1절, no AI call: how far the model's faces are from the design's, on saved answers. Each face is cut
 * into cells of 16 px (a cell wholly inside the face, away from its rim); a cell's difference is that of its
 * mean Lab from the design's (the room behind the fixtures, less gloss). One line a face: the largest cells'
 * |ΔL| and Δab, and the share of cells over each bound.
 *
 * Usage: node tests/run-browser-test.mjs tests/band-wall/distribution.ts <answers.json [[tree, id], …]> <out.json>
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  framing,
  projectCapture,
  projectMask,
  rgbToLab,
  shiftMask,
  type Pixels,
  type RegionMask,
} from '../../src/lib/ai-export/color';

const [list, out] = process.argv.slice(3);
const CELL = 16;
const rgba = async (file: string): Promise<Pixels> => {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return {
    width: info.width,
    height: info.height,
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
  };
};
const rows: unknown[] = [];
for (const [root, id] of JSON.parse(readFileSync(list, 'utf8')) as [string, string][]) {
  const dir = join(root, 'scenes', id.replace(/-\d+$/, ''));
  if (!existsSync(join(dir, 'soft.png'))) continue;
  const json = (f: string) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const mask: RegionMask = {
    ...json('regions.json'),
    data: new Uint8Array(await sharp(join(dir, 'mask.png')).extractChannel(0).raw().toBuffer()),
  };
  const { layout } = json('layout.json');
  const answer = await rgba(join(root, 'raw', `${id}.png`));
  const size = { width: answer.width, height: answer.height };
  const frame = framing(projectCapture(await rgba(join(dir, 'capture.png')), layout, size), answer);
  if (!frame.aligned) continue;
  const design = projectCapture(await rgba(join(dir, 'soft.png')), layout, size);
  const at = shiftMask(projectMask(mask, layout, size), frame.dx, frame.dy);
  mask.regions.forEach((region, k) => {
    const cells: { L: number; ab: number; dL: number }[] = [];
    for (let cy = 0; cy + CELL <= size.height; cy += CELL)
      for (let cx = 0; cx + CELL <= size.width; cx += CELL) {
        const own = [0, 0, 0],
          ref = [0, 0, 0];
        let n = 0;
        for (let y = cy; y < cy + CELL; y++)
          for (let x = cx; x < cx + CELL; x++) {
            if (at.data[y * size.width + x] !== k + 1) continue;
            const rx = x - frame.dx,
              ry = y - frame.dy;
            if (rx < 0 || ry < 0 || rx >= size.width || ry >= size.height) continue;
            const o = (y * size.width + x) * 4,
              r = (ry * size.width + rx) * 4;
            const a = rgbToLab(answer.data[o], answer.data[o + 1], answer.data[o + 2]),
              b = rgbToLab(design.data[r], design.data[r + 1], design.data[r + 2]);
            for (let c = 0; c < 3; c++) {
              own[c] += a[c];
              ref[c] += b[c];
            }
            n++;
          }
        if (n < CELL * CELL * 0.75) continue;
        cells.push({
          L: ref[0] / n,
          dL: (own[0] - ref[0]) / n,
          ab: Math.hypot(own[1] - ref[1], own[2] - ref[2]) / n,
        });
      }
    if (cells.length < 4) return;
    const q = (v: number[], p: number) => +v.sort((a, b) => a - b)[Math.floor((v.length - 1) * p)].toFixed(1);
    const over = (f: (c: (typeof cells)[number]) => boolean) =>
      +(cells.filter(f).length / cells.length).toFixed(3);
    rows.push({
      root,
      id,
      key: region.key,
      kind: region.kind,
      cells: cells.length,
      L: q(
        cells.map((c) => c.L),
        0.5,
      ),
      dL50: q(
        cells.map((c) => c.dL),
        0.5,
      ),
      dL05: q(
        cells.map((c) => c.dL),
        0.05,
      ),
      dL95: q(
        cells.map((c) => c.dL),
        0.95,
      ),
      ab50: q(
        cells.map((c) => c.ab),
        0.5,
      ),
      ab95: q(
        cells.map((c) => c.ab),
        0.95,
      ),
      share: Object.fromEntries(
        [15, 20, 25, 30, 35, 40, 50].map((t) => [t, over((c) => Math.abs(c.dL) > t)]),
      ),
      shareAb: Object.fromEntries([10, 15, 20, 25, 30].map((t) => [t, over((c) => c.ab > t)])),
    });
  });
}
writeFileSync(out, JSON.stringify(rows));
console.log(rows.length, 'faces');
