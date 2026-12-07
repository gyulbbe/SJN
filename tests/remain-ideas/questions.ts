/**
 * Step 141 6절 (docs/remain-ideas-20261207.md), no AI call: the user-question pictures, one panel per
 * option, from saved answers only. The D1 panels are stand-ins made here (not the app):
 *   - 4d-D1 "AI 원본 보기, 넓은 빛만 낮춤": inside each wall/floor region, the AI original's RGB is
 *     multiplied by (region median of the 25×25 mean luma ÷ the pixel's 25×25 mean luma), only where that
 *     is below 1 (bright patches come down, nothing is lifted); colour and grain stay the AI's.
 *   - 4a-D1 "AI 원본 보기, 색만 되돌림": inside each wall/floor region, the AI original's L*, a*, b* are
 *     moved by (3D picture's region median − AI original's region median); light and grain stay the AI's.
 *   npx tsx tests/remain-ideas/questions.ts
 * Output: docs/plans/pictures/remain-ideas/q-4d.png, q-4a.png, q-7a4.png (+ the stand-ins in test-results)
 */
import { readFileSync } from 'node:fs';
import sharp, { type OverlayOptions } from 'sharp';
import { lab } from '../hole-trace/measure';

const R = 'test-results/remain-ideas';
const PICS = 'docs/plans/pictures/remain-ideas';
function rgb(L: number, a: number, b: number): [number, number, number] {
  const fy = (L + 16) / 116,
    fx = fy + a / 500,
    fz = fy - b / 200;
  const inv = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
  const X = inv(fx) * 0.95047,
    Y = inv(fy),
    Z = inv(fz) * 1.08883;
  const lin = [
    3.2406 * X - 1.5372 * Y - 0.4986 * Z,
    -0.9689 * X + 1.8758 * Y + 0.0415 * Z,
    0.0557 * X - 0.204 * Y + 1.057 * Z,
  ];
  return lin.map((v) =>
    Math.max(
      0,
      Math.min(255, Math.round((v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055) * 255)),
    ),
  ) as [number, number, number];
}
const median = (xs: number[]) => [...xs].sort((p, q) => p - q)[xs.length >> 1];
async function regionsOf(scene: string, w: number, h: number) {
  const dir = `${R}/cf/app/scenes/${scene}`;
  const regions = JSON.parse(readFileSync(`${dir}/regions.json`, 'utf8')).regions as { kind: string }[];
  const m = await sharp(`${dir}/mask.png`).raw().toBuffer({ resolveWithObject: true });
  const reg = new Uint8Array(w * h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v =
        m.data[
          (Math.min(m.info.height - 1, Math.round((y * m.info.height) / h)) * m.info.width +
            Math.min(m.info.width - 1, Math.round((x * m.info.width) / w))) *
            m.info.channels
        ];
      reg[y * w + x] = v >= 1 && v <= regions.length && regions[v - 1].kind !== 'ceiling' ? v : 0;
    }
  // 3 px inside a region only (the AI frame and the mask differ by a few px)
  const inner = new Uint8Array(w * h);
  for (let y = 3; y < h - 3; y++)
    for (let x = 3; x < w - 3; x++) {
      const r = reg[y * w + x];
      if (
        r &&
        reg[y * w + x - 3] === r &&
        reg[y * w + x + 3] === r &&
        reg[(y - 3) * w + x] === r &&
        reg[(y + 3) * w + x] === r
      )
        inner[y * w + x] = r;
    }
  return { inner, count: regions.length };
}
async function lightDown(file: string, scene: string) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width,
    h = info.height;
  const { inner, count } = await regionsOf(scene, w, h);
  const Y = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++)
    Y[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  // 25×25 region-only mean through a summed table
  const S = new Float64Array((w + 1) * (h + 1)),
    N = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        k = (y + 1) * (w + 1) + x + 1;
      S[k] = (inner[i] ? Y[i] : 0) + S[k - 1] + S[k - w - 1] - S[k - w - 2];
      N[k] = (inner[i] ? 1 : 0) + N[k - 1] + N[k - w - 1] - N[k - w - 2];
    }
  const box = (x: number, y: number) => {
    const x0 = Math.max(0, x - 12),
      y0 = Math.max(0, y - 12),
      x1 = Math.min(w, x + 13),
      y1 = Math.min(h, y + 13);
    const at = (T: Float64Array) =>
      T[y1 * (w + 1) + x1] - T[y0 * (w + 1) + x1] - T[y1 * (w + 1) + x0] + T[y0 * (w + 1) + x0];
    return at(S) / Math.max(1, at(N));
  };
  const out = Buffer.from(data);
  for (let r = 1; r <= count; r++) {
    const means: number[] = [];
    for (let i = 0; i < w * h; i += 7) if (inner[i] === r) means.push(box(i % w, (i / w) | 0));
    if (!means.length) continue;
    const mid = median(means);
    for (let i = 0; i < w * h; i++) {
      if (inner[i] !== r) continue;
      const f = Math.min(1, mid / box(i % w, (i / w) | 0));
      for (let c = 0; c < 3; c++) out[i * 4 + c] = Math.round(data[i * 4 + c] * f);
    }
  }
  return sharp(out, { raw: { width: w, height: h, channels: 4 } })
    .png()
    .toBuffer();
}
async function colourBack(file: string, scene: string) {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const w = info.width,
    h = info.height;
  const cap = await sharp(`${R}/cf/app/scenes/${scene}/input.png`)
    .resize(w, h, { fit: 'fill' })
    .ensureAlpha()
    .raw()
    .toBuffer();
  const { inner, count } = await regionsOf(scene, w, h);
  const out = Buffer.from(data);
  for (let r = 1; r <= count; r++) {
    const A: number[][] = [],
      B: number[][] = [];
    for (let i = 0; i < w * h; i += 3)
      if (inner[i] === r) {
        A.push(lab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]));
        B.push(lab(cap[i * 4], cap[i * 4 + 1], cap[i * 4 + 2]));
      }
    if (!A.length) continue;
    const d = [0, 1, 2].map((k) => median(B.map((v) => v[k])) - median(A.map((v) => v[k])));
    for (let i = 0; i < w * h; i++) {
      if (inner[i] !== r) continue;
      const [l, a, b] = lab(data[i * 4], data[i * 4 + 1], data[i * 4 + 2]);
      const [R_, G, B_] = rgb(l + d[0], a + d[1], b + d[2]);
      out[i * 4] = R_;
      out[i * 4 + 1] = G;
      out[i * 4 + 2] = B_;
    }
  }
  return sharp(out, { raw: { width: w, height: h, channels: 4 } })
    .png()
    .toBuffer();
}
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (lines: string[], w: number, size = 22, bold = false) =>
  Buffer.from(
    `<svg width="${w}" height="${lines.length * (size + 10) + 10}"><rect width="100%" height="100%" fill="white"/>${lines
      .map(
        (l, i) =>
          `<text x="10" y="${(i + 1) * (size + 10)}" font-family="Malgun Gothic, Arial" font-size="${size}"${bold ? ' font-weight="bold"' : ''}>${esc(l)}</text>`,
      )
      .join('')}</svg>`,
  );
