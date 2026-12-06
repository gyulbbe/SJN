// Step 133 (docs/limits-ideas-20261206.md 6절), no AI call: one picture per option of the user questions,
// docs/plans/pictures/limits/q-<item>-<n>.png. Each: a plain-Korean option title on top, then panels
// (a saved picture, optionally cropped, a red box, a caption under it).
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

const OUT = 'docs/plans/pictures/limits';
mkdirSync(OUT, { recursive: true });
const R = 'test-results';
const esc = (t) => t.replace(/[<&>]/g, (c) => ({ '<': '&lt;', '&': '&amp;', '>': '&gt;' })[c]);
const text = (lines, w, size = 22, bg = 'white', bold = false) =>
  Buffer.from(
    `<svg width="${w}" height="${lines.length * (size + 10) + 12}"><rect width="100%" height="100%" fill="${bg}"/>${lines
      .map(
        (l, i) =>
          `<text x="12" y="${(i + 1) * (size + 10)}" font-family="Malgun Gothic, Arial" font-size="${size}" ${bold ? 'font-weight="bold"' : ''}>${esc(l)}</text>`,
      )
      .join('')}</svg>`,
  );
const swatch = (hex, w = 300, h = 300, label = '') =>
  Buffer.from(
    `<svg width="${w}" height="${h}"><rect width="100%" height="100%" fill="${hex}"/><text x="12" y="${h - 16}" font-family="Malgun Gothic, Arial" font-size="22" fill="${parseInt(hex.slice(1, 3), 16) > 140 ? 'black' : 'white'}">${esc(label)}</text></svg>`,
  );
async function panel(p, H = 360) {
  let img;
  if (p.svg) img = sharp(p.svg);
  else {
    img = sharp(p.file).flatten({ background: '#ffffff' });
    if (p.crop) img = sharp(await img.extract(p.crop).png().toBuffer());
    if (p.box) {
      const m = await img.metadata();
      const [x0, y0, x1, y1] = p.box;
      const box = Buffer.from(
        `<svg width="${m.width}" height="${m.height}"><rect x="${x0 - 6}" y="${y0 - 6}" width="${x1 - x0 + 12}" height="${y1 - y0 + 12}" fill="none" stroke="red" stroke-width="5"/></svg>`,
      );
      img = sharp(
        await img
          .composite([{ input: box }])
          .png()
          .toBuffer(),
      );
    }
  }
  const buf = await img.resize({ height: H }).png().toBuffer();
  const { width } = await sharp(buf).metadata();
  const cap = text(p.caption ?? [], Math.max(width, 200), 18);
  const capH = (await sharp(cap).metadata()).height;
  return { buf, cap, width: Math.max(width, 200), height: H + capH + 6, H };
}
async function option(name, title, panels) {
  const ps = await Promise.all(panels.map((p) => panel(p)));
  const W = Math.max(
    ps.reduce((a, p) => a + p.width + 16, 16),
    900,
  );
  const head = text(title, W, 24, '#f2f2f2', true);
  const headH = (await sharp(head).metadata()).height;
  const H = headH + Math.max(...ps.map((p) => p.height)) + 24;
  const parts = [{ input: head, left: 0, top: 0 }];
  let x = 16;
  for (const p of ps) {
    parts.push(
      { input: p.buf, left: x, top: headH + 12 },
      { input: p.cap, left: x, top: headH + 12 + p.H + 6 },
    );
    x += p.width + 16;
  }
  await sharp({ create: { width: W, height: H, channels: 3, background: 'white' } })
    .composite(parts)
    .png()
    .toFile(`${OUT}/${name}.png`);
  console.log(name);
}
const BS = `${R}/basin-side-20261204/runs/cf/B12/other`;
const hole = {
  file: `${BS}/N1/left-1001.png`,
  box: [476, 105, 515, 141],
  caption: ['사진에 없는 구멍(빨간 네모)'],
};
await option(
  'q-7a-1',
  ['7-a 선택지 1: 그대로 두기', '구멍이 보이면 사용자가 "고칠 점"에 적어 다시 만든다(지금과 같음).'],
  [
    {
      file: `${BS}/N1/left-1001.png`,
      caption: ['옆모습 사진 답(구멍 있음)', '사용자가 보고 "고칠 점"으로 다시 만듦'],
    },
  ],
);
await option(
  'q-7a-2',
  [
    '7-a 선택지 2: 자동 검사 + 알림',
    '앱이 구멍처럼 보이는 곳을 찾으면 "사진에 없는 구멍이 보여요" 알림과 네모를 띄운다.',
    '다시 만들지는 사용자가 정한다(추가 AI 호출 없음).',
  ],
  [
    hole,
    {
      svg: text(['⚠ 사진에 없는 구멍이 보여요.', '"고칠 점"으로 다시 만들 수 있어요.'], 520, 22, '#fff4d6'),
      caption: ['화면 알림(예시)'],
    },
  ],
);
await option(
  'q-7a-3',
  [
    '7-a 선택지 3: 자동 검사 + 한 번 더 만들기',
    '구멍을 찾으면 앱이 다른 seed로 한 장 더 만들어 구멍 없는 쪽을 보여 준다.',
    '그런 경우에만 Cloudflare 1회가 더 든다(저장 답에서 약 1/12–1/7).',
  ],
  [
    hole,
    { svg: text(['→'], 80, 60), caption: [''] },
    { file: `${BS}/N1R/left-1002.png`, caption: ['다시 만든 답(같은 곳 seed 1002)'] },
  ],
);
const shower = (await import('node:fs'))
  .readdirSync(`${R}/photo-colour-20261126/catalog/images`)
  .find((f) => f.startsWith('cecdcc25'));
