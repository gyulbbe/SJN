/**
 * Step 138 6단계 (docs/hole-trace-20261206.md 6절), no AI call: one picture per option of the user's
 * questions, docs/plans/pictures/hole-trace/q-<item>-<n>.png. Each: the option in plain Korean on top,
 * then panels (whole answer, the hole's place ×4) with a caption. Only saved answers (no new answer).
 *   npx tsx tests/hole-trace/questions.ts
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { fillBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { RUNS } from './answers';
import { detect, fillVariant } from './variants';

const OUT = 'docs/plans/pictures/hole-trace';
mkdirSync(OUT, { recursive: true });
const esc = (t: string) => t.replace(/[<&>]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' })[c]!);
const text = (lines: string[], w: number, size = 22, bg = 'white', bold = false) =>
  Buffer.from(
    `<svg width="${w}" height="${lines.length * (size + 10) + 12}"><rect width="100%" height="100%" fill="${bg}"/>${lines
      .map(
        (l, i) =>
          `<text x="12" y="${(i + 1) * (size + 10)}" font-family="Malgun Gothic, Arial" font-size="${size}" ${bold ? 'font-weight="bold"' : ''}>${esc(l)}</text>`,
      )
      .join('')}</svg>`,
  );
type Pic = { data: Buffer; w: number; h: number };
const load = async (answer: string): Promise<Pic> => {
  const { data, info } = await sharp(join(RUNS, `${answer}.png`))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  return { data, w: info.width, h: info.height };
};
const png = (p: Pic, px: ArrayLike<number>) =>
  sharp(Buffer.from(px as Uint8ClampedArray), { raw: { width: p.w, height: p.h, channels: 4 } })
    .removeAlpha()
    .png()
    .toBuffer();
type Panel = { buf: Buffer; crop?: [number, number, number, number]; zoom?: number; caption: string[] };
async function panelImage(p: Panel, H = 380) {
  let img = sharp(p.buf);
  if (p.crop) {
    const [x0, y0, x1, y1] = p.crop;
    img = sharp(
      await img
        .extract({ left: x0, top: y0, width: x1 - x0, height: y1 - y0 })
        .resize((x1 - x0) * (p.zoom ?? 4), (y1 - y0) * (p.zoom ?? 4), { kernel: 'nearest' })
        .png()
        .toBuffer(),
    );
  }
  const buf = await img.resize({ height: H }).png().toBuffer();
  const width = (await sharp(buf).metadata()).width!;
  const cap = text(p.caption, Math.max(width, 260), 18);
  return { buf, cap, width: Math.max(width, 260), H, capH: (await sharp(cap).metadata()).height! };
}
async function option(name: string, title: string[], panels: Panel[]) {
  const ps = await Promise.all(panels.map((p) => panelImage(p)));
  const W = Math.max(
    ps.reduce((a, p) => a + p.width + 16, 16),
    900,
  );
  const head = text(title, W, 24, '#f2f2f2', true);
  const headH = (await sharp(head).metadata()).height!;
  const H = headH + Math.max(...ps.map((p) => p.H + p.capH + 6)) + 24;
  const parts: OverlayOptions[] = [{ input: head, left: 0, top: 0 }];
  let x = 16;
  for (const p of ps) {
    parts.push({ input: p.buf, left: x, top: headH + 12 });
    parts.push({ input: p.cap, left: x, top: headH + 12 + p.H + 6 });
    x += p.width + 16;
  }
  await sharp({ create: { width: W, height: H, channels: 3, background: '#ffffff' } })
    .composite(parts)
    .png()
    .toFile(join(OUT, `${name}.png`));
  console.log(name);
}
const around = (box: number[], p: Pic, pad = 28): [number, number, number, number] => [
  Math.max(0, box[0] - pad),
  Math.max(0, box[1] - pad),
  Math.min(p.w, box[2] + pad),
  Math.min(p.h, box[3] + pad),
];

// 흔적: 그대로 vs X (B6 초승달, and X's side effect on B12 rep).
const b6 = await load('B6/other/N1R/left-1003');
const b6holes = detect(b6.data, b6.w, b6.h);
const b6now = await png(b6, fillBasinHoles(b6.data, b6.w, b6.h)!);
const b6x = await png(
  b6,
  fillVariant(b6.data, b6.w, b6.h, b6holes, { brightNear: 8, brightBelow: 3, ringFilter: true })!,
);
const b12 = await load('B12/rep/N1/left-1001');
const b12holes = detect(b12.data, b12.w, b12.h);
const b12box = b12holes.find((h) => h.box[0] < 400)!.box;
const b12now = await png(b12, fillBasinHoles(b12.data, b12.w, b12.h)!);
const b12x = await png(
  b12,
  fillVariant(b12.data, b12.w, b12.h, b12holes, { brightNear: 8, brightBelow: 3, ringFilter: true })!,
);
await option(
  'q-trace-1',
  ['1) 그대로: 지금처럼 메운다', '구멍은 없어지지만 오른쪽 아래에 옅은 밝은 초승달이 남을 수 있다'],
  [
    { buf: b6now, caption: ['세면대 옆모습(메운 뒤)'] },
    { buf: b6now, crop: around(b6holes[0].box, b6), caption: ['메운 자리 ×4: 초승달'] },
    { buf: b12now, crop: around(b12box, b12), caption: ['다른 세면대 ×4: 테두리 작은 홈'] },
  ],
);
await option(
  'q-trace-2',
  ['2) 밝은 테두리까지 메운다(X)', '초승달이 줄지만, 구멍이 밝은 테두리 옆이면 홈이 더 커질 수 있다'],
  [
    { buf: b6x, caption: ['세면대 옆모습(메운 뒤)'] },
    { buf: b6x, crop: around(b6holes[0].box, b6), caption: ['메운 자리 ×4: 초승달 없음'] },
    { buf: b12x, crop: around(b12box, b12), caption: ['다른 세면대 ×4: 홈이 커짐'] },
  ],
);

// 놓침: 그대로 vs M1 (B14 big hole, the app's fill as it is).
const b14 = await load('B14/other/N1R/left-1003');
const b14holes = detect(b14.data, b14.w, b14.h, { radius: 80 });
const b14rec = await png(b14, b14.data);
const b14m1 = await png(b14, fillVariant(b14.data, b14.w, b14.h, b14holes)!);
await option(
  'q-miss-1',
  ['1) 그대로: 큰 구멍은 못 찾고 그대로 보인다'],
  [
    { buf: b14rec, caption: ['세면대 옆모습(받은 그대로)'] },
    { buf: b14rec, crop: around(b14holes[0].box, b14), caption: ['구멍 자리 ×4'] },
  ],
);
await option(
  'q-miss-2',
  ['2) 더 넓게 둘러보고 찾아 메운다(M1)', '저장 답 92장에서 새로 잡은 것은 이 구멍 하나'],
  [
    { buf: b14m1, caption: ['세면대 옆모습(메운 뒤)'] },
    { buf: b14m1, crop: around(b14holes[0].box, b14), caption: ['메운 자리 ×4'] },
  ],
);
