/**
 * Step 152 (docs/hose-3d-20261208.md 13.1), no AI call: white spots and bright lines around each dark-wall
 * shower (the rows of causes-152.json), per refined picture folder. In the shower's box grown 8 px of the
 * final picture, a pixel is bright when its L* is at least max(its wall + 15, the render hose's L* + 10)
 * (wall: the picture's median 7–15 px around; render hose: the median of the render shower's thin part),
 * with no design line within 1 px and not within 1 px of the render shower's thick part (mixer, head,
 * holder). 8-connected groups of bright pixels: 9 px or fewer → a spot; 10 or more with a longer side of
 * 6 px or more and pixels ÷ longer side ≤ 3 → a line.
 *   npx tsx tests/hose-3d/spots-152.ts --dirs refined-app,refined-s152dark-d3,... [--offRender]
 *   (step 160: --offRender leaves out bright pixels within 1 px of the render's shower)
 * Output: test-results/hose-3d-20261208/spots-152.json
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { projectCapture, rgbToLab, type Pixels } from '../../src/lib/ai-export/color';
import { fluxInputLayout } from '../../src/lib/ai-export/contract';
import { thinPart } from '../../src/lib/ai-export/hose-finish';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const DIRS = arg('dirs', 'refined-app').split(',');
const ROWS = arg('rows', 'test-results/hose-3d-20261208/causes-152.json');
const OUT = arg('out', 'test-results/hose-3d-20261208/spots-152.json');
// step 160 (20.1): "bright lines off the design" leave out bright pixels within 1 px of the render's shower.
const OFF_RENDER = process.argv.includes('--offRender');
const rgba = async (f: string): Promise<Pixels> => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const L = (p: Pixels, i: number) => rgbToLab(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2])[0];

const rows = (JSON.parse(readFileSync(ROWS, 'utf8')) as { rows: { id: string }[] }).rows;
// onPath (a diagnosis, not a criterion): spots with 60 % or more of their pixels on the render shower.
const result: Record<string, Record<string, { spots: number; lines: number; onPath: number }>> = {};
for (const { id: rowId } of rows) {
  // <root>/<tree>/<answer id>
  const [root, tree, id] = rowId.split('/');
  const dir = join('test-results', root, tree);
  const scene = id.replace(/-\d+$/, '');
  const sd = join(dir, 'scenes', scene);
  const [cap, beh] = await Promise.all([rgba(join(sd, 'capture.png')), rgba(join(sd, 'behind.png'))]);
  const { dx, dy } = (
    JSON.parse(readFileSync(join(dir, 'refined-app-faces', `${id}.json`), 'utf8')) as {
      frame: { dx: number; dy: number };
    }
  ).frame;
  const facts = (
    JSON.parse(readFileSync(join(sd, 'grounding.json'), 'utf8')) as {
      scene: { fixtures: { kind: string; box: number[] }[] };
    }
  ).scene.fixtures.filter((f) => f.kind === 'shower');
  for (const d of DIRS) {
    const pic = await rgba(join(dir, d, `${id}.png`));
    const w = pic.width,
      h = pic.height;
    const layout = fluxInputLayout(cap.width, cap.height);
    const render = projectCapture(cap, layout, { width: w, height: h });
    const design = projectCapture(beh, layout, { width: w, height: h });
    const under = (i: number) => {
      const x = (i % w) - dx,
        y = ((i / w) | 0) - dy;
      return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1;
    };
    const ring = (p: Pixels, i: number, shift: boolean) => {
      const x = i % w,
        y = (i / w) | 0;
      const v: number[] = [];
      for (let ddy = -15; ddy <= 15; ddy += 3)
        for (let ddx = -15; ddx <= 15; ddx += 3) {
          if (Math.max(Math.abs(ddx), Math.abs(ddy)) < 7) continue;
          const nx = x + ddx,
            ny = y + ddy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = shift ? under(ny * w + nx) : ny * w + nx;
          if (j >= 0) v.push(L(p, j));
        }
      return median(v);
    };
    let onPath = 0,
      spots = 0,
      lines = 0;
    for (const f of facts) {
      const x0 = Math.max(0, Math.floor(f.box[0] * w + dx) - 8),
        y0 = Math.max(0, Math.floor(f.box[1] * h + dy) - 8),
        x1 = Math.min(w - 1, Math.ceil(f.box[2] * w + dx) + 8),
        y1 = Math.min(h - 1, Math.ceil(f.box[3] * h + dy) + 8);
      const bw = x1 - x0 + 1,
        bh = y1 - y0 + 1;
      const g = (k: number) => (y0 + ((k / bw) | 0)) * w + x0 + (k % bw);
      const shower = new Uint8Array(bw * bh),
        line = new Uint8Array(bw * bh);
      for (let k = 0; k < shower.length; k++) {
        const u = under(g(k));
        if (u < 0) continue;
        if ([0, 1, 2].some((c) => Math.abs(render.data[u * 4 + c] - design.data[u * 4 + c]) > 6))
          shower[k] = 1;
        if (Math.abs(L(design, u) - ring(design, g(k), true)) > 4) line[k] = 1;
      }
      const thin = thinPart(shower, bw, bh);
      const hoseL = median(
        [...thin.keys()].filter((k) => thin[k] && under(g(k)) >= 0).map((k) => L(render, under(g(k)))),
      );
      const nearSet = (set: (k: number) => boolean, k: number) => {
        const lx = k % bw,
          ly = (k / bw) | 0;
        for (let ty = Math.max(0, ly - 1); ty <= Math.min(bh - 1, ly + 1); ty++)
          for (let tx = Math.max(0, lx - 1); tx <= Math.min(bw - 1, lx + 1); tx++)
            if (set(ty * bw + tx)) return true;
        return false;
      };
      const bright = new Uint8Array(bw * bh);
      for (let k = 0; k < bright.length; k++) {
        const i = g(k);
        const l = L(pic, i);
        if (l < Math.max(ring(pic, i, false) + 15, hoseL + 10)) continue;
        if (nearSet((q) => line[q] === 1, k) || nearSet((q) => shower[q] === 1 && !thin[q], k)) continue;
        if (OFF_RENDER && nearSet((q) => shower[q] === 1, k)) continue;
        bright[k] = 1;
      }
      const seen = new Uint8Array(bw * bh);
      for (let s = 0; s < bright.length; s++) {
        if (!bright[s] || seen[s]) continue;
        const group = [s];
        seen[s] = 1;
        for (let n = 0; n < group.length; n++) {
          const p = group[n];
          const px = p % bw,
            py = (p / bw) | 0;
          for (let ty = Math.max(0, py - 1); ty <= Math.min(bh - 1, py + 1); ty++)
            for (let tx = Math.max(0, px - 1); tx <= Math.min(bw - 1, px + 1); tx++) {
              const q = ty * bw + tx;
              if (bright[q] && !seen[q]) {
                seen[q] = 1;
                group.push(q);
              }
            }
        }
        const xs = group.map((k) => k % bw),
          ys = group.map((k) => (k / bw) | 0);
        const longer = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + 1;
        if (group.length <= 9) {
          spots++;
          if (group.filter((k) => shower[k]).length >= 0.6 * group.length) onPath++;
        } else if (longer >= 6 && group.length / longer <= 3) lines++;
      }
    }
    (result[rowId] ??= {})[d] = { spots, lines, onPath };
  }
  console.log(rowId, JSON.stringify(result[rowId]));
}
const totals = Object.fromEntries(
  DIRS.map((d) => [
    d,
    Object.values(result).reduce(
      (t, r) => ({
        spots: t.spots + (r[d]?.spots ?? 0),
        lines: t.lines + (r[d]?.lines ?? 0),
        onPath: t.onPath + (r[d]?.onPath ?? 0),
      }),
      { spots: 0, lines: 0, onPath: 0 },
    ),
  ]),
);
writeFileSync(OUT, JSON.stringify({ totals, rows: result }, null, 1));
console.log(JSON.stringify(totals));