const showerFile = `${R}/photo-colour-20261126/catalog/images/${shower}`;
await option(
  'q-8a-1',
  [
    '8-a 선택지 1: 그대로 두기',
    '샤워·수전처럼 도기가 아닌 사진 제품은 사진 평균색으로 AI에 말한다.',
    '무광 흰 샤워는 사진 그늘 때문에 "회색"으로 말해진다.',
  ],
  [
    { file: showerFile, caption: ['등록 사진(기록: 화이트·무광)'] },
    { svg: swatch('#8d8a87', 300, 360, 'grey #8d8a87'), caption: ['지금 AI에 말하는 색'] },
  ],
);
await option(
  'q-8a-2',
  [
    '8-a 선택지 2: 등록할 때 제품 색을 고르게 하기',
    '등록 화면에 색 견본(흰색·아이보리·회색·검정·크롬 등)을 두고 사용자가 고른다.',
    '고른 색이 있으면 사진 평균 대신 그 색을 말한다(문장 시험은 Cloudflare 필요).',
  ],
  [
    { file: showerFile, caption: ['등록 사진'] },
    {
      svg: Buffer.from(
        `<svg width="420" height="360"><rect width="100%" height="100%" fill="white"/>${[
          ['#f4f4f2', '흰색 ✔'],
          ['#efe6d2', '아이보리'],
          ['#9a9a9a', '회색'],
          ['#1c1c1c', '검정'],
          ['#c9ccd0', '크롬'],
        ]
          .map(
            ([c, n], i) =>
              `<rect x="12" y="${12 + i * 68}" width="90" height="56" fill="${c}" stroke="${i === 0 ? 'red' : '#888'}" stroke-width="${i === 0 ? 5 : 1}"/><text x="118" y="${48 + i * 68}" font-family="Malgun Gothic, Arial" font-size="24">${n}</text>`,
          )
          .join('')}</svg>`,
      ),
      caption: ['등록 화면 색 고르기(예시)'],
    },
  ],
);
const bath = {
  file: '.wrangler/development/v3/r2/sjn-development-assets/blobs/7b2d87e4255089900052331a36bcaf8458d7d7019675a63c0db057c3a0dcb098000001a1049e4625',
  caption: ['비스듬히 찍힌 사각 욕조 사진', '좌우 대칭 0.69'],
};
const wall = {
  file: '.wrangler/development/v3/r2/sjn-development-assets/blobs/e6adf06f5fc848b605105649c05bfaf2dea62cc6ec5e350ef3eb9c53fe768bd2000001a1049f3627',
  caption: ['정면으로 찍힌 벽걸이 세면대', '좌우 대칭 0.82'],
};
await option(
  'q-13b-1',
  [
    '13-b 선택지 1: 그대로 두기',
    '비스듬히 찍힌 사진 제품은 3D에서 옆 제품과 조금 더 붙어 보일 수 있다(숫자 틈은 같음).',
  ],
  [bath],
);
await option(
  'q-13b-2',
  [
    '13-b 선택지 2: 등록할 때 알려 주기',
    '사진의 좌우 대칭이 0.8 아래면 "비스듬히 찍힌 사진 같아요. 정면 사진이면 배치가 더 정확해요." 안내.',
    '등록은 그대로 된다(막지 않음).',
  ],
  [
    bath,
    {
      svg: text(['ⓘ 비스듬히 찍힌 사진 같아요.', '정면 사진이면 배치가 더 정확해요.'], 520, 22, '#e8f1ff'),
      caption: ['등록 화면 안내(예시)'],
    },
    wall,
  ],
);
await option(
  'q-13b-3',
  [
    '13-b 선택지 3: 비스듬한 사진 옆은 빈자리를 넓게',
    '좌우 대칭 0.8 아래인 사진 제품을 패널·기본 배치로 놓을 때 옆 틈을 50 → 150mm로.',
    '사진에서 각도를 읽는 값이라 틀릴 수 있다(로컬 26장에서는 갈림).',
  ],
  [bath, { svg: text(['틈 50mm → 150mm'], 360, 26, '#f5f5f5'), caption: ['배치 규칙(예시)'] }],
);
const OL = `${R}/limits-ideas/olive/cur`;
await option(
  'q-4a-1',
  [
    '4-a 선택지 1: 그대로 두기',
    '최종 그림은 올리브로 되돌아온다. "AI 원본 보기"에서만 벽이 회색 돌처럼 보인다.',
  ],
  [
    { file: `${OL}/scenes/olive-0/capture.png`, caption: ['설계'] },
    { file: `${OL}/raw/olive-0-424242.png`, caption: ['AI 원본(회색)'] },
  ],
);
await option(
  'q-4a-2',
  [
    '4-a 선택지 2: "AI 원본 보기" 안내에 색도 적기',
    '"AI 원본이에요. 타일 색·줄눈·무늬는 AI가 그린 그대로라 설계와 다를 수 있어요."',
  ],
  [
    { file: `${OL}/raw/olive-0-424242.png`, caption: ['AI 원본'] },
    {
      svg: text(
        ['AI 원본이에요. 타일 색·줄눈·무늬는', 'AI가 그린 그대로라 설계와 다를 수 있어요.'],
        560,
        22,
        '#f5f5f5',
      ),
      caption: ['안내 문구(예시)'],
    },
  ],
);
await option(
  'q-4a-3',
  [
    '4-a 선택지 3: 색 견본 그림을 AI에 같이 보내 보기(시험 먼저)',
    'AI에 설계 그림과 함께 벽 색 한 칸짜리 견본 그림을 보낸다. Cloudflare 시험 약 16회가 필요하다.',
    '입력 그림이 하나 늘어 요청이 조금 느려지고 비용이 는다.',
  ],
  [
    { file: `${OL}/scenes/olive-0/capture.png`, caption: ['설계(그림 0)'] },
    { svg: swatch('#6a6b51', 300, 360, '#6a6b51'), caption: ['색 견본(그림 1)'] },
  ],
);
