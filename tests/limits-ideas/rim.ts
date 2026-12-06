/**
 * Step 133 (docs/limits-ideas-20261206.md 9-b), no AI call: the faint grey rim line K1 leaves on the black-wall
 * basin (seen at 12×). A copy of tests/edge-line/count.ts with the darkness threshold as a parameter and an
 * optional fix written next to the run, so a lower K1 threshold can be looked at without touching the app:
 *
 *   RIM_DROP=10 npx tsx tests/limits-ideas/rim.ts <suffix> [--fix hard|soft] [--out <name>]
 *   - count: rim pixels at least RIM_DROP (default 20, = K1) darker than the colour stage and the inside;
 *   - --fix hard: those pixels take the colour stage's pixel (K1 with threshold RIM_DROP, applied after K1);
 *   - --fix soft: rim pixels 5..20 darker move toward the colour stage by (drop − 5) / 15 (a ramp, no cut).
 *   Fixed pictures: <tree>/refined-<out>/ (default out = <suffix>-rim<drop|soft>).
 * Output: test-results/limits-ideas/rim-<suffix>-<drop>.json and a table on stdout.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { CERAMIC_KINDS } from '../../src/lib/ai-export/fixture-light';
import { outlineCrops } from '../../src/lib/ai-export/fixture-outline';
import type { FluxScene } from '../../src/lib/ai-export/scene-contract';
import { SETS } from '../cutout-haze-2/sets.mjs';
import { lab } from '../render-paste/cause';
import { join as pjoin } from 'node:path';
import { ROOT } from '../side-tile-ai/paths.mjs';

export const DROP = Number(process.env.RIM_DROP ?? 20);
export const DARK_MIN = 8;
export const WALL_DARK = 35;
const INNER = 4;

const suffix = process.argv[2];
const base = undefined as string | undefined;
const fixArg = process.argv.indexOf('--fix');
const fix = fixArg > 0 ? (process.argv[fixArg + 1] as 'hard' | 'soft') : undefined;
const outArg = process.argv.indexOf('--out');
const fixOut = outArg > 0 ? process.argv[outArg + 1] : `${suffix}-rim${fix === 'soft' ? 'soft' : DROP}`;
if (!suffix) throw new Error('usage: rim.ts <suffix> [--fix hard|soft]');
let fixedAnswers = 0,
  fixedPixels = 0;
const TR = join(ROOT as string, 'test-results');
/** [tree root under test-results, log with the refine's verdict lines]. */
const TREES: [string, string][] = [
  ...[...SETS.dev, ...SETS.held].map(
    ([tree, rev]) =>
      [
        `${tree}/${rev}`,
        join(
          TR,
          'cutout-haze-2',
          suffix,
          `log-${SETS.dev.some(([t, r]) => t === tree && r === rev) ? 'dev' : 'held'}-${tree.replace(/\//g, '_')}-${rev}.txt`,
        ),
      ] as [string, string],
  ),
  ['basin-photo/app', join(ROOT as string, 'tmp', `bp-${suffix}.log`)],
  ['charcoal-20261205/app', join(ROOT as string, 'tmp', `ch-${suffix}.log`)],
];

type Verdict = { verdicts?: { fixture: number; kind: string; used: boolean }[]; metal?: number[] };
const verdictsOf = (log: string) => {
  const out = new Map<string, Verdict>();
  for (const line of readFileSync(log, 'utf8').split('\n')) {
    const m = line.match(/^(\S+) (\S+) (\{.*\})\r?$/);
    if (m) out.set(m[2], JSON.parse(m[3]) as Verdict);
  }
  return out;
};
const rgb = async (file: string) => {
  const { data, info } = await sharp(file).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8Array(data) };
};
const grey = async (file: string) => new Uint8Array(await sharp(file).extractChannel(0).raw().toBuffer());
const lightness = (p: { data: Uint8Array }, n: number) => {
  const L = new Float32Array(n);
  for (let i = 0; i < n; i++) L[i] = lab(p.data[i * 3], p.data[i * 3 + 1], p.data[i * 3 + 2])[0];
  return L;
};

const rows = [];
let answers = 0,
  differ = 0,
  changed = 0,
  offRim = 0;
