/** A saved answer (scenes/, raw/, cuts/) as refineCurrentResult takes it, with no browser. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { restoreBackdrop } from '../../src/lib/ai-export/backdrop';
import { framing, projectCapture, type Pixels, type RegionMask } from '../../src/lib/ai-export/color';
import { mixedWallKeys } from '../../src/lib/ai-export/scene';
import type { Scene } from '../../src/lib/types';
import { outlineCrops, type Cut } from '../../src/lib/ai-export/fixture-outline';

export const rgba = async (file: string): Promise<Pixels> => {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return {
    width: info.width,
    height: info.height,
    data: new Uint8ClampedArray(data.buffer, data.byteOffset, data.length),
  };
};
const gray = async (file: string) => new Uint8Array(await sharp(file).extractChannel(0).raw().toBuffer());
export const savePng = (image: Pixels, file: string) =>
  sharp(Buffer.from(image.data.buffer, image.data.byteOffset, image.data.length), {
    raw: { width: image.width, height: image.height, channels: 4 },
  })
    .png()
    .toFile(file);

export async function savedInput(root: string, id: string) {
  const dir = join(root, 'scenes', id.replace(/-\d+$/, ''));
  const json = (f: string) => JSON.parse(readFileSync(join(dir, f), 'utf8'));
  const region = async (suffix: string): Promise<RegionMask> => ({
    ...json(`regions${suffix}.json`),
    data: await gray(join(dir, `mask${suffix}.png`)),
    outside: await gray(join(dir, `mask${suffix}-outside.png`)),
  });
  const capture = await rgba(join(dir, 'capture.png')),
    mask = await region('');
  const { layout } = json('layout.json');
  const grounding = json('grounding.json');
  const fixtures = grounding.scene.fixtures ?? [];
  const answer = await rgba(join(root, 'raw', `${id}.png`));
  const frame = framing(projectCapture(capture, layout, answer), answer);
  const raw =
    (frame.aligned &&
      mask.outside &&
      restoreBackdrop({ result: answer, capture, mask, layout, shift: frame })) ||
    answer;
  const cuts: Cut[] = [];
  for (const crop of outlineCrops(fixtures, raw)) {
    const file = join(root, 'cuts', `${id}-${crop.fixture}.png`);
    if (!existsSync(file)) throw new Error(`no cut-out ${file}`);
    const cut = await rgba(file);
    const alpha = new Uint8Array(crop.width * crop.height);
    for (let y = 0; y < crop.height; y++)
      for (let x = 0; x < crop.width; x++) {
        const sx = Math.min(cut.width - 1, Math.floor(((x + 0.5) * cut.width) / crop.width)),
          sy = Math.min(cut.height - 1, Math.floor(((y + 0.5) * cut.height) / crop.height));
        alpha[y * crop.width + x] = cut.data[(sy * cut.width + sx) * 4 + 3];
      }
    cuts.push({ ...crop, alpha });
  }
  const optional = async (f: string) => (existsSync(join(dir, f)) ? rgba(join(dir, f)) : undefined);
  const joints = await optional('joints.png'),
    soft = await optional('soft.png');
  const input = {
    raw,
    capture,
    mask,
    layout,
    fixtures,
    ...(joints ? { joints } : {}),
    behind: { image: await rgba(join(dir, 'behind.png')), mask: await region('-behind') },
    cuts,
    ...(soft ? { soft } : {}),
  };
  const faces = (grounding.faces ?? {}) as Record<string, { face: string }>;
  // As the app gives it (scene.ts mixedWallKeys), from the faces capture.ts wrote down.
  const design = {
    surfaces: Object.entries(faces).map(([key, { face }]) => ({
      id: key.replace('surface:', ''),
      roomFace: face,
    })),
  } as unknown as Scene;
  const keys = mixedWallKeys(design, grounding.scene);
  return { input: { ...input, mixedWalls: keys }, frame, keys };
}