type Option = { title: string; lines: string[]; pics: { label: string; img: Buffer | string }[] };
async function question(file: string, ask: string[], options: Option[]) {
  const PW = 480,
    PH = 325;
  const parts: OverlayOptions[] = [];
  const width = 40 + 2 * (PW + 20) + 20;
  let top = 0;
  const head = text(ask, width, 26, true);
  parts.push({ input: head, left: 0, top });
  top += (await sharp(head).metadata()).height! + 10;
  for (const o of options) {
    const t = text([o.title, ...o.lines], width, 21);
    parts.push({ input: t, left: 0, top });
    top += (await sharp(t).metadata()).height!;
    let left = 40;
    for (const p of o.pics) {
      parts.push({ input: text([p.label], PW, 17), left, top });
      parts.push({
        input: await sharp(p.img).resize(PW, PH, { fit: 'contain', background: '#fff' }).png().toBuffer(),
        left,
        top: top + 34,
      });
      left += PW + 20;
    }
    top += PH + 34 + 24;
  }
  await sharp({ create: { width, height: top, channels: 3, background: '#e6e6e6' } })
    .composite(parts)
    .png()
    .toFile(file);
}

const raw = (s: string) => `${R}/cf/app/raw/${s}.png`;
const fin = (s: string) => `${R}/cf/app/refined/${s}.png`;
// 4-d
await question(
  `${PICS}/q-4d.png`,
  [
    '질문 4-d. 변환 창의 "AI 원본 보기"에 보이는 넓은 빛',
    '(햇빛 같은 빛줄기·빛 덩어리)을 어떻게 할까요?',
    '최종 그림은 세 가지 모두 지금과 같습니다. (보기 그림: 올리브 90°)',
  ],
  [
    {
      title: '1) 그대로 (추천)',
      lines: ['AI 원본 보기는 AI가 그린 그대로 보이고, 최종 그림에서 다듬기가 빛을 되돌립니다.'],
      pics: [
        { label: 'AI 원본 보기 (지금)', img: raw('olive-90-777001') },
        { label: '최종 그림 (지금)', img: fin('olive-90-777001') },
      ],
    },
    {
      title: '2) AI 원본 보기에서도 넓은 빛만 낮춰 보이기 (4d-D1, 호출 그대로)',
      lines: [
        '색·결은 AI 그대로, 밝은 덩어리만 누릅니다.',
        '대신 "AI 원본"이 AI가 그린 그대로가 아니게 됩니다.',
        '오른쪽은 이 조사에서 흉내 낸 그림입니다(앱 그림 아님).',
      ],
      pics: [
        { label: 'AI 원본 보기 (지금)', img: raw('olive-90-777001') },
        { label: 'AI 원본 보기 (빛 낮춤, 흉내)', img: await lightDown(raw('olive-90-777001'), 'olive-90') },
      ],
    },
    {
      title: '3) 빛이 많이 늘면 다른 seed로 한 번 더 받기 (4d-E1·G1, 호출 최대 +1회)',
      lines: [
        'AI 원본의 넓은 빛이 3D 입력보다 많이 늘면 한 번 더 받습니다.',
        '변환이 그만큼 느려지고 하루 호출이 늘어납니다.',
        '보기: 같은 장면(올리브 0°)의 두 seed. 다시 받아도 줄어든다는 보장은 없습니다.',
      ],
      pics: [
        { label: '첫 답 (빛 많음, seed 777001)', img: raw('olive-0-777001') },
        { label: '다시 받은 답 예 (seed 424242)', img: raw('olive-0-424242') },
      ],
    },
  ],
);
// 4-a
await question(
  `${PICS}/q-4a.png`,
  [
    '질문 4-a. "AI 원본 보기"에서 올리브 벽이 회색으로 옅게 보입니다. 어떻게 할까요?',
    '최종 그림은 두 가지 모두 지금과 같습니다(최종은 이미 올리브). (보기 그림: 올리브 0°)',
  ],
  [
    {
      title: '1) 그대로 (추천)',
      lines: ['AI 원본 보기는 AI가 그린 그대로이고, 최종 그림에서 다듬기가 설계 색으로 되돌립니다.'],
      pics: [
        { label: 'AI 원본 보기 (지금)', img: raw('olive-0-424242') },
        { label: '최종 그림 (지금)', img: fin('olive-0-424242') },
      ],
    },
    {
      title: '2) AI 원본 보기에서도 색만 설계로 되돌려 보이기 (4a-D1, 호출 그대로)',
      lines: [
        '빛·결은 AI 그대로, 벽·바닥 색만 설계 쪽으로 옮깁니다.',
        '대신 "AI 원본"이 AI가 그린 그대로가 아니게 됩니다.',
        '오른쪽은 이 조사에서 흉내 낸 그림입니다(앱 그림 아님).',
      ],
      pics: [
        { label: 'AI 원본 보기 (지금)', img: raw('olive-0-424242') },
        { label: 'AI 원본 보기 (색 되돌림, 흉내)', img: await colourBack(raw('olive-0-424242'), 'olive-0') },
      ],
    },
  ],
);
// 7-a④
const B = 'test-results/basin-side-20261204/runs/cf/B23/other';
await question(
  `${PICS}/q-7a4.png`,
  [
    '질문 7-a④. 세면대 "뒤에서 본" 사진에 제품에 없는 구멍이',
    '생길 때 어떻게 할까요? 저장 뒤 사진 15장 중 1장(B23)입니다.',
    'B19·B20의 구멍은 제품에도 있는 넘침 구멍이라 지워지면 안 됩니다.',
  ],
  [
    {
      title: '1) 그대로 (지금)',
      lines: ['뒤 사진은 메우지 않습니다. 진짜 넘침 구멍이 지워질 일이 없습니다.'],
      pics: [{ label: '뒤 사진 (지금)', img: `${B}/N1R/back-1003.png` }],
    },
    {
      title: '2) 모양마다 "뒤에서 넘침 구멍이 보이나"를 표로 적고 없는 모양만 메우기',
      lines: [
        '(7d-F1+D1, 호출 그대로)',
        '23모양 표를 사람이 제품 사진을 보고 한 번 적어야 합니다.',
        '시험에서 B23만 메워지고 나머지 14장은 바이트까지 그대로였습니다.',
        '이 B23 답은 방향도 틀려(위에서 본 모양) 메워도 쓰기 어려울 수 있습니다.',
      ],
      pics: [
        { label: '뒤 사진 (지금)', img: `${B}/N1R/back-1003.png` },
        { label: '뒤 사진 (표로 메움)', img: `${R}/back-fill/B23_other_N1R_back-1003.png` },
      ],
    },
    {
      title: '3) 2)에 더해, 방향이 틀린 뒤 사진은 한 번 더 받기 (7d-E1·G1, 호출 최대 +1회)',
      lines: [
        '뒤 사진의 윤곽이 가이드와 많이 다르면 다른 seed로 한 번 더 받습니다.',
        '아직 만들지 않았고 시험도 안 했습니다.',
        '보기: 같은 B23의 다른 답(방향이 맞는 뒤 모습).',
      ],
      pics: [
        { label: '첫 답 (방향 틀림)', img: `${B}/N1R/back-1003.png` },
        { label: '다시 받은 답 예 (B23 다른 답)', img: `${B}/N1/back-1001.png` },
      ],
    },
  ],
);
console.log('done');
