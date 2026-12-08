/**
 * Step 146 (docs/hose-3d-20261208.md 2절), no AI call: the open look sheets for the user (not blind): per
 * answer one row: 3D input (the capture as the model saw it, on the answer's grid) | AI original (as the
 * app shows it) | final (today's refine), whole and the shower ×4 (nearest, no smoothing).
 *   npx tsx tests/hose-3d/look.ts [--suffix app] [--tree <answers tree>] [--name look] [--per 4]
 * Output: docs/plans/pictures/hose-3d/<name>-1.png …
 */
import { existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import sharp, { type OverlayOptions } from 'sharp';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const suffix = arg('suffix', 'app');
const TREE = arg('tree', 'test-results/hose-3d-20261208/app');
const NAME = arg('name', 'look');
const PER = +arg('per', '4');
const SCENES = join('test-results/hose-3d-20261208/app/scenes');
const OUT = 'docs/plans/pictures/hose-3d';
mkdirSync(OUT, { recursive: true });
const LABEL = 22;
const text = (s: string, w: number) =>
  Buffer.from(
    `<svg width="${w}" height="${LABEL}"><rect width="100%" height="100%" fill="#fff"/><text x="4" y="16" font-size="15" font-family="Malgun Gothic, Arial">${s}</text></svg>`,
  );
const rgba = async (f: string) => sharp(f).ensureAlpha().raw().toBuffer({ resolveWithObject: true });

/** The capture on the answer's grid (as the model saw it, no shift), and the shower's box there. */
async function projected(scene: string, width: number, height: number) {
  const dir = join(SCENES, scene);
  const { layout } = JSON.parse(readFileSync(join(dir, 'layout.json'), 'utf8')) as {
    layout: { scale: number; x: number; y: number };
  };
  const [cap, bare] = await Promise.all([
    rgba(join(dir, 'capture.png')),
    rgba(join(dir, 'capture-bare.png')),
  ]);
  const cw = cap.info.width,
    ch = cap.info.height;
  const data = Buffer.alloc(width * height * 4, 255);
  const box = [width, height, -1, -1];
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const cx = Math.floor(((x + 0.5) / 2 - layout.x) / layout.scale),
        cy = Math.floor(((y + 0.5) / 2 - layout.y) / layout.scale);
      if (cx < 0 || cy < 0 || cx >= cw || cy >= ch) continue;
      const c = cy * cw + cx,
        i = y * width + x;
      for (let k = 0; k < 4; k++) data[i * 4 + k] = cap.data[c * 4 + k];
      let d = false;
      for (let k = 0; k < 3; k++) if (Math.abs(cap.data[c * 4 + k] - bare.data[c * 4 + k]) > 6) d = true;
      if (d) {
        box[0] = Math.min(box[0], x);
        box[1] = Math.min(box[1], y);
        box[2] = Math.max(box[2], x);
        box[3] = Math.max(box[3], y);
      }
    }
  return { image: sharp(data, { raw: { width, height, channels: 4 } }), box };
}

const files = readdirSync(join(TREE, 'original'))
  .filter((f) => f.endsWith('.png'))
  .sort();
const WHOLE = 330;
for (let s = 0; s * PER < files.length; s++) {
  const part = files.slice(s * PER, (s + 1) * PER);
  const comps: OverlayOptions[] = [];
  let y = 0,
    width = 0;
  for (const file of part) {
    const scene = file.replace(/-\d+\.png$/, '');
    const raw = join(TREE, 'original', file);
    const { width: w, height: h } = await sharp(raw).metadata();
    const input = await projected(scene, w!, h!);
    const pad = 10;
    const b = {
      left: Math.max(0, input.box[0] - pad),
      top: Math.max(0, input.box[1] - pad),
      width: Math.min(w!, input.box[2] + pad + 1) - Math.max(0, input.box[0] - pad),
      height: Math.min(h!, input.box[3] + pad + 1) - Math.max(0, input.box[1] - pad),
    };
    // The answers keep the framing (shift ≤ a few px); the crop box is the input's.
    const panels: [string, Buffer][] = [
      ['3D 입력', await input.image.png().toBuffer()],
      ['AI 원본', await sharp(raw).png().toBuffer()],
      [
        '최종',
        await sharp(join(TREE, `refined-${suffix}`, file))
          .png()
          .toBuffer(),
      ],
    ];
    if (!existsSync(join(TREE, `refined-${suffix}`, file))) continue;
    comps.push({ input: text(file.replace(/\.png$/, ''), 500), left: 0, top: y });
    y += LABEL;
    let x = 0;
    const thumbH = Math.round((WHOLE * h!) / w!);
    for (const [name, buf] of panels) {
      comps.push(
        { input: text(name, WHOLE), left: x, top: y },
        { input: await sharp(buf).resize(WHOLE).png().toBuffer(), left: x, top: y + LABEL },
      );
      x += WHOLE + 4;
    }
    const n = 4;
    for (const [name, buf] of panels) {
      const crop = await sharp(buf)
        .extract(b)
        .resize(b.width * n, b.height * n, { kernel: 'nearest' })
        .png()
        .toBuffer();
      comps.push(
        { input: text(`${name} ×4`, Math.max(b.width * n, 90)), left: x, top: y },
        { input: crop, left: x, top: y + LABEL },
      );
      x += Math.max(b.width * n, 90) + 4;
    }
    width = Math.max(width, x);
    y += Math.max(thumbH, b.height * n) + LABEL + 8;
  }
  await sharp({ create: { width, height: y, channels: 3, background: '#d9d9d9' } })
    .composite(comps)
    .png()
    .toFile(join(OUT, `${NAME}-${s + 1}.png`));
  console.log(`${NAME}-${s + 1}.png`, part.length);
}
