/**
 * N4's picture: the largest square of the product's own surface in its cut-out photo (every pixel
 * opaque), so the model gets the colour and finish with no outline or pose to copy.
 */
import sharp from 'sharp';

/** The largest all-opaque square (alpha ≥ min) in a mask, the one nearest the centre among equals. */
export function largestOpaqueSquare(alpha: Uint8Array, width: number, height: number, min = 250) {
  const side = new Uint16Array(width * height);
  let best = { x: 0, y: 0, size: 0, far: Infinity };
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const i = y * width + x;
      if (alpha[i] < min) continue;
      side[i] = x && y ? 1 + Math.min(side[i - 1], side[i - width], side[i - width - 1]) : 1;
      const size = side[i],
        cx = x - size / 2,
        cy = y - size / 2;
      const far = (cx - width / 2) ** 2 + (cy - height / 2) ** 2;
      if (size > best.size || (size === best.size && far < best.far))
        best = { x: x - size + 1, y: y - size + 1, size, far };
    }
  return { x: best.x, y: best.y, size: best.size };
}

/** The square cut from a cut-out PNG (searched at 160 px across), as a PNG of `out` pixels. */
export async function swatchOf(cutout: string, out = 384): Promise<Buffer> {
  const meta = await sharp(cutout).metadata();
  const k = 160 / Math.max(meta.width!, meta.height!);
  const w = Math.round(meta.width! * k),
    h = Math.round(meta.height! * k);
  const alpha = await sharp(cutout)
    .ensureAlpha()
    .extractChannel(3)
    .resize(w, h, { fit: 'fill' })
    .raw()
    .toBuffer();
  const square = largestOpaqueSquare(new Uint8Array(alpha), w, h);
  if (square.size < 8) throw new Error(`${cutout}: no opaque square`);
  // One small-grid cell in from each edge, so no anti-aliased rim comes along.
  const left = Math.round((square.x + 1) / k),
    top = Math.round((square.y + 1) / k),
    size = Math.floor((square.size - 2) / k);
  return sharp(cutout)
    .extract({ left, top, width: size, height: size })
    .flatten({ background: '#ffffff' })
    .resize(out, out)
    .png()
    .toBuffer();
}

/** The median sRGB (0–255) of a cut-out photo's opaque pixels: the product's colour for N1 and N3. */
export async function medianColour(cutout: string): Promise<[number, number, number]> {
  const { data, info } = await sharp(cutout).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const channels: number[][] = [[], [], []];
  for (let i = 0; i < info.width * info.height; i++)
    if (data[i * 4 + 3] >= 250) for (let c = 0; c < 3; c++) channels[c].push(data[i * 4 + c]);
  if (!channels[0].length) throw new Error(`${cutout}: no opaque pixel`);
  return channels.map((v) => v.sort((a, b) => a - b)[v.length >> 1]) as [number, number, number];
}
