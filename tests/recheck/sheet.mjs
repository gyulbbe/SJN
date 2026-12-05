// Step 122 (docs/recheck-20261205.md), no AI call: per item, crops at their own size side by side —
// the design (scenes/<scene>/capture.png), the AI original, the final of the time (`refined/`, or the
// named folder) and today's (`refined-r122/`); for 2-c today's final with C2 off (`refined-r122n/`).
//   node tests/recheck/sheet.mjs <out dir>
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';

const outDir = process.argv[2];
if (!outDir) throw new Error('usage: sheet.mjs <out dir>');
mkdirSync(outDir, { recursive: true });
const TR = join(ROOT, 'test-results');
const HEAD = 30,
  GAP = 8;
const esc = (t) => t.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const label = (text, width) =>
  Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEAD}"><text x="6" y="21" font-family="Malgun Gothic" font-size="17">${esc(text)}</text></svg>`,
  );
const fixtures = (root, scene) =>
  JSON.parse(readFileSync(join(root, 'scenes', scene, 'grounding.json'), 'utf8')).scene.fixtures;

/** One row: the same crop of each picture (all resized to the answer's size first). */
async function row(title, root, file, columns, cropOf) {
  const scene = file.replace(/-\d+\.png$/, '');
  const ref = await sharp(join(root, 'raw', file)).metadata();
  const size = { width: ref.width, height: ref.height };
  const c = cropOf(size, fixtures(root, scene));
  const box = {
    left: Math.max(0, Math.round(c.left)),
    top: Math.max(0, Math.round(c.top)),
  };
  box.width = Math.min(size.width - box.left, Math.round(c.width));
  box.height = Math.min(size.height - box.top, Math.round(c.height));
  const parts = [];
  for (const [name, path] of columns) {
    const p = path === 'design' ? join(root, 'scenes', scene, 'capture.png') : join(root, path, file);
    if (!existsSync(p)) continue;
    parts.push([
      name,
      await sharp(p)
        .flatten({ background: '#ffffff' })
        .resize(size.width, size.height, { fit: 'fill' })
        .extract(box)
        .png()
        .toBuffer(),
    ]);
  }
  const width = parts.length * (box.width + GAP) + GAP;
  const over = [{ input: label(title, Math.max(width, 400)), left: 0, top: 0 }];
  parts.forEach(([name, buf], k) => {
    const left = GAP + k * (box.width + GAP);
    over.push({ input: label(name, box.width), left, top: HEAD });
    over.push({ input: buf, left, top: 2 * HEAD });
  });
  return {
    width: Math.max(width, 400),
    height: 2 * HEAD + box.height + GAP,
    over,
  };
}
async function sheet(name, rows) {
  const width = Math.max(...rows.map((r) => r.width));
  const height = rows.reduce((s, r) => s + r.height, 0);
  let top = 0;
  const over = [];
  for (const r of rows) {
    for (const o of r.over) over.push({ ...o, top: o.top + top });
    top += r.height;
  }
  await sharp({ create: { width, height, channels: 3, background: '#e4e4e4' } })
    .composite(over)
    .png()
    .toFile(join(outDir, `${name}.png`));
}
const box =
  (f, margin = 0) =>
  (size) => {
    const [x0, y0, x1, y1] = f;
    const w = (x1 - x0) * size.width,
      h = (y1 - y0) * size.height;
    return {
      left: x0 * size.width - margin * w,
      top: y0 * size.height - margin * h,
      width: w * (1 + 2 * margin),
      height: h * (1 + 2 * margin),
    };
  };
const STD = [
  ['설계', 'design'],
  ['AI 원본', 'original'],
  ['그때 최종', 'refined'],
  ['지금 최종', 'refined-r122'],
];

// 1-a: the bath's left foot (90°).
const a1 = [];
for (const [tree, file] of [
  ['big-fixture-20261124/app', 'bath-olive-90-424242.png'],
  ['big-fixture-20261124/app', 'bath-olive-90-777001.png'],
  ['olive-dark-cf-20261125/cur', 'bath-olive-90-424242.png'],
])
  a1.push(
    await row(`1-a ${tree} ${file}`, join(TR, tree), file, STD, (size, fx) => {
      const [bx0, , , by1] = fx.find((x) => x.kind === 'bath').box;
      return { left: bx0 * size.width - 120, top: by1 * size.height - 170, width: 320, height: 230 };
    }),
  );
