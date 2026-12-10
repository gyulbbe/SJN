/**
 * Step 152 (docs/hose-3d-20261208.md 13절), no AI call: why band (①) and mix2 (②) lost on dark walls.
 * Every shower whose design wall around is under L* 55 (the step-150 summaries' hoses.walls) in the hose
 * trees (155: hose-3d-20261208 app·cf; 150: hose-3d-20261209/app). The pixels band changed against today's
 * app, and those mix2 changed against band, are cut into 8-connected groups; each group gets one cause:
 *   2 반사 점   ≤ 9 px, its brightest pixel at least max(wall + 20, render hose L* + 15)
 *   1 줄눈      ≥ 60 % of it within 2 px of a design line, and its median L* within 12 of the picture's own
 *               grout there (the app picture's median on the design lines within 16 px), off the render
 *               shower (median distance ≥ 2 px)
 *   4 어긋남    off the render shower (median distance 1–3 px), longer side ≥ 6: a second line or rim beside it
 *   3 색 표본   (mix2 only) on the render path, its median ΔE2000 to the model's clean hose colour (drawn
 *               pixels on the render's thin path, off the design lines) above 10
 *   길 위       ≥ 60 % on the render shower (distance 0) and none of the above: the hose put back
 *   모름        everything else
 * Per scene, cause 5: how much of the render hose's path the model drew at all (measure.ts raw kept).
 * Overlays (×3 crop of the shower, the candidate picture, causes coloured) for the scenes in --pictures.
 *   npx tsx tests/hose-3d/causes-152.ts [--pictures key,...]
 * Output: test-results/hose-3d-20261208/causes-152.json, docs/plans/pictures/hose-3d/causes/*.png
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { deltaE2000, projectCapture, rgbToLab, type Pixels } from '../../src/lib/ai-export/color';
import { fluxInputLayout } from '../../src/lib/ai-export/contract';
import { thinPart } from '../../src/lib/ai-export/hose-finish';

type Tree = { root: string; tree: string; app: string; band: string; mix: string; summary: string };
const TREES: Tree[] = [
  ...['app', 'cf'].map((t) => ({
    root: 'test-results/hose-3d-20261208',
    tree: t,
    app: 'refined-app',
    band: 'refined-s147band',
    mix: 'refined-s148mix',
    summary: `refine-${t}-s150mix-light.json`,
  })),
  {
    root: 'test-results/hose-3d-20261209',
    tree: 'app',
    app: 'refined-app',
    band: 'refined-s152band',
    mix: 'refined-s152mix',
    summary: 'refine-app-s150mix-light.json',
  },
];
const PICTURES = (
  process.argv.includes('--pictures') ? process.argv[process.argv.indexOf('--pictures') + 1] : ''
)
  .split(',')
  .filter(Boolean);
const CAUSES = ['반사 점', '줄눈', '어긋남', '색 표본', '길 위', '모름'] as const;
type Cause = (typeof CAUSES)[number];
const COLOUR: Record<Cause, [number, number, number]> = {
  '반사 점': [255, 0, 255],
  줄눈: [255, 220, 0],
  어긋남: [255, 40, 40],
  '색 표본': [0, 220, 255],
  '길 위': [40, 200, 60],
  모름: [60, 90, 255],
};
const rgba = async (f: string): Promise<Pixels> => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const L = (p: Pixels, i: number) => rgbToLab(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2])[0];
const lab = (p: Pixels, i: number) => rgbToLab(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]);
const differs = (a: Pixels, b: Pixels, i: number) =>
  a.data[i * 4] !== b.data[i * 4] ||
  a.data[i * 4 + 1] !== b.data[i * 4 + 1] ||
  a.data[i * 4 + 2] !== b.data[i * 4 + 2];

const out: Record<string, unknown>[] = [];
const totals: Record<string, Record<Cause, { groups: number; px: number; scenes: Set<string> }>> = {};
const raw5 = (root: string, tree: string) => {
  const f = join(root, `measure-${tree}-app.json`);
  return existsSync(f)
    ? (JSON.parse(readFileSync(f, 'utf8')) as Record<string, { raw?: { kept: number } }>)
    : {};
};
mkdirSync('docs/plans/pictures/hose-3d/causes', { recursive: true });
for (const t of TREES) {
  const dir = join(t.root, t.tree);
  const summary = JSON.parse(readFileSync(join(t.root, t.summary), 'utf8')) as Record<
    string,
    { hoses?: { walls: { wallL: number; done: boolean }[] } }
  >;
  const measured = raw5(t.root, t.tree);
  for (const [key, v] of Object.entries(summary)) {
    const walls = v.hoses?.walls ?? [];
    if (!walls.length || walls.some((w) => w.done)) continue;
    const id = key.split('/').pop() as string;
    const file = `${id}.png`;
    const scene = id.replace(/-\d+$/, '');
    const sd = join(dir, 'scenes', scene);
    const [app, band, mix, raw, cap, beh] = await Promise.all([
      rgba(join(dir, t.app, file)),
      rgba(join(dir, t.band, file)),
      rgba(join(dir, t.mix, file)),
      rgba(join(dir, 'original', file)),
      rgba(join(sd, 'capture.png')),
      rgba(join(sd, 'behind.png')),
    ]);
    const { dx, dy } = (
      JSON.parse(readFileSync(join(dir, `${t.app}-faces`, `${id}.json`), 'utf8')) as {
        frame: { dx: number; dy: number };
      }
    ).frame;
    const w = app.width,
      h = app.height;
    const layout = fluxInputLayout(cap.width, cap.height);
    const size = { width: w, height: h };
    const render = projectCapture(cap, layout, size);
    const design = projectCapture(beh, layout, size);
    const under = (i: number) => {
      const x = (i % w) - dx,
        y = ((i / w) | 0) - dy;
      return x >= 0 && y >= 0 && x < w && y < h ? y * w + x : -1;
    };
    const ringOf = (p: Pixels, i: number, shift: boolean) => {
      const x = i % w,
        y = (i / w) | 0;
      const vals: number[] = [];
      for (let ddy = -15; ddy <= 15; ddy += 3)
        for (let ddx = -15; ddx <= 15; ddx += 3) {
          if (Math.max(Math.abs(ddx), Math.abs(ddy)) < 7) continue;
          const nx = x + ddx,
            ny = y + ddy;
          if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
          const j = shift ? under(ny * w + nx) : ny * w + nx;
          if (j >= 0) vals.push(L(p, j));
        }
      return median(vals);
    };
    const facts = (
      JSON.parse(readFileSync(join(sd, 'grounding.json'), 'utf8')) as {
        scene: { fixtures: { kind: string; box: number[] }[] };
      }
    ).scene.fixtures.filter((f) => f.kind === 'shower');
    const row: Record<string, unknown> = {
      id: `${t.root.split('/').pop()}/${t.tree}/${id}`,
      wallL: walls.map((x) => x.wallL),
      aiDrawn: measured[file]?.raw?.kept ?? measured[id]?.raw?.kept ?? null,
    };
    const counts: Record<string, Record<Cause, { groups: number; px: number }>> = {};
    const paint = new Uint8ClampedArray(mix.data);
    let box: number[] = [0, 0, 0, 0];
    for (const f of facts) {
      const x0 = Math.max(0, Math.floor(f.box[0] * w + dx) - 8),
        y0 = Math.max(0, Math.floor(f.box[1] * h + dy) - 8),
        x1 = Math.min(w - 1, Math.ceil(f.box[2] * w + dx) + 8),
        y1 = Math.min(h - 1, Math.ceil(f.box[3] * h + dy) + 8);
      box = [x0, y0, x1, y1];
      const bw = x1 - x0 + 1,
        bh = y1 - y0 + 1;
      const shower = new Uint8Array(bw * bh);
      const isLine = new Uint8Array(bw * bh);
      for (let y = y0; y <= y1; y++)
        for (let x = x0; x <= x1; x++) {
          const u = under(y * w + x);
          if (u < 0) continue;
          const k = (y - y0) * bw + x - x0;
          if ([0, 1, 2].some((c) => Math.abs(render.data[u * 4 + c] - design.data[u * 4 + c]) > 6))
            shower[k] = 1;
          if (Math.abs(L(design, u) - ringOf(design, y * w + x, true)) > 4) isLine[k] = 1;
        }
      const thin = thinPart(shower, bw, bh);
      // Distance (Chebyshev, up to 4) to the render shower.
      const dist = new Uint8Array(bw * bh).fill(9);
      for (let k = 0; k < shower.length; k++) {
        if (!shower[k]) continue;
        const lx = k % bw,
          ly = (k / bw) | 0;
        for (let ty = Math.max(0, ly - 4); ty <= Math.min(bh - 1, ly + 4); ty++)
          for (let tx = Math.max(0, lx - 4); tx <= Math.min(bw - 1, lx + 4); tx++) {
            const d = Math.max(Math.abs(tx - lx), Math.abs(ty - ly));
            if (d < dist[ty * bw + tx]) dist[ty * bw + tx] = d;
          }
      }
      const nearLine = (k: number, r: number) => {
        const lx = k % bw,
          ly = (k / bw) | 0;
        for (let ty = Math.max(0, ly - r); ty <= Math.min(bh - 1, ly + r); ty++)
          for (let tx = Math.max(0, lx - r); tx <= Math.min(bw - 1, lx + r); tx++)
            if (isLine[ty * bw + tx]) return true;
        return false;
      };
      const g = (k: number) => (y0 + ((k / bw) | 0)) * w + x0 + (k % bw);
      // The render hose's L* (thin part, capture) and the model's clean hose colour on that path.
      const renderL = median(
        [...thin.keys()].filter((k) => thin[k] && under(g(k)) >= 0).map((k) => L(render, under(g(k)))),
      );
      const cleanHose: [number, number, number][] = [];
      for (let k = 0; k < thin.length; k++) {
        if (!thin[k] || nearLine(k, 1)) continue;
        const i = g(k);
        if (Math.abs(L(raw, i) - ringOf(raw, i, false)) > 10) cleanHose.push(lab(raw, i));
      }
      const hoseLab = [0, 1, 2].map((c) => median(cleanHose.map((s) => s[c]))) as [number, number, number];
      for (const [stage, a, b] of [
        ['band', app, band],
        ['mix2', band, mix],
      ] as const) {
        const changed = new Uint8Array(bw * bh);
        for (let k = 0; k < changed.length; k++) if (differs(a, b, g(k))) changed[k] = 1;
        const seen = new Uint8Array(bw * bh);
        const c = (counts[stage] ??= Object.fromEntries(
          CAUSES.map((x) => [x, { groups: 0, px: 0 }]),
        ) as Record<Cause, { groups: number; px: number }>);
        for (let s = 0; s < changed.length; s++) {
          if (!changed[s] || seen[s]) continue;
          const group: number[] = [];
          const stack = [s];
          seen[s] = 1;
          while (stack.length) {
            const k = stack.pop() as number;
            group.push(k);
            const lx = k % bw,
              ly = (k / bw) | 0;
            for (let ty = Math.max(0, ly - 1); ty <= Math.min(bh - 1, ly + 1); ty++)
              for (let tx = Math.max(0, lx - 1); tx <= Math.min(bw - 1, lx + 1); tx++) {
                const n = ty * bw + tx;
                if (changed[n] && !seen[n]) {
                  seen[n] = 1;
                  stack.push(n);
                }
              }
          }
          const xs = group.map((k) => k % bw),
            ys = group.map((k) => (k / bw) | 0);
          const longer = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)) + 1;
          const Ls = group.map((k) => L(b, g(k)));
          const wall = ringOf(a, g(group[0]), false);
          const dmed = median(group.map((k) => dist[k]));
          let cause: Cause;
          if (group.length <= 9 && Math.max(...Ls) >= Math.max(wall + 20, renderL + 15)) cause = '반사 점';
          else {
            const lineShare = group.filter((k) => nearLine(k, 2)).length / group.length;
            const grout = median(
              (() => {
                const v: number[] = [];
                const cx = Math.round(median(xs)),
                  cy = Math.round(median(ys));
                for (let ty = Math.max(0, cy - 16); ty <= Math.min(bh - 1, cy + 16); ty++)
                  for (let tx = Math.max(0, cx - 16); tx <= Math.min(bw - 1, cx + 16); tx++)
                    if (isLine[ty * bw + tx] && !shower[ty * bw + tx]) v.push(L(a, g(ty * bw + tx)));
                return v;
              })(),
            );
            if (lineShare >= 0.6 && Math.abs(median(Ls) - grout) <= 12 && dmed >= 2) cause = '줄눈';
            else if (dmed >= 1 && dmed <= 3 && longer >= 6) cause = '어긋남';
            else if (
              stage === 'mix2' &&
              cleanHose.length >= 8 &&
              median(group.map((k) => deltaE2000(lab(b, g(k)), hoseLab))) > 10
            )
              cause = '색 표본';
            else if (group.filter((k) => dist[k] === 0).length / group.length >= 0.6) cause = '길 위';
            else cause = '모름';
          }
          c[cause].groups++;
          c[cause].px += group.length;
          const tot = ((totals[stage] ??= Object.fromEntries(
            CAUSES.map((x) => [x, { groups: 0, px: 0, scenes: new Set<string>() }]),
          ) as Record<Cause, { groups: number; px: number; scenes: Set<string> }>)[cause] ??= {
            groups: 0,
            px: 0,
            scenes: new Set(),
          });
          tot.groups++;
          tot.px += group.length;
          tot.scenes.add(row.id as string);
          for (const k of group) paint.set(COLOUR[cause], g(k) * 4);
        }
      }
    }
    row.causes = counts;
    out.push(row);
    console.log(JSON.stringify(row));
    if (PICTURES.some((p) => (row.id as string).includes(p))) {
      // ×3 crops: mix2 as shown | causes painted.
      const [x0, y0, x1, y1] = box;
      const cw = x1 - x0 + 1,
        ch = y1 - y0 + 1;
      const crop = async (data: Uint8ClampedArray) =>
        sharp(Buffer.from(data), { raw: { width: w, height: h, channels: 4 } })
          .extract({ left: x0, top: y0, width: cw, height: ch })
          .resize(cw * 3, ch * 3, { kernel: 'nearest' })
          .png()
          .toBuffer();
      const tiles = [
        await crop(app.data as Uint8ClampedArray),
        await crop(mix.data as Uint8ClampedArray),
        await crop(paint),
      ];
      const legend = Buffer.from(
        `<svg width="${cw * 9 + 20}" height="40" xmlns="http://www.w3.org/2000/svg"><rect width="100%" height="100%" fill="white"/>${CAUSES.map(
          (c, n) =>
            `<rect x="${10 + n * 130}" y="12" width="16" height="16" fill="rgb(${COLOUR[c].join(',')})"/><text x="${32 + n * 130}" y="26" font-size="16" font-family="sans-serif">${c}</text>`,
        ).join(
          '',
        )}<text x="${10 + 6 * 130}" y="26" font-size="14" font-family="sans-serif">${row.id} (지금 앱 | mix2 | 원인)</text></svg>`,
      );
      const name = (row.id as string).replace(/\//g, '_');
      await sharp({
        create: { width: cw * 9 + 20, height: ch * 3 + 50, channels: 3, background: '#ffffff' },
      })
        .composite([
          { input: legend, left: 0, top: 0 },
          ...tiles.map((t2, n) => ({ input: t2, left: n * (cw * 3 + 10), top: 45 })),
        ])
        .png()
        .toFile(`docs/plans/pictures/hose-3d/causes/${name}.png`);
    }
  }
}
const table = Object.fromEntries(
  Object.entries(totals).map(([stage, c]) => [
    stage,
    Object.fromEntries(
      Object.entries(c).map(([k, v]) => [k, { groups: v.groups, px: v.px, scenes: v.scenes.size }]),
    ),
  ]),
);
writeFileSync('test-results/hose-3d-20261208/causes-152.json', JSON.stringify({ table, rows: out }, null, 1));
console.log(JSON.stringify(table, null, 1));
