// Open issue 13-a (docs/layout-width-20261205.md 6–7절): per place, the editor above and the space
// viewer from the front below, from e2e/layout-width-pictures.spec.ts (PICTURES=<dir>/raw). With the
// step-113 pictures (<place>-now-*, <place>-l1-*) "지금 | L1 보이는 폭으로" side by side; with the
// app's own (<place>-*, step 114 on) "고친 뒤" alone.
//
// Usage: node tests/layout-width/sheet.mjs <dir>
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';

const dir = process.argv[2] ?? 'docs/plans/pictures/13/step-113';
const places = [
  ['place-1', '그림 1. 스마트 변기 둘을 2.4m 방에서 등록 → 1.8m 방에 놓기', '두 변기가 26mm 겹침', '틈 74mm'],
  [
    'place-2',
    '그림 2. 사각 욕조와 변기를 3.6m 방에서 등록 → 2.4m 방에 놓기',
    '변기가 욕조에 162mm 겹침',
    '틈 88mm',
  ],
  [
    'place-3',
    '그림 3. 왼쪽 벽 가까이 등록한 변기(2.4m) → 1.8m 방에 놓기',
    '사진이 벽 너머로 38mm',
    '벽에 닿음(0mm)',
  ],
  [
    'place-4',
    '그림 4. 사각 욕조(3.6m 방에서 등록) → 1.6m 방에 놓기',
    '"공간보다 커서 뺀 제품"으로 빠짐',
    '가운데에 놓임',
  ],
];
const W = 860;
const text = (t, width, size, bold = false) =>
  Buffer.from(
    `<svg width="${width}" height="${size + 16}"><rect width="100%" height="100%" fill="white"/><text x="8" y="${size + 4}" font-family="Malgun Gothic, Arial" font-size="${size}" ${bold ? 'font-weight="bold"' : ''}>${t}</text></svg>`,
  );
for (const [place, title, now, l1] of places) {
  const columns = [];
  const kinds = existsSync(join(dir, 'raw', `${place}-now-editor.png`))
    ? [
        ['now-', `지금 — ${now}`],
        ['l1-', `L1 보이는 폭으로 — ${l1}`],
      ]
    : [['', `고친 뒤 — ${l1}`]];
  for (const [kind, label] of kinds) {
    const editor = await sharp(join(dir, 'raw', `${place}-${kind}editor.png`))
      .resize({ width: W })
      .png()
      .toBuffer();
    const viewer = await sharp(join(dir, 'raw', `${place}-${kind}viewer.png`))
      .resize({ width: W })
      .png()
      .toBuffer();
    columns.push({ label, editor, viewer });
  }
  const n = columns.length;
  const eh = (await sharp(columns[0].editor).metadata()).height;
  const vh = (await sharp(columns[0].viewer).metadata()).height;
  const top = 44,
    labelH = 38,
    gap = 20;
  const layers = [{ input: text(title, n * W + (n - 1) * gap, 26, true), left: 0, top: 0 }];
  columns.forEach((c, i) => {
    const left = i * (W + gap);
    layers.push({ input: text(c.label, W, 22, true), left, top });
    layers.push({ input: text('편집 화면', W, 16), left, top: top + labelH });
    layers.push({ input: c.editor, left, top: top + labelH + 30 });
    layers.push({ input: text('공간 둘러보기(정면)', W, 16), left, top: top + labelH + 30 + eh + 8 });
    layers.push({ input: c.viewer, left, top: top + labelH + 30 + eh + 38 });
  });
  await sharp({
    create: {
      width: n * W + (n - 1) * gap,
      height: top + labelH + 30 + eh + 38 + vh + 10,
      channels: 3,
      background: 'white',
    },
  })
    .composite(layers)
    .jpeg({ quality: 90 })
    .toFile(join(dir, `${place}.jpg`));
  console.log(place);
}
