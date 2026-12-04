/** The page side of app-guides.ts: the app's own guide (renderDirectionGuides) as base64 PNGs. Browser only. */
import { renderDirectionGuides, type GuideInput } from '../../src/lib/direction-photo/guide-render';
import type { ProductDirection } from '../../src/lib/product-direction';
import { encode } from '../sanitary-guides/browser';

export async function drawApp(input: GuideInput, directions: ProductDirection[]) {
  const guides = await renderDirectionGuides(input, directions);
  return Promise.all(guides.map(async (g) => ({ direction: g.direction, png: await encode(g.blob) })));
}

export { cutoutColour } from '../../src/lib/direction-photo/client';
/** The colour the material form reads from a cut-out photo (base64 PNG). */
export async function colourOf(png: string) {
  const { cutoutColour } = await import('../../src/lib/direction-photo/client');
  const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
  return cutoutColour(new Blob([bytes], { type: 'image/png' }));
}
/** An earlier candidate at its guide's size, as the material form sends it with a "고칠 점". */
export async function previousOf(png: string, width: number, height: number) {
  const { shrinkToGuide } = await import('../../src/lib/direction-photo/client');
  const { encode } = await import('../sanitary-guides/browser');
  const bytes = Uint8Array.from(atob(png), (c) => c.charCodeAt(0));
  return encode(await shrinkToGuide(new Blob([bytes], { type: 'image/png' }), width, height));
}
