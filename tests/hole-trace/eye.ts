/**
 * Step 138 2단계 (docs/hole-trace-20261206.md 2절), no AI call: the supervisor's eye sheets for the new
 * app-path answers, and H1's result kept apart.
 *   docs/plans/pictures/hole-trace/eye/eNN.png: product photo | the answer as received (before the
 *     page's fill) — row 2: the bowl's inside ×2 (upper 60 % of the object's box). No H1 mark, and the
 *     received answer, not the screen's, so a filled place does not show itself.
 *   docs/plans/pictures/hole-trace/h1.json: per sheet the place, seed, H1's hits (main f8288ef
 *     findBasinHoles on the received answer) and whether the screen candidate was filled (pixels).
 *
 *   npx tsx tests/hole-trace/eye.ts
 */
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { BASIN_HOLE, findBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';

const APP = 'test-results/hole-trace/app';
const OUT = 'docs/plans/pictures/hole-trace';
mkdirSync(join(OUT, 'eye'), { recursive: true });
const manifest = JSON.parse(readFileSync(join(PREP, 'manifest.json'), 'utf8')) as Manifest;
const VIEW: Record<string, string> = { left: '왼쪽', right: '오른쪽', back: '뒤', front: '정면' };

type Req = { n: number; direction: string; seed: number; sent: boolean; raw?: string; previous?: string };
const label = (text: string, w: number, h = 30) =>
  Buffer.from(
    `<svg width="${w}" height="${h}"><rect width="100%" height="100%" fill="white"/><text x="8" y="22" font-family="Malgun Gothic" font-size="19" font-weight="bold">${text}</text></svg>`,
  );
const pixels = async (file: string) => sharp(file).removeAlpha().raw().toBuffer();

// The free checks' numbers on the new answers (app-numbers.ts, quick.ts), kept here, not in the doc.
const readJson = (f: string) => (existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : undefined);
const appNumbers = (readJson('test-results/hole-trace/app-numbers.json') ?? []) as {
  place: string;
  n: number;
  trace?: unknown;
  near: unknown[];
}[];
const quick = readJson('test-results/hole-trace/quick.json') as
  { trace: { answer: string }[]; miss: { answer: string; M1: unknown[]; M2: unknown[] }[] } | undefined;
const places = readdirSync(APP)
  .filter((p) => existsSync(join(APP, p, 'done.json')))
  .sort((a, b) => {
    const n = (s: string) => Number(s.match(/^B(\d+)/)![1]);
    return n(a) - n(b) || a.localeCompare(b);
  });
const h1: Record<string, unknown> = {};
let k = 0;
for (const place of places) {
  const dir = join(APP, place);
  const done = JSON.parse(readFileSync(join(dir, 'done.json'), 'utf8'));
  const cls = place.split('-')[0];
  const product = manifest[cls].other!;
  const screens = readdirSync(dir).filter((f) => /^screen-\d+\.png$/.test(f));
  const screenPx = await Promise.all(screens.map((f) => pixels(join(dir, f))));
  for (const r of (done.requests as Req[]).filter((r) => r.sent && r.raw)) {
    const id = `e${String(++k).padStart(2, '0')}`;
    const file = r.raw!;
    const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    const W = info.width,
      H = info.height;
    const hits = findBasinHoles(data, W, H);
    const raw = await pixels(file);
    const same = screens.filter((_, i) => screenPx[i].equals(raw));
    // Its screen candidate: the one with the same pixels, or else the one matching no received answer.
    const rawsPx = await Promise.all(
      (done.requests as Req[]).filter((q) => q.raw).map((q) => pixels(q.raw!)),
    );
    const unmatched = screens.filter((_, i) => !rawsPx.some((b) => b.equals(screenPx[i])));
    const lum = (p: number) => 0.2126 * raw[p * 3] + 0.7152 * raw[p * 3 + 1] + 0.0722 * raw[p * 3 + 2];
    const bg = (lum(0) + lum(W - 1) + lum((H - 1) * W) + lum(H * W - 1)) / 4;
    let x0 = W,
      y0 = H,
      x1 = -1,
      y1 = -1;
    for (let y = 0; y < H; y++)
      for (let x = 0; x < W; x++)
        if (Math.abs(lum(y * W + x) - bg) > 12) {
          x0 = Math.min(x0, x);
          x1 = Math.max(x1, x);
          y0 = Math.min(y0, y);
          y1 = Math.max(y1, y);
        }
    const box = {
      left: x0,
      top: y0,
      width: x1 - x0 + 1,
      height: Math.max(1, Math.round((y1 - y0 + 1) * 0.6)),
    };
    const photo = await sharp(product.photo)
      .flatten({ background: '#ffffff' })
      .resize({ height: H, width: W, fit: 'contain', background: '#ffffff' })
      .png()
      .toBuffer();
    const top = 2 * W + 24;
    const scale = Math.min(1, top / (box.width * 2));
    const zoomed = await sharp(file)
      .removeAlpha()
      .extract(box)
      .resize(Math.round(box.width * 2 * scale), Math.round(box.height * 2 * scale), { kernel: 'nearest' })
      .png()
      .toBuffer();
    const zm = await sharp(zoomed).metadata();
    const sheetW = Math.max(top, zm.width!),
      sheetH = 30 + H + 30 + zm.height!;
    const kind = r.previous ? '고칠 점 답' : '새 답';
    const buf = await sharp({ create: { width: sheetW, height: sheetH, channels: 3, background: '#ffffff' } })
      .composite([
        {
          input: label(
            `${id} · ${cls} ${product.cd} ${VIEW[r.direction]} · 제품 사진 | ${kind}(앱 경로)`,
            sheetW,
          ),
          left: 0,
          top: 0,
        },
        { input: photo, left: 0, top: 30 },
        { input: await sharp(file).removeAlpha().png().toBuffer(), left: W + 24, top: 30 },
        {
          input: label(`볼 안쪽 ×2${scale < 1 ? `(줄임 ${scale.toFixed(2)})` : ''}`, sheetW),
          left: 0,
          top: 30 + H,
        },
        { input: zoomed, left: 0, top: 60 + H },
      ])
      .png()
      .toBuffer();
    const long = Math.max(sheetW, sheetH);
    await (long > 2048 ? sharp(buf).resize({ width: Math.round((sheetW * 2048) / long) }) : sharp(buf))
      .png()
      .toFile(join(OUT, 'eye', `${id}.png`));
    h1[id] = {
      place,
      answer: file.replace(/\\/g, '/'),
      direction: r.direction,
      kind: r.previous ? 'fix' : 'first',
      seed: r.seed,
      flagged: hits.length > 0,
      hits: hits.map((b) => ({ area: b.area, box: b.box })),
      screenFilled: same.length === 0,
      screen: same[0] ?? (hits.length ? unmatched[0] : undefined) ?? null,
      trace: appNumbers.find((a) => a.place === place && a.n === r.n)?.trace ?? null,
      near: appNumbers.find((a) => a.place === place && a.n === r.n)?.near ?? [],
      quick: quick?.trace.find((t) => t.answer === `${place}/n${r.n}`) ?? null,
      M1: quick?.miss.find((m) => m.answer === `${place}/n${r.n}`)?.M1 ?? null,
      M2: quick?.miss.find((m) => m.answer === `${place}/n${r.n}`)?.M2 ?? null,
    };
  }
}
writeFileSync(join(OUT, 'h1.json'), JSON.stringify({ thresholds: BASIN_HOLE, sheets: h1 }, null, 1));
console.log(`eye sheets ${k}`);
