/**
 * Step 141 1·2절 (docs/remain-ideas-20261207.md), no AI call: 4-a and 4-d on the saved Cloudflare answers
 * whose prompts equal today's app (tests/recheck/prompts.ts, 17/17). For each wall / floor region
 * (scenes/<s>/mask.png, value = region number) in the 3D input, the AI original (raw/) and the final
 * (refined-d134/ when present, else refined/): median L* and C*, and the share of pixels more than 15 L*
 * above the region's median (a bright spot: a reflection or a light). Pixels within 6 px of a region
 * edge are skipped. "broad": the share of region pixels whose 25×25 box mean L* (region pixels only) is
 * more than 8 above the region's median box mean — a wide light patch or reflection, not grout.
 *   [RAW_TREES=<tree>,…] [RAW_OUT=<json>] npx tsx tests/remain-ideas/measure-raw.ts
 */
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { lab } from '../hole-trace/measure';

const TREES = (
  process.env.RAW_TREES ?? 'olive-dark-cf-20261125/cur,room-depth-20261123/cf/app,big-fixture-20261124/cf/app'
).split(',');
const median = (xs: number[]) => (xs.length ? [...xs].sort((a, b) => a - b)[xs.length >> 1] : NaN);
const rgba = async (f: string) => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
const hex = (h: string) =>
  lab(parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16));
const rows: Record<string, unknown>[] = [];
for (const tree of TREES) {
  const root = join('test-results', tree);
  for (const file of readdirSync(join(root, 'raw')).filter((f) => f.endsWith('.png'))) {
    const scene = file.replace(/-\d+\.png$/, '');
    const sd = join(root, 'scenes', scene);
    if (!existsSync(join(sd, 'mask.png'))) continue;
    const regions = JSON.parse(readFileSync(join(sd, 'regions.json'), 'utf8')).regions as { kind: string }[];
    const prompt = readFileSync(join(sd, 'prompt.txt'), 'utf8');
    const mask = await sharp(join(sd, 'mask.png')).raw().toBuffer({ resolveWithObject: true });
    const MW = mask.info.width,
      MH = mask.info.height,
      MC = mask.info.channels;
    const finalDir = existsSync(join(root, 'refined-d134', file)) ? 'refined-d134' : 'refined';
    const pics = {
      input: await rgba(join(sd, 'input.png')),
      raw: await rgba(join(root, 'raw', file)),
      final: existsSync(join(root, finalDir, file)) ? await rgba(join(root, finalDir, file)) : undefined,
    };
    // Region number at a mask pixel, and whether it is 6+ px inside its region.
    const reg = (x: number, y: number) => mask.data[(y * MW + x) * MC];
    const inner = (x: number, y: number) => {
      const r = reg(x, y);
      if (r === 0 || r === 255) return 0;
      for (const [dx, dy] of [
        [6, 0],
        [-6, 0],
        [0, 6],
        [0, -6],
      ]) {
        const nx = x + dx,
          ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= MW || ny >= MH || reg(nx, ny) !== r) return 0;
      }
      return r;
    };
    for (let r = 1; r <= regions.length; r++) {
      const kind = regions[r - 1].kind;
      const out: Record<string, unknown> = { tree, scene, file, region: r, kind };
      for (const [k, p] of Object.entries(pics)) {
        if (!p) continue;
        const W = p.info.width,
          H = p.info.height;
        const Ls: number[] = [],
          Cs: number[] = [];
        for (let y = 0; y < H; y += 2)
          for (let x = 0; x < W; x += 2) {
            const mx = Math.min(MW - 1, Math.round((x * MW) / W)),
              my = Math.min(MH - 1, Math.round((y * MH) / H));
            if (inner(mx, my) !== r) continue;
            const i = (y * W + x) * 4;
            const [l, a, b] = lab(p.data[i], p.data[i + 1], p.data[i + 2]);
            Ls.push(l);
            Cs.push(Math.hypot(a, b));
          }
        const m = median(Ls);
        // Broad light: 25×25 mean of the region's own L* (every pixel, not every second).
        const Lr = new Float32Array(W * H).fill(NaN);
        for (let y = 0; y < H; y++)
          for (let x = 0; x < W; x++) {
            const mx = Math.min(MW - 1, Math.round((x * MW) / W)),
              my = Math.min(MH - 1, Math.round((y * MH) / H));
            if (inner(mx, my) !== r) continue;
            const i = (y * W + x) * 4;
            Lr[y * W + x] = lab(p.data[i], p.data[i + 1], p.data[i + 2])[0];
          }
        const means: number[] = [];
        const R = Math.round((12 * W) / 992);
        for (let y = 0; y < H; y += 4)
          for (let x = 0; x < W; x += 4) {
            if (Number.isNaN(Lr[y * W + x])) continue;
            let s = 0,
              c = 0;
            for (let yy = Math.max(0, y - R); yy <= Math.min(H - 1, y + R); yy += 2)
              for (let xx = Math.max(0, x - R); xx <= Math.min(W - 1, x + R); xx += 2) {
                const v = Lr[yy * W + xx];
                if (!Number.isNaN(v)) {
                  s += v;
                  c++;
                }
              }
            means.push(s / c);
          }
        const mm = median(means);
        const broad = +((means.filter((v) => v > mm + 8).length / Math.max(1, means.length)) * 100).toFixed(
          2,
        );
        out[k] = {
          broad,
          n: Ls.length,
          L: +m.toFixed(1),
          C: +median(Cs).toFixed(1),
          bright: +((Ls.filter((v) => v > m + 15).length / Math.max(1, Ls.length)) * 100).toFixed(2),
        };
      }
      // The design colour the prompt names for this kind (first "#xxxxxx" after "Floor:" or the wall line).
      const line = prompt
        .split(/(?=Floor:|Left wall|Back wall|Right wall)/)
        .find((s) => (kind === 'floor' ? s.startsWith('Floor:') : /wall/i.test(s.slice(0, 40))));
      const h = line?.match(/#[0-9a-f]{6}/i)?.[0];
      if (h) {
        const [l, a, b] = hex(h);
        out.design = {
          hex: h,
          L: +l.toFixed(1),
          C: +Math.hypot(a, b).toFixed(1),
          name: line!.match(/: ([a-z ]+) \(#/i)?.[1],
        };
      }
      rows.push(out);
    }
  }
}
writeFileSync(
  process.env.RAW_OUT ?? 'test-results/remain-ideas/measure-raw.json',
  JSON.stringify(rows, null, 1),
);
for (const r of rows) {
  const f = (k: string) => {
    const v = r[k] as { L: number; C: number; broad: number } | undefined;
    return v ? `${k} L${v.L} C${v.C} wide${v.broad}%` : '';
  };
  const d = r.design as { hex: string; C: number; name: string } | undefined;
  console.log(
    `${String(r.scene).padEnd(16)} ${String(r.file).slice(-10, -4)} ${r.kind} ${d ? `${d.name} ${d.hex} C${d.C}` : ''} | ${f('input')} | ${f('raw')} | ${f('final')}`,
  );
}
