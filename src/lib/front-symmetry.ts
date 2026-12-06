/**
 * Open issue 13-b (docs/limits-ideas-20261206.md 12절; the user's decision 12-06: tell at registration):
 * a product's 정면 photo taken at an angle shows one side face, so the room's 3D reads the product wider
 * than it is and its gap to the next product is off. A face-on product is nearly the same left and right;
 * an angled one is not. Step 133 on the 26 local catalogue front photos: the cut-out's mirror IoU was
 * 0.48–0.77 for the 12 angled photos and 0.82–0.99 for the 14 face-on ones.
 */

/** Below this mirror IoU the 정면 photo is told it looks angled (registration is not stopped). */
export const OBLIQUE_FRONT = 0.8;

/** A pixel is part of the product when its alpha is over this (productContentBounds' rule). */
const VISIBLE_ALPHA = 8;

/**
 * The IoU of the visible mask (alpha > 8) with its own left-right mirror about the centre of its box:
 * 1 for a left-right symmetric cut-out. Undefined when nothing is visible.
 */
export function mirrorSymmetry(alpha: ArrayLike<number>, width: number, height: number): number | undefined {
  let left = width,
    right = -1,
    top = height,
    bottom = -1;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++)
      if (alpha[y * width + x] > VISIBLE_ALPHA) {
        left = Math.min(left, x);
        right = Math.max(right, x);
        top = Math.min(top, y);
        bottom = Math.max(bottom, y);
      }
  if (right < 0) return undefined;
  let both = 0,
    any = 0;
  for (let y = top; y <= bottom; y++)
    for (let x = left; x <= right; x++) {
      const a = alpha[y * width + x] > VISIBLE_ALPHA,
        b = alpha[y * width + (left + right - x)] > VISIBLE_ALPHA;
      if (a && b) both++;
      if (a || b) any++;
    }
  return both / any;
}

/** Only a product's 정면 photo is checked (a side or back photo is not symmetric to begin with). */
export const checksFrontSymmetry = (direction: string) => direction === '정면';

/** Whether a 정면 photo of this symmetry is told it looks angled. */
export const looksObliqueFront = (symmetry: number | undefined) =>
  symmetry !== undefined && symmetry < OBLIQUE_FRONT;

const symmetryCache = new Map<string, Promise<number | undefined>>();
/**
 * The mirror symmetry of a product photo as stored (its cut-out, read once per immutable asset at a
 * longest side ≤ 1024, as productContentBounds reads it). No model runs.
 */
export function photoSymmetry(asset: { id: string; blob: Blob }): Promise<number | undefined> {
  const cached = symmetryCache.get(asset.id);
  if (cached) return cached;
  const task = (async () => {
    const bitmap = await createImageBitmap(asset.blob);
    try {
      const factor = Math.min(1, 1024 / Math.max(bitmap.width, bitmap.height));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(bitmap.width * factor));
      canvas.height = Math.max(1, Math.round(bitmap.height * factor));
      const context = canvas.getContext('2d', { willReadFrequently: true });
      if (!context) return undefined;
      context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
      const { data } = context.getImageData(0, 0, canvas.width, canvas.height);
      const alpha = new Uint8Array(canvas.width * canvas.height);
      for (let i = 0; i < alpha.length; i++) alpha[i] = data[i * 4 + 3];
      return mirrorSymmetry(alpha, canvas.width, canvas.height);
    } finally {
      bitmap.close();
    }
  })();
  if (symmetryCache.size >= 100) symmetryCache.delete(symmetryCache.keys().next().value!);
  symmetryCache.set(asset.id, task);
  void task.catch(() => symmetryCache.delete(asset.id));
  return task;
}
