/**
 * Step 183 (docs/grout-colour-20261223.md 1.1), no AI call: per wall and floor of a saved answer, the share of the
 * design's grout colour, grout lightness and pattern colour the picture shows, its broad colour blotches and its
 * mean colour difference.
 *   npx tsx tests/grout-colour/measure-183.ts --name app [--dir refined-s182default | --saved g2] [--trees …] [--part 1/8]
 *   npx tsx tests/grout-colour/measure-183.ts --sum app[,g2,…]
 * --dir: the tree's folder; --saved: test-results/grout-colour/<name>/<label>/. Output: test-results/grout-colour/measure-<name>-<part>.json
 */
import { existsSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { projectCapture, rgbToLab, type Pixels } from '../../src/lib/ai-export/color';
import { blurInside, LIGHT_BLUR } from '../../src/lib/ai-export/joints';
import { answers, json, gray, quantile, rgba, type Answer } from './scene-183';

const APP = 'refined-s182default';
const OUT = 'test-results/grout-colour';
const LINE = 6,
  DIFF = 4,
  MIN = 80,
  FACE = 4000,
  RIM = 6,
  FIXTURE = 16,
  BLOTCH = 3;
export type Face = {
  label: string;
  id: string;
  face: string;
  kind: string;
  tile: string;
  px: number;
  /** Grout: pixels and share left, by colour (a*, b*) and by lightness. */
  lineN: number;
  line: number | null;
  lightN: number;
  light: number | null;
  patternN: number;
  pattern: number | null;
  p99: number;
  area: number;
  mean: number;
};

/** Pixels within `by` (Chebyshev) of `set`. */
function grown(set: Uint8Array, w: number, h: number, by: number) {
  const run = (from: Uint8Array, horizontal: boolean) => {
    const to = new Uint8Array(w * h);
    for (let line = 0; line < (horizontal ? h : w); line++) {
      const start = horizontal ? line * w : line,
        step = horizontal ? 1 : w,
        length = horizontal ? w : h;
      let last = -1e9;
      for (let i = 0; i < length; i++) {
        if (from[start + i * step]) last = i;
        if (i - last <= by) to[start + i * step] = 1;
      }
      last = 1e9;
      for (let i = length - 1; i >= 0; i--) {
        if (from[start + i * step]) last = i;
        if (last - i <= by) to[start + i * step] = 1;
      }
    }
    return to;
  };
  return run(run(set, true), false);
}
export const labPlanes = (p: Pixels) => {
  const n = p.width * p.height;
  const out = [new Float32Array(n), new Float32Array(n), new Float32Array(n)];
  for (let i = 0; i < n; i++) {
    const v = rgbToLab(p.data[i * 4], p.data[i * 4 + 1], p.data[i * 4 + 2]);
    for (let c = 0; c < 3; c++) out[c][i] = v[c];
  }
  return out;
};

export async function readDesign({ root, id, dir }: Answer) {
  const faces = join(root, `${APP}-faces`, `${id}.json`),
    outline = join(root, `${APP}-outline`, `${id}.png`);
  if (!existsSync(faces) || !existsSync(outline)) return;
  const { frame } = json<{ frame: { dx: number; dy: number; aligned: boolean } }>(faces);
  if (!frame.aligned) return;
  const original = await rgba(join(root, 'original', `${id}.png`));
  const { width: w, height: h } = original,
    n = w * h;
  const { layout } = json<{ layout: Parameters<typeof projectCapture>[1] }>(join(dir, 'layout.json'));
  const { regions } = json<{ regions: { key: string; kind: string }[] }>(join(dir, 'regions.json'));
  const moved = async (name: string): Promise<Pixels> => {
    const from = projectCapture(await rgba(join(dir, name)), layout, { width: w, height: h });
    const data = new Uint8ClampedArray(n * 4);
    for (let i = 0; i < n; i++) {
      const x = Math.max(0, Math.min(w - 1, (i % w) - frame.dx)),
        y = Math.max(0, Math.min(h - 1, ((i / w) | 0) - frame.dy));
      for (let c = 0; c < 4; c++) data[i * 4 + c] = from.data[(y * w + x) * 4 + c];
    }
    return { width: w, height: h, data };
  };
  const [design, behind, joints] = [
    await moved('soft.png'),
    await moved('behind.png'),
    await moved('joints.png'),
  ];
  const saved = await gray(outline);
  const label = saved.map((v) => (v === 255 ? 255 : Math.round(v / 40)));
  const lines = new Uint8Array(n);
  for (let i = 0; i < n; i++)
    if ([0, 1, 2].some((c) => Math.abs(joints.data[i * 4 + c] - behind.data[i * 4 + c]) > LINE)) lines[i] = 1;
  return { w, h, n, regions, design, label, lines, frame, original };
}

export async function measureFaces(
  answer: Answer,
  picture: Pixels,
  read?: Awaited<ReturnType<typeof readDesign>>,
) {
  const scene = read ?? (await readDesign(answer));
  if (!scene) return;
  const { w, h, n, regions, design, label, lines } = scene;
  const D = labPlanes(design),
    F = labPlanes(picture);
  const radius = Math.max(2, Math.round(w * LIGHT_BLUR));
  const fixtures = grown(
    label.map((v) => (v === 255 ? 1 : 0)),
    w,
    h,
    FIXTURE,
  );
  const nearLines = grown(lines, w, h, 2);
  const spec = json<{ wall: string; floor: string }>(join(answer.dir, 'spec.json'));
  const out: (Face & { at: Uint8Array })[] = [];
  regions.forEach((region, index) => {
    const others = grown(
      label.map((v) => (v === index + 1 || v === 255 ? 0 : 1)),
      w,
      h,
      RIM,
    );
    const at = new Uint8Array(n);
    let px = 0;
    for (let i = 0; i < n; i++)
      if (label[i] === index + 1 && !others[i] && !fixtures[i]) {
        at[i] = 1;
        px++;
      }
    if (px < FACE) return;
    const tile = Float32Array.from(at, (v, i) => (v && !lines[i] ? 1 : 0)),
      all = Float32Array.from(at);
    const off = (planes: Float32Array[]) =>
      planes.map((p) => {
        const { mean } = blurInside(p, tile, w, h, radius);
        return p.map((v, i) => v - mean[i]);
      });
    const vD = off(D),
      vF = off(F);
    const share = (channels: number[], where: (i: number) => boolean) => {
      let top = 0,
        bottom = 0,
        count = 0;
      for (let i = 0; i < n; i++) {
        if (!at[i] || !where(i)) continue;
        const size = channels.reduce((s, c) => s + vD[c][i] ** 2, 0);
        if (size < DIFF * DIFF) continue;
        count++;
        bottom += size;
        for (const c of channels) top += vD[c][i] * vF[c][i];
      }
      return [count, count >= MIN ? top / bottom : null] as const;
    };
    const [lineN, line] = share([1, 2], (i) => !!lines[i]),
      [lightN, light] = share([0], (i) => !!lines[i]),
      [patternN, pattern] = share([1, 2], (i) => !nearLines[i]);
    const wide = [1, 2].map(
      (c) =>
        blurInside(
          F[c].map((v, i) => v - D[c][i]),
          all,
          w,
          h,
          radius,
        ).mean,
    );
    const sample = wide.map((p) => {
      const v: number[] = [];
      for (let i = 0; i < n; i++) if (at[i]) v.push(p[i]);
      return v;
    });
    const mid = sample.map((v) => quantile(v, 0.5));
    const size = sample[0].map((a, i) => Math.hypot(a - mid[0], sample[1][i] - mid[1]));
    let da = 0,
      db = 0;
    for (let i = 0; i < n; i++)
      if (at[i]) {
        da += F[1][i] - D[1][i];
        db += F[2][i] - D[2][i];
      }
    out.push({
      label: answer.label,
      id: answer.id,
      face: region.key,
      kind: region.kind,
      tile: (region.kind === 'floor' ? spec.floor : spec.wall).slice(0, 8),
      px,
      lineN,
      line,
      lightN,
      light,
      patternN,
      pattern,
      p99: quantile(size, 0.99),
      area: size.filter((v) => v > BLOTCH).length / px,
      mean: Math.hypot(da, db) / px,
      at,
    });
  });
  return out;
}

const TILE_NAME: Record<string, string> = {
  '9d4e3ac5': '올리브',
  '1997a51c': '검정',
  '8e8c1545': '베이지',
  '21ddf554': '흰',
  c6aa6574: '회색',
  '591b59df': '돌',
  '5116d801': '나뭇결A',
  '881e5b6f': '나뭇결B',
  cf6c5ffa: '유리 모자이크',
  '686017c9': '초록 모자이크',
  '3b9697c4': '갈색 벽돌',
  '24dda1b9': '베이지 모자이크',
  '07a6094f': '베이지 돌',
  cca8e7b2: '베이지 나뭇결',
};
export const tileName = (id: string) => TILE_NAME[id] ?? id;
export function readRows(name: string): Face[] {
  const pattern = new RegExp(`^measure-${name}-\\d+\\.json$`);
  return readdirSync(OUT)
    .filter((f) => pattern.test(f))
    .flatMap((f) => json<Face[]>(join(OUT, f)));
}
const arg = (name: string, fallback = '') => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
if (process.argv[1]?.replace(/\\/g, '/').endsWith('measure-183.ts')) {
  if (arg('sum')) {
    const trees = arg('trees').split(',').filter(Boolean);
    for (const name of arg('sum').split(',')) {
      const rows = readRows(name).filter((r) => !trees.length || trees.includes(r.label));
      const groups = new Map<string, Face[]>();
      const add = (key: string, r: Face) => groups.set(key, [...(groups.get(key) ?? []), r]);
      for (const r of rows) {
        add(r.label.endsWith('cf') ? '= Cloudflare' : '= 로컬', r);
        add('= 모두', r);
        if (!r.label.endsWith('cf')) add(`${r.kind === 'floor' ? '바닥' : '벽'} ${tileName(r.tile)}`, r);
      }
      console.log(
        `\n${name}: ${rows.length} faces, ${new Set(rows.map((r) => `${r.label}${r.id}`)).size} pictures`,
      );
      const share = (list: Face[], key: 'line' | 'light' | 'pattern') => {
        const v = list.flatMap((r) => (r[key] === null ? [] : [r[key]]));
        return `${quantile(v, 0.5).toFixed(2)} <0.5 ${v.filter((x) => x < 0.5).length}/${v.length}`;
      };
      for (const [key, list] of [...groups].sort())
        console.log(
          key,
          list.length,
          '| 줄 색',
          share(list, 'line'),
          '| 줄 L',
          share(list, 'light'),
          '| 무늬 색',
          share(list, 'pattern'),
          '| 얼룩 99%',
          quantile(
            list.map((r) => r.p99),
            0.5,
          ).toFixed(2),
          'max',
          Math.max(...list.map((r) => r.p99)).toFixed(1),
          '>1%',
          list.filter((r) => r.area > 0.01).length,
          '| 평균 차이',
          quantile(
            list.map((r) => r.mean),
            0.5,
          ).toFixed(2),
          'max',
          Math.max(...list.map((r) => r.mean)).toFixed(2),
        );
    }
  } else {
    const [part, parts] = arg('part', '1/1').split('/').map(Number);
    const rows: Face[] = [];
    let k = 0;
    for (const answer of answers(arg('trees').split(',').filter(Boolean))) {
      if (k++ % parts !== part - 1) continue;
      const file = arg('saved')
        ? join(OUT, arg('saved'), answer.label, answer.file)
        : join(answer.root, arg('dir', APP), answer.file);
      if (!existsSync(file)) continue;
      const faces = await measureFaces(answer, await rgba(file));
      for (const { at, ...face } of faces ?? []) {
        void at;
        rows.push(face);
      }
    }
    writeFileSync(join(OUT, `measure-${arg('name', 'app')}-${part}.json`), JSON.stringify(rows));
  }
}
