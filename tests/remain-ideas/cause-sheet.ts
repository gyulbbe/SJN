/**
 * Step 141 2절, no AI call: the 3D input · AI original · final for answers named on the command line
 * (<tree>/<scene>-<seed>, trees under test-results), one row each, into
 * docs/plans/pictures/remain-ideas/cause/<name>.png.
 *   npx tsx tests/remain-ideas/cause-sheet.ts <name> <tree>/<scene>-<seed> …
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';

const [name, ...items] = process.argv.slice(2);
const OUT = 'docs/plans/pictures/remain-ideas/cause';
mkdirSync(OUT, { recursive: true });
const CW = 480;
const label = (t: string, w: number) =>
  Buffer.from(
    `<svg width="${w}" height="30"><rect width="100%" height="100%" fill="white"/><text x="6" y="21" font-family="Malgun Gothic, Arial" font-size="17">${t}</text></svg>`,
  );
const parts: OverlayOptions[] = [];
let top = 0;
for (const item of items) {
  const tree = item.split('/').slice(0, -1).join('/');
  const file = item.split('/').pop()!;
  const scene = file.replace(/-\d+$/, '');
  const root = join('test-results', tree);
  const fin = existsSync(join(root, 'refined-d134', `${file}.png`)) ? 'refined-d134' : 'refined';
  const cols: [string, string][] = [
    ['3D 입력', join(root, 'scenes', scene, 'input.png')],
    ['AI 원본', join(root, 'raw', `${file}.png`)],
    ['최종(오늘 앱)', join(root, fin, `${file}.png`)],
  ];
  parts.push({ input: label(item, CW * 3 + 24), left: 0, top });
  top += 30;
  let x = 0,
    h = 0;
  for (const [t, f] of cols) {
    const buf = await sharp(f).removeAlpha().resize({ width: CW }).png().toBuffer();
    h = Math.max(h, (await sharp(buf).metadata()).height!);
    parts.push({ input: label(t, CW), left: x, top });
    parts.push({ input: buf, left: x, top: top + 30 });
    x += CW + 12;
  }
  top += 30 + h + 16;
}
await sharp({ create: { width: CW * 3 + 24, height: top, channels: 3, background: '#ffffff' } })
  .composite(parts)
  .png()
  .toFile(join(OUT, `${name}.png`));
console.log(join(OUT, `${name}.png`));
