/**
 * Step 141 5절 4a-B1 (docs/remain-ideas-20261207.md 3-2), no AI call: the input sent to the AI only, with
 * every coloured wall/floor region (median C* ≥ 3 in the input) moved ahead of the AI's wash-out: a*, b*
 * × 2 and L* − 8, tile pixels only (grout = lighter than the region's median with under half its median C*,
 * kept as it is; a light-lit tile keeps its colour and is moved too).
 * Achromatic regions, fixtures and the background keep their bytes. capture.png (the refine's colour
 * reference) is not touched.
 *   npx tsx tests/remain-ideas/input-colour.ts <tree>/<scene> …   (trees under test-results)
 * Output: test-results/remain-ideas/inputs/<scene>-b1.png, and how many pixels changed per region.
 */
import { mkdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { lab } from '../hole-trace/measure';

const CHROMA = 2,
  DARKER = 8,
  GROUT = 0.5,
  COLOURED = 3;
/** CIE L*a*b* (D65) → sRGB 0–255, clamped. */
function rgb(L: number, a: number, b: number): [number, number, number] {
  const fy = (L + 16) / 116,
    fx = fy + a / 500,
    fz = fy - b / 200;
  const inv = (t: number) => (t ** 3 > 216 / 24389 ? t ** 3 : (116 * t - 16) / (24389 / 27));
  const X = inv(fx) * 0.95047,
    Y = inv(fy),
    Z = inv(fz) * 1.08883;
  const R = 3.2406 * X - 1.5372 * Y - 0.4986 * Z,
    G = -0.9689 * X + 1.8758 * Y + 0.0415 * Z,
    B = 0.0557 * X - 0.204 * Y + 1.057 * Z;
  const s = (v: number) => {
    const c = v <= 0.0031308 ? 12.92 * v : 1.055 * v ** (1 / 2.4) - 0.055;
    return Math.max(0, Math.min(255, Math.round(c * 255)));
  };
  return [s(R), s(G), s(B)];
}
const median = (xs: number[]) => [...xs].sort((p, q) => p - q)[xs.length >> 1];
mkdirSync('test-results/remain-ideas/inputs', { recursive: true });
for (const item of process.argv.slice(2)) {
  const dir = join('test-results', ...item.split('/').slice(0, -1), 'scenes', item.split('/').pop()!);
  const scene = item.split('/').pop()!;
  const regions = JSON.parse(readFileSync(join(dir, 'regions.json'), 'utf8')).regions as { kind: string }[];
  const mask = await sharp(join(dir, 'mask.png')).raw().toBuffer({ resolveWithObject: true });
  const inp = await sharp(join(dir, 'input.png')).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const W = inp.info.width,
    H = inp.info.height,
    MW = mask.info.width,
    MH = mask.info.height,
    MC = mask.info.channels;
  const reg = new Uint8Array(W * H);
  for (let y = 0; y < H; y++)
    for (let x = 0; x < W; x++)
      reg[y * W + x] =
        mask.data[
          (Math.min(MH - 1, Math.round((y * MH) / H)) * MW + Math.min(MW - 1, Math.round((x * MW) / W))) * MC
        ];
  const out = Buffer.from(inp.data);
  const counts: Record<string, number> = {};
  for (let r = 1; r <= regions.length; r++) {
    const px: number[] = [];
    for (let i = 0; i < W * H; i++) if (reg[i] === r) px.push(i);
    if (!px.length) continue;
    const Ls = px.map((i) => lab(inp.data[i * 4], inp.data[i * 4 + 1], inp.data[i * 4 + 2]));
    const C = median(Ls.map(([, a, b]) => Math.hypot(a, b)));
    const Lm = median(Ls.map(([l]) => l));
    let n = 0;
    if (C >= COLOURED)
      px.forEach((i, k) => {
        const [l, a, b] = Ls[k];
        if (l > Lm && Math.hypot(a, b) < C * GROUT) return;
        const [R, G, B] = rgb(l - DARKER, a * CHROMA, b * CHROMA);
        out[i * 4] = R;
        out[i * 4 + 1] = G;
        out[i * 4 + 2] = B;
        n++;
      });
    counts[`${r}:${regions[r - 1].kind} C${C.toFixed(1)}`] = n;
  }
  await sharp(out, { raw: { width: W, height: H, channels: 4 } })
    .png()
    .toFile(`test-results/remain-ideas/inputs/${scene}-b1.png`);
  console.log(scene, JSON.stringify(counts));
}