for (const [tree, log] of TREES) {
  const root = join(TR, tree);
  if (!existsSync(log)) {
    console.log(`${tree}: no log ${log}`);
    continue;
  }
  const verdicts = verdictsOf(log);
  for (const file of readdirSync(join(root, `refined-${suffix}`)).filter((f) => f.endsWith('.png'))) {
    const id = file.replace(/\.png$/, '');
    const v = verdicts.get(id);
    const scene = id.replace(/-\d+$/, '');
    const { scene: facts } = JSON.parse(
      readFileSync(join(root, 'scenes', scene, 'grounding.json'), 'utf8'),
    ) as {
      scene: FluxScene;
    };
    const fixtures = facts.fixtures ?? [];
    const final = await rgb(join(root, `refined-${suffix}`, file));
    const { width, height } = final;
    const n = width * height;
    const outlineFile = join(root, `refined-${suffix}-outline`, file);
    const outline = existsSync(outlineFile) ? await grey(outlineFile) : new Uint8Array(n);
    const face = (i: number) => outline[i] !== 255 && outline[i] !== 0;
    // Steps from the nearest face pixel (up to 8).
    const dist = new Uint8Array(n).fill(255);
    let front: number[] = [];
    for (let i = 0; i < n; i++)
      if (face(i)) {
        dist[i] = 0;
        front.push(i);
      }
    for (let step = 1; step <= 8 && front.length; step++) {
      const next: number[] = [];
      for (const i of front)
        for (const j of [i - 1, i + 1, i - width, i + width]) {
          if (j < 0 || j >= n || dist[j] !== 255) continue;
          dist[j] = step;
          next.push(j);
        }
      front = next;
    }
    // Rims of every used ceramic cut-out (for the changed-pixel check).
    const rimAll = new Uint8Array(n);
    const used = (v?.verdicts ?? []).filter(
      (f) => f.used && CERAMIC_KINDS.includes(f.kind as never) && !(v?.metal ?? []).includes(f.fixture),
    );
    const raw = await sharp(join(root, 'original', file)).metadata();
    const crops = outlineCrops(fixtures, { width: raw.width!, height: raw.height! });
    // The lightness step writes no picture when it changed nothing: then it is the colour stage.
    const colourFile = join(root, `refined-${suffix}-colour`, file);
    const stageOf = async (name: string, fallback: Float32Array) => {
      const f = join(root, `refined-${suffix}-${name}`, file);
      return existsSync(f) ? lightness(await rgb(f), n) : fallback;
    };
    let stages: { colour: Float32Array; light: Float32Array; edges: Float32Array } | undefined;
    if (existsSync(colourFile)) {
      const colour = lightness(await rgb(colourFile), n);
      const light = await stageOf('light', colour);
      stages = { colour, light, edges: await stageOf('edges', light) };
    }
    const Lf = lightness(final, n);
    const fixed = fix ? new Uint8Array(final.data) : undefined;
    let fixedHere = 0;
    const colourRgb = fix && existsSync(colourFile) ? (await rgb(colourFile)).data : undefined;
    for (const f of used) {
      const crop = crops.find((c) => c.fixture === f.fixture);
      const cutFile = join(root, 'cuts', `${id}-${f.fixture}.png`);
      if (!crop || !existsSync(cutFile)) continue;
      const cut = await sharp(cutFile).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
      const alpha = new Uint8Array(n);
      for (let y = 0; y < crop.height; y++)
        for (let x = 0; x < crop.width; x++) {
          const sx = Math.min(cut.info.width - 1, Math.floor(((x + 0.5) * cut.info.width) / crop.width)),
            sy = Math.min(cut.info.height - 1, Math.floor(((y + 0.5) * cut.info.height) / crop.height));
          alpha[(crop.top + y) * width + crop.left + x] = cut.data[(sy * cut.info.width + sx) * 4 + 3];
        }
      const mine = (i: number) => outline[i] === 255 && alpha[i] > 0;
      let wallSum = 0,
        wallN = 0,
        rim = 0,
        dark = 0;
      const step = { light: 0, edges: 0, body: 0 };
      for (let i = 0; i < n; i++) {
        if (mine(i) && dist[i] >= 1 && dist[i] <= 2) rimAll[i] = 1;
        if (!stages) continue;
        if (face(i)) {
          // Within 6 px of this fixture.
          const x = i % width,
            y = Math.floor(i / width);
          let near = false;
          for (let dy = -6; dy <= 6 && !near; dy++)
            for (let dx = -6; dx <= 6 && !near; dx++) {
              const xx = x + dx,
                yy = y + dy;
              if (xx >= 0 && yy >= 0 && xx < width && yy < height && mine(yy * width + xx)) near = true;
            }
          if (near) {
            wallSum += Lf[i];
            wallN++;
          }
          continue;
        }
        if (!mine(i) || dist[i] < 1 || dist[i] > 2) continue;
        rim++;
        const x = i % width,
          y = Math.floor(i / width);
        let s = 0,
          m = 0;
        for (let dy = -INNER; dy <= INNER; dy++)
          for (let dx = -INNER; dx <= INNER; dx++) {
            const xx = x + dx,
              yy = y + dy;
            if (xx < 0 || yy < 0 || xx >= width || yy >= height) continue;
            const j = yy * width + xx;
            if (mine(j) && alpha[j] >= 128 && dist[j] >= 4) {
              s += Lf[j];
              m++;
            }
          }
        if (!m) continue;
        if (fixed && colourRgb) {
          const drop = Math.min(stages.colour[i] - Lf[i], s / m - Lf[i]);
          const w = fix === 'soft' ? Math.max(0, Math.min(1, (drop - 5) / 15)) : drop >= DROP ? 1 : 0;
          if (w > 0) {
            for (let c = 0; c < 3; c++)
              fixed[i * 3 + c] = Math.round(
                final.data[i * 3 + c] + w * (colourRgb[i * 3 + c] - final.data[i * 3 + c]),
              );
            fixedHere++;
          }
        }
        if (Lf[i] > stages.colour[i] - DROP || Lf[i] > s / m - DROP) continue;
        dark++;
        const fall = {
          light: stages.colour[i] - stages.light[i],
          edges: stages.light[i] - stages.edges[i],
          body: stages.edges[i] - Lf[i],
        };
        const worst = (Object.keys(fall) as (keyof typeof fall)[]).reduce((a, b) =>
          fall[b] > fall[a] ? b : a,
        );
        step[worst]++;
      }
      if (stages)
        rows.push({
          tree,
          id,
          fixture: f.fixture,
          kind: f.kind,
          wall: +(wallSum / Math.max(1, wallN)).toFixed(1),
          rim,
          dark,
          line: dark >= DARK_MIN,
          step,
        });
    }
    if (fix) {
      const dir = pjoin(root, `refined-${fixOut}`);
      mkdirSync(dir, { recursive: true });
      if (fixed && fixedHere) {
        await sharp(Buffer.from(fixed), { raw: { width, height, channels: 3 } })
          .png()
          .toFile(pjoin(dir, file));
        fixedAnswers++;
        fixedPixels += fixedHere;
        console.log(`fixed ${tree} ${id}: ${fixedHere} px`);
      } else copyFileSync(join(root, `refined-${suffix}`, file), pjoin(dir, file));
    }
    if (base && existsSync(join(root, `refined-${base}`, file))) {
      answers++;
      const other = await rgb(join(root, `refined-${base}`, file));
      let d = 0;
      for (let i = 0; i < n; i++) {
        if (
          final.data[i * 3] === other.data[i * 3] &&
          final.data[i * 3 + 1] === other.data[i * 3 + 1] &&
          final.data[i * 3 + 2] === other.data[i * 3 + 2]
        )
          continue;
        d++;
        if (!rimAll[i]) offRim++;
      }
      if (d) differ++;
      changed += d;
    }
  }
}
mkdirSync(join(TR, 'limits-ideas'), { recursive: true });
writeFileSync(join(TR, 'limits-ideas', `rim-${suffix}-${DROP}.json`), JSON.stringify(rows, null, 1));
if (fix) console.log(`fix ${fix} → refined-${fixOut}: ${fixedAnswers} answers, ${fixedPixels} px`);
for (const r of rows.filter((r) => r.dark > 0))
  console.log(
    `${(r.tree.split('/')[0].slice(0, 14) + ' ' + r.id + ' #' + r.fixture + ' ' + r.kind).padEnd(60)} wall ${String(r.wall).padStart(5)} rim ${r.rim} dark ${r.dark}${r.line ? ' LINE' : ''} light ${r.step.light} edges ${r.step.edges} body ${r.step.body}`,
  );
for (const [name, test] of [
  ['dark wall', (w: number) => w < WALL_DARK],
  ['light wall', (w: number) => w >= WALL_DARK],
] as const) {
  const set = rows.filter((r) => test(r.wall));
  const lines = set.filter((r) => r.line);
  const sum = (k: 'light' | 'edges' | 'body') => set.reduce((a, r) => a + r.step[k], 0);
  console.log(
    `${name}: ${set.length} fixtures, line ${lines.length}, dark pixels ${set.reduce((a, r) => a + r.dark, 0)} (light ${sum('light')}, edges ${sum('edges')}, body ${sum('body')})`,
  );
}
if (base)
  console.log(
    `${suffix} vs ${base}: ${answers} answers, ${differ} differ, ${changed} pixels changed, ${offRim} of them off the rims of used cut-outs`,
  );
