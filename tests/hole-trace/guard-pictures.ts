/**
 * Step 139 (docs/hole-trace-20261206.md 9-3절), no AI call: docs/plans/pictures/hole-trace/step-139/
 * rim.png (B12 rep N1 left-1001) and crescent.png (B6 N1R left-1003). Columns: now (main f8288ef) · X ·
 * X+G1 · X+G2 on the holes M1 finds; top row the whole answer reduced, bottom row the left hole ×4.
 *   npx tsx tests/hole-trace/guard-pictures.ts
 */
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';
import { fillBasinHoles } from '../../src/lib/direction-photo/basin-hole';
import { RUNS } from './answers';
import { X, XG1, XG2 } from './guard';
import { detect, fillVariant } from './variants';

const OUT = 'docs/plans/pictures/hole-trace/step-139';
mkdirSync(OUT, { recursive: true });
const label = (t: string, w: number) =>
  Buffer.from(
    `<svg width="${w}" height="34"><rect width="100%" height="100%" fill="white"/><text x="8" y="24" font-family="Malgun Gothic, Arial" font-size="20">${t}</text></svg>`,
  );
async function sheet(answer: string, out: string) {
  const { data, info } = await sharp(join(RUNS, `${answer}.png`))
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const w = info.width,
    h = info.height;
  const holes = detect(data, w, h, { radius: 80 });
  const box = holes.find((b) => b.box[0] < w / 2)?.box ?? holes[0].box;
  const cols: [string, Uint8ClampedArray][] = [
    ['지금(f8288ef)', fillBasinHoles(data, w, h, detect(data, w, h, { radius: 40 }))!],
    ['X', fillVariant(data, w, h, holes, X)!],
    ['X + G1 밝기 상한', fillVariant(data, w, h, holes, XG1)!],
    ['X + G2 테두리 빼기', fillVariant(data, w, h, holes, XG2)!],
  ];
  const pad = 28,
    x0 = Math.max(0, box[0] - pad),
    y0 = Math.max(0, box[1] - pad),
    cw = Math.min(w, box[2] + pad) - x0,
    ch = Math.min(h, box[3] + pad) - y0;
  const CW = 380,
    wholeH = Math.round((h * CW) / w),
    zoomH = Math.round((ch * CW) / cw);
  const parts: OverlayOptions[] = [];
  let x = 0;
  for (const [name, px] of cols) {
    const img = sharp(Buffer.from(px), { raw: { width: w, height: h, channels: 4 } }).removeAlpha();
    const whole = await img.clone().resize({ width: CW }).png().toBuffer();
    const zoom = await img
      .clone()
      .extract({ left: x0, top: y0, width: cw, height: ch })
      .resize(cw * 4, ch * 4, { kernel: 'nearest' })
      .resize({ width: CW, kernel: 'nearest' })
      .png()
      .toBuffer();
    parts.push({ input: label(name, CW), left: x, top: 0 });
    parts.push({ input: whole, left: x, top: 34 });
    parts.push({ input: label('왼쪽 구멍 자리 ×4', CW), left: x, top: 34 + wholeH + 8 });
    parts.push({ input: zoom, left: x, top: 34 + wholeH + 42 });
    x += CW + 12;
  }
  await sharp({
    create: { width: x - 12, height: 34 + wholeH + 42 + zoomH, channels: 3, background: '#ffffff' },
  })
    .composite(parts)
    .png()
    .toFile(join(OUT, out));
  console.log(out, box.join(','));
}
await sheet('B12/rep/N1/left-1001', 'rim.png');
await sheet('B6/other/N1R/left-1003', 'crescent.png');