await sheet('1-a-bath-foot', a1);

// 2-a: the thin side-wall basin (LL-802, 0°); the time's final is step 65's.
const a2 = [];
for (const scene of ['l-white-0', 'l-beige-0'])
  for (const seed of [424242, 777001])
    a2.push(
      await row(
        `2-a basin-photo/app ${scene}-${seed}`,
        join(TR, 'basin-photo', 'app'),
        `${scene}-${seed}.png`,
        [
          ['설계', 'design'],
          ['AI 원본', 'original'],
          ['그때 최종(65단계)', 'refined-65'],
          ['지금 최종', 'refined-r122'],
        ],
        () => ({ left: 140, top: 270, width: 280, height: 300 }),
      ),
    );
await sheet('2-a-thin-basin', a2);

// 2-c: each basin C2 puts back, today's final with C2 on (the app) and off.
const verdicts = JSON.parse(readFileSync(join(TR, 'recheck', 'measure.json'), 'utf8'))['2-c'].reshaped;
const c2 = [];
for (const v of verdicts) {
  const parts = v.id.split('/');
  const file = `${parts.at(-1)}.png`;
  const root = join(TR, ...parts.slice(0, -1));
  c2.push(
    await row(
      `2-c ${v.id}`,
      root,
      file,
      [
        ['설계', 'design'],
        ['AI 원본', 'original'],
        ['지금(C2 켜짐, 앱)', 'refined-r122'],
        ['C2 끔', 'refined-r122n'],
      ],
      (size, fx) => box(fx[v.reshaped[0]].box, 0.15)(size),
    ),
  );
}
for (let k = 0; k < c2.length; k += 5) await sheet(`2-c-reshaped-${k / 5 + 1}`, c2.slice(k, k + 5));

// 4-a: the whole picture (the wall), the AI original next to the final.
for (const [tree, file] of [
  ['olive-alt-20261125/cur', 'olive-0-424242.png'],
  ['olive-alt-20261125/cur', 'bath-olive-0-424242.png'],
  ['olive-dark-cf-20261125/cur', 'olive-0-424242.png'],
  ['olive-dark-cf-20261125/cur', 'bath-olive-0-424242.png'],
])
  await sheet(`4-a-${tree.split('/')[0]}-${file.replace('.png', '')}`, [
    await row(
      `4-a ${tree} ${file}`,
      join(TR, tree),
      file,
      [
        ['설계', 'design'],
        ['AI 원본', 'original'],
        ['지금 최종', 'refined-r122'],
      ],
      (size) => ({ left: 0, top: 0, ...size }),
    ),
  ]);

// 8-a: the shower set.
const a8 = [];
for (const scene of ['shower-white-0', 'shower-beige-0'])
  for (const seed of [424242, 777001])
    a8.push(
      await row(
        `8-a photo-colour/cur ${scene}-${seed}`,
        join(TR, 'photo-colour-20261126', 'cur'),
        `${scene}-${seed}.png`,
        STD,
        (size, fx) => box(fx.find((x) => x.kind === 'shower').box, 0.2)(size),
      ),
    );
await sheet('8-a-shower', a8);

// 9-b (stand-in): a basin and its taps before a dark (olive) wall.
const b9 = [];
for (const scene of ['basin-ped-olive-0', 'basin-thin-olive-0'])
  for (const seed of [424242, 777001])
    b9.push(
      await row(
        `9-b 대신 basin-shape/app ${scene}-${seed}`,
        join(TR, 'basin-shape-20261124', 'app'),
        `${scene}-${seed}.png`,
        STD,
        (size, fx) => box(fx.find((x) => x.kind === 'basin').box, 0.35)(size),
      ),
    );
await sheet('9-b-dark-wall-basin', b9);
console.log('sheets →', outDir);
