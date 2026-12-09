/**
 * Step 147 (docs/hose-3d-20261208.md 8절), no AI call: the app path's hose switch (tests/hose-3d/refine-147.mjs,
 * refined-s147off|band|mix) on the 42 hose answers and the 113 answers of steps 143–145.
 *   - off against today's app (refined-app / refined-s145app): bytes
 *   - band against the step-146 tool (check/band, the finished picture only): bytes, or changed pixels
 *   - mix against band: bytes per answer (a photo shower and no shower must be the same), changed pixels
 *   - the joined pixels (mix ≠ band): CIEDE2000 to the model's hose shown nearby (the median Lab of pixels
 *     within 24 px the model drew and mix shows, apart from their wall by more than 10 L*, not joined), for
 *     the joined colour and for the render's own colour there (no colour match)
 *   - refine time per answer (refineMs of refine-<rev>-s147<mode>.json)
 *   npx tsx tests/hose-3d/compare-147.ts
 *   dEClean (step 148): the same, the reference also off the design's lines (behind ring L* apart by more
 *   than 4, within 1 px), for this mix and (--tag s148) step 147's mix as dEOldClean
 *   --tag s148 (step 148): off and mix from refined-s148off|mix (mix2); band stays refined-s147band; each
 *   standard answer also counts the pixels mix2 changed against step 147's mix (refined-s147mix)
 * Output: test-results/hose-3d-20261208/compare-<tag>.json
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join } from 'node:path';
import sharp from 'sharp';
import { deltaE2000, projectCapture, rgbToLab, type Pixels } from '../../src/lib/ai-export/color';
import { fluxInputLayout } from '../../src/lib/ai-export/contract';
import { TREES } from '../limits-ideas/trees.mjs';

const HOSE = 'test-results/hose-3d-20261208';
const TAG = process.argv.includes('--tag') ? process.argv[process.argv.indexOf('--tag') + 1] : 's147';
const dirOf = (mode: string) => (mode === 'band' ? 'refined-s147band' : `refined-${TAG}${mode}`);
const trees: [string, string][] = [
  [join(process.cwd(), HOSE, 'app'), 'refined-app'],
  [join(process.cwd(), HOSE, 'cf'), 'refined-app'],
  ...[...(TREES as string[]), join(process.cwd(), 'test-results/remain-ideas/cf/app')].map(
    (t) => [t, 'refined-s145app'] as [string, string],
  ),
];
const key = (t: string) => t.split('test-results')[1].replace(/\\/g, '/').replace(/^\//, '');
const rgba = async (f: string): Promise<Pixels> => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : NaN);
const same = (a: string, b: string) => readFileSync(a).equals(readFileSync(b));
const out: Record<string, unknown> = {};
const counts = {
  total: 0,
  offSame: 0,
  noShower: 0,
  noShowerSame: 0,
  photo: 0,
  photoMixIsBand: 0,
  mixChanged: 0,
};
const offDiff: string[] = [];
const bandVsTool: { id: string; px: number }[] = [];
const rows: Record<string, unknown>[] = [];
const times: Record<string, number[]> = { off: [], band: [], mix: [] };
for (const [tree, ref] of trees) {
  for (const mode of ['off', 'band', 'mix'] as const) {
    const f = join(dirname(tree), `refine-${basename(tree)}-${mode === 'band' ? 's147' : TAG}${mode}.json`);
    if (existsSync(f))
      for (const v of Object.values(
        JSON.parse(readFileSync(f, 'utf8')) as Record<string, { refineMs?: number }>,
      ))
        if (v.refineMs) times[mode].push(v.refineMs);
  }
  if (!existsSync(join(tree, dirOf('mix')))) continue;
  for (const file of readdirSync(join(tree, dirOf('off')))
    .filter((f) => f.endsWith('.png'))
    .sort()) {
    counts.total++;
    const id = `${key(tree)}/${file}`;
    const [off, band, mix] = ['off', 'band', 'mix'].map((m) => join(tree, dirOf(m), file));
    if (same(off, join(tree, ref, file))) counts.offSame++;
    else offDiff.push(id);
    const scene = file.replace(/-\d+\.png$/, '');
    const dir = join(tree, 'scenes', scene);
    const facts = (
      JSON.parse(readFileSync(join(dir, 'grounding.json'), 'utf8')) as {
        scene: { fixtures: { kind: string; facing?: string; sizeMm: number[] }[] };
      }
    ).scene.fixtures.filter((f) => f.kind === 'shower');
    if (!facts.length) {
      counts.noShower++;
      if (same(band, off) && same(mix, off)) counts.noShowerSame++;
      continue;
    }
    // The step-146 tool's band (written only where it changed something).
    const tool = join(HOSE, 'check', 'band', key(tree), file);
    const toolFile = existsSync(tool) ? tool : join(tree, ref, file);
    const [b, t] = await Promise.all([rgba(band), rgba(toolFile)]);
    let px = 0;
    for (let i = 0; i < b.width * b.height; i++)
      if ([0, 1, 2].some((c) => b.data[i * 4 + c] !== t.data[i * 4 + c])) px++;
    bandVsTool.push({ id, px });
    const photo = facts.every((f) => f.facing !== undefined || f.sizeMm[2] <= 20);
    if (photo) {
      counts.photo++;
      if (same(mix, band)) counts.photoMixIsBand++;
      continue;
    }
    if (same(mix, band)) {
      rows.push({ id, joined: 0 });
      continue;
    }
    counts.mixChanged++;
    // Joined pixels and their colour against the model's hose nearby.
    const [m, raw, cap] = await Promise.all([
      rgba(mix),
      rgba(join(tree, 'original', file)),
      rgba(join(dir, 'capture.png')),
    ]);
    const { dx, dy } = (
      JSON.parse(
        readFileSync(join(tree, `${dirOf('mix')}-faces`, file.replace(/\.png$/, '.json')), 'utf8'),
      ) as {
        frame: { dx: number; dy: number };
      }
    ).frame;
    const w = m.width,
      h = m.height;
    const layout = fluxInputLayout(cap.width, cap.height);
    const render = projectCapture(cap, layout, { width: w, height: h });
    const L = (p: Pixels, i: number) => rgbToLab(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2])[0];
    const ring = (p: Pixels, i: number) => {
      const x = i % w,
        y = (i / w) | 0;
      const v: number[] = [];
      for (let ddy = -15; ddy <= 15; ddy += 3)
        for (let ddx = -15; ddx <= 15; ddx += 3) {
          if (Math.max(Math.abs(ddx), Math.abs(ddy)) < 7) continue;
          const nx = x + ddx,
            ny = y + ddy;
          if (nx >= 0 && ny >= 0 && nx < w && ny < h) v.push(L(p, ny * w + nx));
        }
      return median(v);
    };
    // The design's lines (behind, shifted like the result): ring L* apart by more than 4, as hose-finish.
    const design = projectCapture(await rgba(join(dir, 'behind.png')), layout, { width: w, height: h });
    // Line or not, per pixel on demand (2 = unknown).
    const lineCache = new Uint8Array(w * h).fill(2);
    const isLineAt = (i: number) => {
      if (lineCache[i] !== 2) return lineCache[i];
      const x = i % w,
        y = (i / w) | 0;
      const u = (y - dy) * w + (x - dx);
      const line =
        x - dx >= 0 && x - dx < w && u >= 0 && u < w * h && Math.abs(L(design, u) - ring(design, u)) > 4;
      return (lineCache[i] = line ? 1 : 0);
    };
    const nearLine = (i: number) => {
      const x = i % w,
        y = (i / w) | 0;
      for (let ny = Math.max(0, y - 1); ny <= Math.min(h - 1, y + 1); ny++)
        for (let nx = Math.max(0, x - 1); nx <= Math.min(w - 1, x + 1); nx++)
          if (isLineAt(ny * w + nx)) return true;
      return false;
    };
    const measure = (m: Pixels, clean: boolean) => {
      const joined: number[] = [];
      for (let i = 0; i < w * h; i++)
        if ([0, 1, 2].some((c) => m.data[i * 4 + c] !== b.data[i * 4 + c])) joined.push(i);
      const isJoined = new Uint8Array(w * h);
      for (const i of joined) isJoined[i] = 1;
      // The model's hose shown near the joined pixels (within 24 px of any), sampled once.
      const near = new Uint8Array(w * h);
      for (const i of joined) {
        const x = i % w,
          y = (i / w) | 0;
        for (let ny = Math.max(0, y - 24); ny <= Math.min(h - 1, y + 24); ny += 1)
          for (let nx = Math.max(0, x - 24); nx <= Math.min(w - 1, x + 24); nx += 1) near[ny * w + nx] = 1;
      }
      const source: { x: number; y: number; lab: [number, number, number] }[] = [];
      for (let i = 0; i < w * h; i++) {
        if (!near[i] || isJoined[i]) continue;
        if (Math.abs(L(raw, i) - ring(raw, i)) <= 10 || Math.abs(L(m, i) - ring(m, i)) <= 10) continue;
        if (clean && nearLine(i)) continue;
        source.push({
          x: i % w,
          y: (i / w) | 0,
          lab: rgbToLab(m.data[i * 4], m.data[i * 4 + 1], m.data[i * 4 + 2]),
        });
      }
      const dJoined: number[] = [],
        dRender: number[] = [];
      for (const i of joined) {
        const x = i % w,
          y = (i / w) | 0;
        const pick = source.filter((s) => Math.abs(s.x - x) <= 24 && Math.abs(s.y - y) <= 24);
        if (pick.length < 8) continue;
        const target = [0, 1, 2].map((c) => median(pick.map((s) => s.lab[c]))) as [number, number, number];
        dJoined.push(deltaE2000(rgbToLab(m.data[i * 4], m.data[i * 4 + 1], m.data[i * 4 + 2]), target));
        const u = (y - dy) * w + (x - dx);
        if (u >= 0 && u < w * h)
          dRender.push(
            deltaE2000(rgbToLab(render.data[u * 4], render.data[u * 4 + 1], render.data[u * 4 + 2]), target),
          );
      }
      return { joined, dJoined, dRender };
    };
    const { joined, dJoined, dRender } = measure(m, false);
    const cleanNow = measure(m, true);
    // Against step 147's mix (step 148 only).
    let fromMix: number | undefined;
    let cleanOld: ReturnType<typeof measure> | undefined;
    const oldMix = join(tree, 'refined-s147mix', file);
    if (TAG !== 's147' && existsSync(oldMix)) {
      const o = await rgba(oldMix);
      fromMix = 0;
      cleanOld = measure(o, true);
      for (let i = 0; i < w * h; i++)
        if ([0, 1, 2].some((c) => m.data[i * 4 + c] !== o.data[i * 4 + c])) fromMix++;
    }
    const row = {
      ...(fromMix !== undefined ? { fromMix } : {}),
      dEMax: +Math.max(...dJoined).toFixed(1),
      id,
      joined: joined.length,
      measured: dJoined.length,
      dE: +median(dJoined).toFixed(1),
      dERender: +median(dRender).toFixed(1),
      // The reference without the design's lines (step 148), for this mix and step 147's.
      dEClean: +median(cleanNow.dJoined).toFixed(1),
      dECleanMax: cleanNow.dJoined.length ? +Math.max(...cleanNow.dJoined).toFixed(1) : NaN,
      measuredClean: cleanNow.dJoined.length,
      ...(cleanOld
        ? {
            dEOldClean: +median(cleanOld.dJoined).toFixed(1),
            dEOldCleanMax: cleanOld.dJoined.length ? +Math.max(...cleanOld.dJoined).toFixed(1) : NaN,
            dERenderClean: +median(cleanNow.dRender).toFixed(1),
          }
        : {}),
    };
    rows.push(row);
    console.log(JSON.stringify(row));
  }
}
const timing = Object.fromEntries(
  Object.entries(times).map(([k, v]) => [k, { n: v.length, median: median(v), max: Math.max(...v) }]),
);
Object.assign(out, { counts, offDiff, bandVsTool, rows, timing });
writeFileSync(join(HOSE, `compare-${TAG}.json`), JSON.stringify(out, null, 1));
console.log(JSON.stringify({ counts, offDiff, timing }, null, 1));
console.log('band 대 146 도구 바뀐 픽셀', bandVsTool.map((r) => r.px).join(' '));
