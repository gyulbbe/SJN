/** The page side of app-guides.ts: the app's own guide (renderDirectionGuides) as base64 PNGs. Browser only. */
import { renderDirectionGuides, type GuideInput } from '../../src/lib/direction-photo/guide-render';
import type { ProductDirection } from '../../src/lib/product-direction';
import { encode } from '../sanitary-guides/browser';

export async function drawApp(input: GuideInput, directions: ProductDirection[]) {
  const guides = await renderDirectionGuides(input, directions);
  return Promise.all(guides.map(async (g) => ({ direction: g.direction, png: await encode(g.blob) })));
}
