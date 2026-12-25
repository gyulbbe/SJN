/**
 * Step 188 (docs/band-wall-20261224.md), no AI call: a scene made on the editor's screen
 * (real-scenes/make.spec.ts: design.json) drawn again as editor.tsx `captureAiInput` draws it, with what the
 * finishing steps need beside it, in the folder shape side-tile-ai/refine.ts reads. The model input must be the
 * picture the app sent (`same`: differing pixels, largest difference). `facts` also gets `azimuth`, which the
 * app's request does not carry, for the sentence candidates.
 *
 * Usage: node tests/run-browser-test.mjs tests/band-wall/capture.ts <made root> <out tree> [--only 09,13] [--src <dir>]
 *   --src: the app code of another checkout (a git worktree), to draw the same rooms with it
 */
import { mkdirSync, readFileSync, readdirSync, existsSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { chromium } from '@playwright/test';
import { build } from 'esbuild';
import sharp from 'sharp';
import type { MaterialVersion, Scene } from '../../src/lib/types';
import { product, tile } from '../real-scenes/products';
import { PRODUCTS, TILES, type ProductKey, type TileKey } from '../real-scenes/scenes';

const [made, out] = process.argv.slice(3);
const at = process.argv.indexOf('--only');
const only = at > 0 ? process.argv[at + 1].split(',') : undefined;
const srcAt = process.argv.indexOf('--src');
const src = srcAt > 0 ? resolve(process.argv[srcAt + 1]) : process.cwd();
const AZIMUTH = { front: 0, right: 90, back: 180, left: -90 } as Record<string, number>;
const ids = readdirSync(made).filter(
  (id) => existsSync(join(made, id, 'design.json')) && (!only || only.some((o) => id.startsWith(o))),
);
// Every picture the designs name, from the same copies make.spec.ts registered.
const images: Record<string, Buffer> = {};
for (const key of Object.keys(TILES) as TileKey[]) Object.assign(images, tile(key).images);
for (const key of Object.keys(PRODUCTS) as ProductKey[]) Object.assign(images, (await product(key)).images);

const bundle = await build({
  stdin: {
    contents: [
      "export * from './src/lib/room-viewer/renderer';",
      "export { buildFluxGrounding, visibleCeiling } from './src/lib/ai-export/scene';",
      "export { fluxInputLayout } from './src/lib/ai-export/contract';",
      "export { prepareFluxImage } from './src/lib/ai-export/client';",
      "export { fluxOrbitView, snapFluxOrbit, FLUX_BACKDROP } from './src/lib/ai-export/view';",
      "export { VIEWER_CEILING_COLOR } from './src/lib/room-viewer/ceiling';",
      "export { GLARE_SOFT_ROUGHNESS, inputPxPerMm, widenedJointMm, widenJoints } from './src/lib/ai-export/joints';",
    ].join(''),
    resolveDir: src,
  },
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'iife',
  globalName: 'Lib',
});
// The machine's own GPU, as the app is run in make.spec.ts.
const browser = await chromium.launch({ channel: 'chrome', headless: true });
const ORIGIN = 'http://127.0.0.1:43247';
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  await page.route(`${ORIGIN}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    const image = path.startsWith('/images/') ? images[path.slice(8)] : undefined;
    if (image)
      return route.fulfill({ body: image, contentType: `image/${(await sharp(image).metadata()).format}` });
    return route.fulfill({ contentType: 'text/html', body: '<html><body></body></html>' });
  });
  await page.goto(`${ORIGIN}/`);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  for (const id of ids) {
    const from = join(made, id);
    const { design, versions } = JSON.parse(readFileSync(join(from, 'design.json'), 'utf8')) as {
      design: Scene;
      versions: Record<string, MaterialVersion>;
    };
    const azimuth = AZIMUTH[id.split('-').at(-1)!];
    const r = await page.evaluate(
      async ({ design, versions, azimuth }) => {
        type Lib = typeof import('../../src/lib/room-viewer/renderer') &
          typeof import('../../src/lib/ai-export/scene') &
          typeof import('../../src/lib/ai-export/contract') &
          typeof import('../../src/lib/ai-export/client') &
          typeof import('../../src/lib/ai-export/view') &
          typeof import('../../src/lib/room-viewer/ceiling') &
          typeof import('../../src/lib/ai-export/joints');
        const lib = (window as unknown as { Lib: Lib }).Lib;
        const base64 = (bytes: Uint8Array | Uint8ClampedArray) => {
          let text = '';
          for (let i = 0; i < bytes.length; i += 0x8000)
            text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          return btoa(text);
        };
        const blob64 = async (blob: Blob) => base64(new Uint8Array(await blob.arrayBuffer()));
        const before = structuredClone(design);
        before.fixtures = [];
        const snapshot = { scene: design, beforeScene: before, materials: versions };
        const reader = async (id: string) => {
          const response = await fetch('/images/' + id);
          if (!response.headers.get('content-type')?.startsWith('image/')) return undefined;
          const blob = await response.blob();
          const bitmap = await createImageBitmap(blob);
          const { width, height } = bitmap;
          bitmap.close();
          return {
            id,
            ownerId: 'test',
            name: id,
            mime: blob.type,
            size: blob.size,
            width,
            height,
            kind: 'product' as const,
            blob,
            createdAt: '2026-12-24',
          };
        };
        const { imageWidth: width, imageHeight: height } = design;
        const edge = Math.min(1024, Math.max(width, height));
        const view = lib.fluxOrbitView(lib.snapFluxOrbit({ azimuth, elevation: 0 }));
        const frame = {
          width: Math.min(edge, (edge * width) / height),
          height: Math.min(edge, (edge * height) / width),
        };
        const viewer = new lib.RoomViewerRenderer();
        const widened = new lib.RoomViewerRenderer();
        try {
          await viewer.setSnapshot(snapshot, reader, { background: lib.FLUX_BACKDROP });
          const blob = await viewer.export(view, { format: 'png', mode: 'after', longEdge: edge });
          const regions = viewer.regionMask(frame.width, frame.height, view);
          const own = viewer.exportLayers(view, { longEdge: edge });
          const behind = viewer.regionMask(regions.width, regions.height, view, { withoutFixtures: true });
          const soft = viewer.exportLayers(view, { longEdge: edge, roughness: lib.GLARE_SOFT_ROUGHNESS });
          const boxes = viewer.fixtureBounds(width, height, view);
          const surfaceBoxes = viewer.surfaceBounds(
            width,
            height,
            view,
            design.surfaces.filter((s) => s.region).map((s) => s.id),
          );
          viewer.render(frame.width, frame.height, view, 'after');
          const perMm = lib.inputPxPerMm(
            (face, u, v) => viewer.faceToFrame(face, u, v),
            design.room!,
            frame,
            lib.fluxInputLayout(frame.width, frame.height).scale,
          );
          await widened.setSnapshot(lib.widenJoints(snapshot, lib.widenedJointMm(perMm)), reader, {
            background: lib.FLUX_BACKDROP,
          });
          const joints = await widened.export(view, { format: 'png', mode: 'after', longEdge: edge });
          const bitmap = await createImageBitmap(blob);
          const layout = lib.fluxInputLayout(bitmap.width, bitmap.height);
          // As the app sends it (with the camera's side and the region's shape since step 190).
          const { scene } = await lib.buildFluxGrounding({
            snapshot,
            reader,
            capture: bitmap,
            layout,
            boxes,
            surfaceBoxes,
            ceiling: lib.visibleCeiling(regions) ? lib.VIEWER_CEILING_COLOR : undefined,
            cutaway: true,
            azimuth: view.orbit!.azimuth,
          });
          const size = { width: bitmap.width, height: bitmap.height };
          bitmap.close();
          const mask = (m: typeof regions) => ({
            facts: { width: m.width, height: m.height, regions: m.regions },
            data: base64(m.data),
            outside: base64(m.outside),
          });
          return {
            capture: await blob64(blob),
            input: await blob64(await lib.prepareFluxImage(blob)),
            joints: await blob64(joints),
            behind: { width: own.width, height: own.height, data: base64(own.shadowed) },
            soft: { width: soft.width, height: soft.height, data: base64(soft.shadowed) },
            layout,
            size,
            scene,
            mask: mask(regions),
            behindMask: mask(behind),
          };
        } finally {
          viewer.dispose();
          widened.dispose();
        }
      },
      { design, versions, azimuth },
    );
    const dir = join(out, 'scenes', id);
    mkdirSync(dir, { recursive: true });
    const buf = (b: string) => Buffer.from(b, 'base64');
    for (const name of ['capture', 'input', 'joints'] as const)
      writeFileSync(join(dir, `${name}.png`), buf(r[name]));
    for (const name of ['behind', 'soft'] as const)
      await sharp(buf(r[name].data), {
        raw: { width: r[name].width, height: r[name].height, channels: 4 },
      })
        .png()
        .toFile(join(dir, `${name}.png`));
    for (const [suffix, m] of [
      ['', r.mask],
      ['-behind', r.behindMask],
    ] as const) {
      writeFileSync(join(dir, `regions${suffix}.json`), JSON.stringify(m.facts));
      const raw = { width: m.facts.width, height: m.facts.height, channels: 1 as const };
      await sharp(buf(m.data), { raw })
        .png()
        .toFile(join(dir, `mask${suffix}.png`));
      await sharp(buf(m.outside), { raw })
        .png()
        .toFile(join(dir, `mask${suffix}-outside.png`));
    }
    const faces = Object.fromEntries(
      design.surfaces.map((s) => ['surface:' + s.id, { face: s.roomFace, region: s.region }]),
    );
    writeFileSync(join(dir, 'grounding.json'), JSON.stringify({ scene: r.scene, azimuth, faces }, null, 1));
    writeFileSync(join(dir, 'request-on.json'), JSON.stringify(r.scene));
    writeFileSync(join(dir, 'layout.json'), JSON.stringify({ layout: r.layout, size: r.size }));
    // Against what the app sent.
    const [a, b] = await Promise.all(
      [join(from, 'input.png'), join(dir, 'input.png')].map((f) => sharp(f).removeAlpha().raw().toBuffer()),
    );
    let differ = 0,
      most = 0;
    for (let i = 0; i < a.length; i++) {
      const d = Math.abs(a[i] - b[i]);
      if (d) differ++;
      most = Math.max(most, d);
    }
    const facts = JSON.stringify(JSON.parse(readFileSync(join(from, 'facts.json'), 'utf8')));
    console.log(
      id,
      'input values differing',
      differ,
      'most',
      most,
      'facts same',
      facts === JSON.stringify(r.scene),
    );
  }
} finally {
  await browser.close();
}
