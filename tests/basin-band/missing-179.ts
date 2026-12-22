/**
 * Step 179 (backlog 50, docs/basin-band-20261223.md 1절), no AI call: the render pixels a ceramic put back as
 * the render's (fixture-shape.ts pasteRenderFixtures) lacks because its owner is looked up with the fixtures'
 * boxes as they are on a mask moved by the model's shift. The refine is re-run in node on the saved answers
 * and cut-outs.
 *   place    of a pasted fixture: its pixels in the render's own mask by the boxes (fixtureMask), then moved
 *            by the shift (dx, dy)
 *   missing  a place pixel whose owner on the moved mask by the unmoved boxes is another (`other`) or none
 *   band     a place pixel, no other fixture in front of it, whose colour in the finished picture less the
 *            render's (moved) is more than 3 (L*, a* or b*) off that difference's median over the place
 *   why      metal (metal or recoloured), reshaped, empty (EMPTY_CUT_BASIN)
 * With --modes b1 (tuning.pasteBoxes; `why` is then not told apart), per mode against the app: missing, band, the pixels changed: outside
 * every pasted place grown 4 px (`far`; `farHose` of them in a shower's box grown 8 px), on another fixture in
 * front (`covered`), and off the render's fixtures nearer to / farther from the render (moved) than the app
 * (`nearer`, `farther`, mean channel difference by more than 1).
 * --habit: every aligned picture with a shift, no refine: moved fixture pixels whose owner by the unmoved
 * boxes is another or none, for the ceramics' and for all kinds' boxes (the same look-up in other steps).
 *   npx tsx tests/basin-band/missing-179.ts [--trees a,b] [--part 1/4] [--modes b1] [--habit] [--tag x]
 *     [--save <dir>]  (the finished pictures, <dir>/<tree>/<mode>/<id>.png)
 * Output: test-results/basin-band/missing-<tag>.json
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import {
  FIXTURE_REGION,
  framing,
  projectCapture,
  projectMask,
  rgbToLab,
  shiftMask,
  type Pixels,
  type RegionMask,
} from '../../src/lib/ai-export/color';
import type { FluxInputLayout } from '../../src/lib/ai-export/contract';
import { refineCurrentResult, type RefineTuning } from '../../src/lib/ai-export/current-refine';
import { CERAMIC_KINDS, fixtureMask } from '../../src/lib/ai-export/fixture-light';
import { outlineCrops, type Cut } from '../../src/lib/ai-export/fixture-outline';
import { FLUX_FIXTURE_KINDS, type FluxFixture } from '../../src/lib/ai-export/scene-contract';

const arg = (name: string, fallback = '') => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const TAG = arg('tag', 'app');
const MODES = arg('modes').split(',').filter(Boolean);
const HABIT = process.argv.includes('--habit');
const SAVE = arg('save');
const [PART, PARTS] = arg('part', '1/1').split('/').map(Number);
const ONLY = arg('trees').split(',').filter(Boolean);
const HOSE = [
  ['155', '20261208/app'],
  ['155cf', '20261208/cf'],
  ['150', '20261209/app'],
  ['153', '20261210/app'],
  ['155155', '20261211/app'],
  ['156156', '20261212/app'],
  ['158158', '20261213/app'],
  ['159159', '20261214/app'],
  ['160160', '20261215/app'],
  ['162162', '20261216/app'],
  ['164164', '20261217/app'],
  ['166166', '20261218/app'],
  ['168168', '20261219/app'],
  ['170170', '20261220/app'],
  ['171171', '20261221/app'],
  ['173173', '20261222/app'],
  ['176176', '20261224/app'],
  ['177177', '20261225/app'],
  ['177178', '20261226/app'],
  ['179179', '20261227/app'],
].map(([label, tree]) => [label, `hose-3d-${tree}`]);
const OTHER = [
  'basin-photo/app',
  'basin-photo-c1/app',
  'basin-photo-cf/app',
  'basin-photo-cf-c1/app',
  'basin-shape-20261124/app',
  'big-fixture-20261124/app',
  'charcoal-20261205/app',
  'cutout-held-20261126/app',
  'thin-basin/app',
  'olive-name-20261124/cur',
  'olive-name-20261124/n1',
  'olive-name-20261124/n2',
  'side-tile-ai-20261121/after',
  'photo-colour-20261126/cur',
  'olive-spot/local',
].map((t) => [t.replace(/\/(app|cur|after|local)$/, ''), t]);
const TREES = [...HOSE, ...OTHER].filter(
  ([label, tree]) => (!ONLY.length || ONLY.includes(label)) && existsSync(join('test-results', tree)),
);

const rgba = async (f: string): Promise<Pixels> => {
  const { data, info } = await sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { width: info.width, height: info.height, data: new Uint8ClampedArray(data) };
};
const gray = async (f: string) => new Uint8Array(await sharp(f).extractChannel(0).raw().toBuffer());
const json = <T>(f: string) => JSON.parse(readFileSync(f, 'utf8')) as T;
const median = (a: number[]) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0);

export type Measure = {
  missing: number;
  missingOther: number;
  band: number;
  bandMissing: number;
  changed: number;
  far: number;
  farHose: number;
  covered: number;
  nearer: number;
  farther: number;
  ms: number;
};
type Row = {
  tree: string;
  id: string;
  dx: number;
  dy: number;
  kinds: string[];
  faces: string[];
  why?: string;
  place?: number;
  /** The hose trees: the app re-run here is the saved picture (refined-s178default). */
  same?: boolean;
  m: Record<string, Measure>;
  habit?: { ceramic: { none: number; other: number }; all: { none: number; other: number } };
};
const rows: Row[] = [];
let seen = 0;
for (const [label, tree] of TREES) {
  const root = join('test-results', tree);
  for (const file of readdirSync(join(root, 'raw')).filter((f) => f.endsWith('.png'))) {
    if (seen++ % PARTS !== PART - 1) continue;
    const id = file.slice(0, -4);
    const dir = join(root, 'scenes', id.replace(/-\d+$/, ''));
    if (!existsSync(join(root, 'original', file)) || !existsSync(join(dir, 'grounding.json'))) continue;
    const fixtures =
      json<{ scene: { fixtures?: FluxFixture[] } }>(join(dir, 'grounding.json')).scene.fixtures ?? [];
    if (!fixtures.length) continue;
    const raw = await rgba(join(root, 'original', file));
    const { width: w, height: h } = raw;
    const n = w * h;
    const size = { width: w, height: h };
    const { layout } = json<{ layout: FluxInputLayout }>(join(dir, 'layout.json'));
    const maskAt = async (name: string, regions: string): Promise<RegionMask> => ({
      ...json<Omit<RegionMask, 'data'>>(join(dir, regions)),
      data: await gray(join(dir, `${name}.png`)),
      outside: await gray(join(dir, `${name}-outside.png`)),
    });
    const capture = await rgba(join(dir, 'capture.png'));
    const mask = await maskAt('mask', 'regions.json');
    const frame = framing(projectCapture(capture, layout, size), raw);
    if (!frame.aligned) continue;
    const { dx, dy } = frame;
    const still = projectMask(mask, layout, size);
    const moved = shiftMask(still, dx, dy);
    const from = (i: number) => {
      const x = (i % w) - dx,
        y = ((i / w) | 0) - dy;
      return x < 0 || y < 0 || x >= w || y >= h ? -1 : y * w + x;
    };
    const row: Row = {
      tree: label,
      id,
      dx,
      dy,
      kinds: fixtures.map((f) => f.kind),
      faces: fixtures.map((f) => f.face),
      m: {},
    };
    if (HABIT) {
      const count = (kinds: readonly FluxFixture['kind'][]) => {
        const right = fixtureMask(still, fixtures, kinds).mask.data,
          got = fixtureMask(moved, fixtures, kinds).mask.data;
        const c = { none: 0, other: 0 };
        for (let i = 0; i < n; i++) {
          const j = from(i);
          if (j < 0 || !right[j] || got[i] === right[j]) continue;
          if (got[i]) c.other++;
          else c.none++;
        }
        return c;
      };
      row.habit = { ceramic: count(CERAMIC_KINDS), all: count(FLUX_FIXTURE_KINDS) };
      rows.push(row);
      continue;
    }
    const at = (mode: string) => join(root, `refined-s179${mode}`, file);
    // Saved summaries tell which pictures of the hose trees are pasted (no refine for the others).
    const appName = label === '179179' ? 's179main' : 's178default';
    const saved = join(root, `refined-${appName}`, file);
    const summary = join(root, '..', `refine-${tree.split('/')[1]}-${appName}.json`);
    const facts = existsSync(summary)
      ? Object.entries(json<Record<string, { metal?: number[]; reshaped?: number[] }>>(summary)).find(([k]) =>
          k.endsWith(`/${id}`),
        )?.[1]
      : undefined;
    if (existsSync(summary) && !facts?.metal?.length) {
      rows.push(row);
      continue;
    }
    if (existsSync(summary)) for (const mode of MODES) if (!existsSync(at(mode))) throw new Error(at(mode));
    const crops = outlineCrops(fixtures, raw);
    if (crops.some((c) => !existsSync(join(root, 'cuts', `${id}-${c.fixture}.png`)))) continue;
    const cuts: Cut[] = [];
    for (const crop of crops) {
      const cut = await rgba(join(root, 'cuts', `${id}-${crop.fixture}.png`));
      const alpha = new Uint8Array(crop.width * crop.height);
      for (let y = 0; y < crop.height; y++)
        for (let x = 0; x < crop.width; x++) {
          const sx = Math.min(cut.width - 1, Math.floor(((x + 0.5) * cut.width) / crop.width)),
            sy = Math.min(cut.height - 1, Math.floor(((y + 0.5) * cut.height) / crop.height));
          alpha[y * crop.width + x] = cut.data[(sy * cut.width + sx) * 4 + 3];
        }
      cuts.push({ ...crop, alpha });
    }
    const input = {
      raw,
      capture,
      mask,
      layout,
      fixtures,
      joints: await rgba(join(dir, 'joints.png')),
      behind: {
        image: await rgba(join(dir, 'behind.png')),
        mask: await maskAt('mask-behind', 'regions-behind.json'),
      },
      cuts,
      soft: await rgba(join(dir, 'soft.png')),
    };
    const run = (tuning?: RefineTuning) => {
      const t = performance.now();
      const r = refineCurrentResult({ ...input, ...(tuning ? { tuning } : {}) });
      return { ...r, ms: Math.round(performance.now() - t) };
    };
    // The hose trees: the browser's saved pictures (check-179.mjs --run), which this refine matched byte for
    // byte (129/129 pasted pictures, 1.2절); --again re-runs them here. The others: the refine here.
    const read = async (f: string, ms = 0) => ({
      shown: await rgba(f),
      metal: facts?.metal,
      reshaped: facts?.reshaped,
      ms,
    });
    const useSaved = !!facts && !process.argv.includes('--again');
    const app = useSaved ? await read(saved) : run();
    if (!app.metal?.length || !app.shown) {
      rows.push(row);
      continue;
    }
    const metal = app.metal;
    const onlyReshaped = app.reshaped?.length === metal.length;
    row.why = !onlyReshaped
      ? app.reshaped?.length
        ? 'metal+reshaped'
        : 'metal'
      : MODES.length
        ? 'reshaped'
        : run({ emptyCutPaste: false }).metal?.length
          ? 'reshaped'
          : 'empty';
    if (existsSync(saved))
      row.same = Buffer.from((await rgba(saved)).data.buffer).equals(Buffer.from(app.shown.data.buffer));
    // The place of every pasted fixture, moved; the labels are those of fixtureMask (ceramics with a box).
    const chosen = fixtures
      .map((f, index) => ({ f, index }))
      .filter(({ f }) => f.box && CERAMIC_KINDS.includes(f.kind));
    const right = fixtureMask(still, fixtures).mask.data;
    const labels = new Set(chosen.flatMap(({ index }, k) => (metal.includes(index) ? [k + 1] : [])));
    const place = new Uint8Array(n);
    const render = projectCapture(capture, layout, size).data;
    // Another fixture in front: the all-kinds owner is not the pasted one, or (hose trees) the capture without
    // its shower differs.
    const allOwner = fixtureMask(still, fixtures, FLUX_FIXTURE_KINDS).mask.data;
    const allChosen = fixtures
      .map((f, index) => ({ f, index }))
      .filter(({ f }) => f.box && FLUX_FIXTURE_KINDS.includes(f.kind));
    const bare = existsSync(join(dir, 'capture-bare.png'))
      ? projectCapture(await rgba(join(dir, 'capture-bare.png')), layout, size).data
      : undefined;
    const front = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      const j = from(i);
      if (j < 0) continue;
      if (labels.has(right[j])) place[i] = right[j];
      const a = allOwner[j] ? allChosen[allOwner[j] - 1].index : -1;
      if (
        (a >= 0 && !metal.includes(a)) ||
        (bare && [0, 1, 2].some((c) => Math.abs(render[j * 4 + c] - bare[j * 4 + c]) > 6))
      )
        front[i] = 1;
    }
    row.place = place.reduce((a, v) => a + (v ? 1 : 0), 0);
    const near = new Uint8Array(n);
    for (let i = 0; i < n; i++)
      if (place[i]) {
        const x = i % w,
          y = (i / w) | 0;
        for (let ty = Math.max(0, y - 4); ty <= Math.min(h - 1, y + 4); ty++)
          near.fill(1, ty * w + Math.max(0, x - 4), ty * w + Math.min(w - 1, x + 4) + 1);
      }
    const lab = (d: ArrayLike<number>, i: number) => rgbToLab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
    for (const mode of ['app', ...MODES]) {
      const result =
        mode === 'app' ? app : useSaved ? await read(at(mode)) : run({ pasteBoxes: mode } as RefineTuning);
      const img = result.shown!.data;
      const own = fixtureMask(moved, fixtures).mask.data;
      if (mode !== 'app') {
        const box = (f: FluxFixture): FluxFixture =>
          f.box
            ? {
                ...f,
                box: [f.box[0] + dx / w, f.box[1] + dy / h, f.box[2] + dx / w, f.box[3] + dy / h],
              }
            : f;
        const shifted = fixtureMask(moved, fixtures.map(box)).mask.data;
        for (let i = 0; i < n; i++) if (!own[i]) own[i] = shifted[i];
      }
      const m: Measure = {
        missing: 0,
        missingOther: 0,
        band: 0,
        bandMissing: 0,
        changed: 0,
        far: 0,
        farHose: 0,
        covered: 0,
        nearer: 0,
        farther: 0,
        ms: result.ms,
      };
      const off: [number, number[]][] = [];
      for (let i = 0; i < n; i++)
        if (place[i] && !front[i]) {
          const a = lab(img, i),
            b = lab(render, from(i));
          off.push([i, [a[0] - b[0], a[1] - b[1], a[2] - b[2]]]);
        }
      const mid = [0, 1, 2].map((c) => median(off.map(([, d]) => d[c])));
      for (const [i, d] of off)
        if (d.some((v, c) => Math.abs(v - mid[c]) > 3)) {
          m.band++;
          if (own[i] !== place[i]) m.bandMissing++;
        }
      for (let i = 0; i < n; i++) {
        if (place[i] && own[i] !== place[i]) {
          m.missing++;
          if (own[i]) m.missingOther++;
        }
        const was = app.shown.data;
        if (
          img[i * 4] === was[i * 4] &&
          img[i * 4 + 1] === was[i * 4 + 1] &&
          img[i * 4 + 2] === was[i * 4 + 2]
        )
          continue;
        m.changed++;
        if (front[i]) m.covered++;
        const x = i % w,
          y = (i / w) | 0;
        if (!near[i]) {
          m.far++;
          if (
            fixtures.some(
              (f) =>
                f.kind === 'shower' &&
                f.box &&
                x >= f.box[0] * w + dx - 9 &&
                x <= f.box[2] * w + dx + 9 &&
                y >= f.box[1] * h + dy - 9 &&
                y <= f.box[3] * h + dy + 9,
            )
          )
            m.farHose++;
        }
        const j = from(i);
        if (j < 0 || still.data[j] === FIXTURE_REGION) continue;
        const apart = (d: ArrayLike<number>) =>
          [0, 1, 2].reduce((a, c) => a + Math.abs(d[i * 4 + c] - render[j * 4 + c]), 0) / 3;
        const change = apart(img) - apart(was);
        if (change > 1) m.farther++;
        else if (change < -1) m.nearer++;
      }
      row.m[mode] = m;
      if (SAVE) {
        const out = join(SAVE, label.replace(/\//g, '-'), mode);
        mkdirSync(out, { recursive: true });
        await sharp(Buffer.from(img.buffer), { raw: { width: w, height: h, channels: 4 } })
          .png()
          .toFile(join(out, file));
      }
    }
    rows.push(row);
  }
}
mkdirSync('test-results/basin-band', { recursive: true });
writeFileSync(`test-results/basin-band/missing-${TAG}.json`, JSON.stringify(rows, null, 1));
console.log(TAG, rows.length, 'pictures', rows.filter((r) => r.why).length, 'pasted');
