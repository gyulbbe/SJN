/**
 * The side-tile AI trial's captures (no AI call): each scene (specs.ts) drawn as editor.tsx `capture`
 * draws it for today's method (orbit, one After frame, regions, fixture and surface boxes, the
 * widened-joints frame, the room behind the fixtures and its less glossy copy), with the renderer of
 * one commit (revision.ts): `before` 6e0ca52, `after` 3037c8e (HEAD of the trial branch).
 *
 * Usage: node tests/run-browser-test.mjs tests/side-tile-ai/capture.ts --rev before|after [--only olive-0,...] [--gpu]
 * Output: test-results/side-tile-ai-20261121/<rev>/scenes/<scene>/
 *   capture.png input.png joints.png behind.png soft.png mask.png mask-outside.png regions.json
 *   mask-behind.png regions-behind.json grounding.json prompt.txt layout.json spec.json
 * HOSE_PARTS=1 (step 146, tests/hose-3d): also the capture again (same view), with the standard shower's
 * hose meshes (userData.showerPart 'hose') casting no shadow, and hidden; the editor's 3D view with the
 * hose hidden; and the 2D editor (PhotoCompositor, 1200 × 800):
 *   capture-again.png hose-noshadow.png hose-hidden.png editor-3d-hidden.png editor-2d.png hose.json, and
 *   the scene without its shower (any fixture whose id has "shower"): capture-bare.png editor-3d-bare.png
 *   editor-2d-bare.png
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { chromium } from '@playwright/test';
import { build, type Plugin } from 'esbuild';
import sharp from 'sharp';
import { trialCatalog } from './catalog';
import { GLARE_CANDIDATES } from '../editor-glare/candidates.mjs';
import { CANDIDATES as DEPTH_CANDIDATES } from '../room-depth/candidates.mjs';

/** Renderer candidates by name: room depth (item 2) and editor glare (item 3). */
const CANDIDATES = { ...DEPTH_CANDIDATES, ...GLARE_CANDIDATES };
import { OUT, REVISIONS } from './paths.mjs';
import { revisionPlugin } from './revision';
import { sceneSpecs } from './specs';

const arg = (name: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : undefined;
};
// A room-depth candidate (tests/room-depth/candidates.mjs): its base renderer with source text swaps.
const rev = arg('rev') as string;
const candidate = (
  CANDIDATES as unknown as Record<string, { base: string; patch: Record<string, [string, string][]> }>
)[rev];
if (!(rev in REVISIONS) && !candidate) throw new Error('--rev before|after|<candidate>');
const commit = candidate ? candidate.base : (REVISIONS as Record<string, string>)[rev];
const only = arg('only')?.split(',');
const gpu = process.argv.includes('--gpu');
const hoseParts = process.env.HOSE_PARTS === '1';
const hoseThick = Number(process.env.HOSE_THICK ?? 1);
const { plugin, swapped } = revisionPlugin(commit);
const patched = Object.keys(candidate?.patch ?? {});
if (swapped.some((path) => patched.some((name) => path.endsWith(name))))
  throw new Error('a patched file differs between the base commit and HEAD');
const patchPlugin: Plugin = {
  name: 'room-depth-patch',
  setup(b) {
    b.onLoad({ filter: /[.]ts$/ }, (args) => {
      const path = args.path.replace(/\\/g, '/');
      const swaps = Object.entries(candidate?.patch ?? {}).find(([name]) => path.endsWith(name))?.[1];
      if (!swaps) return undefined;
      // The checkout may have CRLF line ends; the swaps are written with LF.
      let text = readFileSync(args.path, 'utf8').replace(/\r\n/g, '\n');
      for (const [from, to] of swaps) {
        if (!text.includes(from)) throw new Error(`patch: no "${from}" in ${args.path}`);
        text = text.replace(from, to);
      }
      return { contents: text, loader: 'ts' };
    });
  },
};
console.log(`${rev} (${commit}${candidate ? ' + patch' : ''}): swapped ${swapped.join(', ') || 'none'}`);

const { records, files, imageFiles } = trialCatalog();
const SPECS = sceneSpecs(Object.keys(records)).filter((s) => !only || only.includes(s.id));
const bundle = await build({
  stdin: {
    contents: [
      "export * from './src/lib/room-viewer/renderer';",
      "export { buildSpecScene } from './tests/export-photoreal/scene-builder';",
      "export { buildFluxGrounding, visibleCeiling } from './src/lib/ai-export/scene';",
      "export { fluxInputLayout } from './src/lib/ai-export/contract';",
      "export { prepareFluxImage } from './src/lib/ai-export/client';",
      "export { buildFluxPrompt } from './src/lib/ai-export/prompt';",
      "export { fluxOrbitView, snapFluxOrbit, FLUX_BACKDROP } from './src/lib/ai-export/view';",
      "export { VIEWER_CEILING_COLOR } from './src/lib/room-viewer/ceiling';",
      "export { defaultRoomView } from './src/lib/room-viewer/view-state';",
      "export { GLARE_SOFT_ROUGHNESS, inputPxPerMm, widenedJointMm, widenJoints } from './src/lib/ai-export/joints';",
      ...(hoseParts ? ["export { PhotoCompositor } from './src/lib/render/compositor';"] : []),
    ].join(''),
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: 'browser',
  format: 'iife',
  globalName: 'Lib',
  plugins: [patchPlugin, plugin],
});
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  args: gpu
    ? ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=d3d11', '--enable-gpu']
    : ['--enable-webgl', '--ignore-gpu-blocklist', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'],
});
const ORIGIN = 'http://127.0.0.1:43247';
const summary: Record<string, unknown> = {};
try {
  const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.route(`${ORIGIN}/**`, async (route) => {
    const path = new URL(route.request().url()).pathname;
    if (path.startsWith('/images/'))
      return route.fulfill({
        body: (await import('node:fs')).readFileSync(files[decodeURIComponent(path.slice(8))]),
      });
    return route.fulfill({ contentType: 'text/html', body: '<html><body></body></html>' });
  });
  await page.goto(`${ORIGIN}/`);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.evaluate((f) => {
    (window as unknown as { IMAGE_FILES: Record<string, string> }).IMAGE_FILES = f;
  }, imageFiles);
  for (const spec of SPECS) {
    const used = Object.fromEntries(
      [spec.wall, spec.floor, ...(spec.products ?? []).map((p) => p.materialId)].map((m) => [m, records[m]]),
    );
    const started = Date.now();
    const r = await page.evaluate(
      async ({ spec, used, hoseParts, hoseThick }) => {
        type Lib = typeof import('../../src/lib/room-viewer/renderer') &
          typeof import('../../src/lib/render/compositor') &
          typeof import('../export-photoreal/scene-builder') &
          typeof import('../../src/lib/ai-export/scene') &
          typeof import('../../src/lib/ai-export/contract') &
          typeof import('../../src/lib/ai-export/client') &
          typeof import('../../src/lib/ai-export/prompt') &
          typeof import('../../src/lib/ai-export/view') &
          typeof import('../../src/lib/room-viewer/ceiling') &
          typeof import('../../src/lib/room-viewer/view-state') &
          typeof import('../../src/lib/ai-export/joints');
        const lib = (window as unknown as { Lib: Lib }).Lib;
        const base64 = (bytes: Uint8Array | Uint8ClampedArray) => {
          let text = '';
          for (let i = 0; i < bytes.length; i += 0x8000)
            text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
          return btoa(text);
        };
        const blob64 = async (blob: Blob) => base64(new Uint8Array(await blob.arrayBuffer()));
        const built = await lib.buildSpecScene(spec, used);
        const snapshot = built.snapshot;
        const reader = async (id: string) => built.assets[id];
        const { imageWidth: width, imageHeight: height } = snapshot.scene;
        const edge = Math.min(1024, Math.max(width, height));
        // As ai-export.tsx: the picker's orbit snapped, then its view.
        const view = lib.fluxOrbitView(lib.snapFluxOrbit({ azimuth: spec.azimuth, elevation: 0 }));
        const frame = {
          width: Math.min(edge, (edge * width) / height),
          height: Math.min(edge, (edge * height) / width),
        };
        const viewer = new lib.RoomViewerRenderer();
        try {
          await viewer.setSnapshot(snapshot, reader, { background: lib.FLUX_BACKDROP });
          // HOSE_THICK (step 146, idea B1): the hose tubes drawn `hoseThick` times thicker in this capture only.
          if (hoseThick !== 1) {
            type Tube = {
              parameters: {
                path: unknown;
                tubularSegments: number;
                radius: number;
                radialSegments: number;
                closed: boolean;
              };
              constructor: new (...a: unknown[]) => unknown;
            };
            (
              viewer as unknown as {
                prepared?: {
                  after: {
                    world: {
                      traverse(
                        f: (n: {
                          isMesh?: boolean;
                          userData: Record<string, unknown>;
                          geometry: Tube;
                        }) => void,
                      ): void;
                    };
                  };
                };
              }
            ).prepared?.after.world.traverse((n) => {
              if (!n.isMesh || n.userData.showerPart !== 'hose') return;
              const p = n.geometry.parameters;
              n.geometry = new n.geometry.constructor(
                p.path,
                p.tubularSegments,
                p.radius * hoseThick,
                p.radialSegments,
                p.closed,
              ) as Tube;
            });
          }
          const blob = await viewer.export(view, { format: 'png', mode: 'after', longEdge: edge });
          const regions = viewer.regionMask(frame.width, frame.height, view);
          // Today's method (not composite): the room behind the fixtures and its less glossy copy.
          const own = viewer.exportLayers(view, { longEdge: edge });
          const behindRegions = viewer.regionMask(regions.width, regions.height, view, {
            withoutFixtures: true,
          });
          const soft = viewer.exportLayers(view, { longEdge: edge, roughness: lib.GLARE_SOFT_ROUGHNESS });
          const boxes = viewer.fixtureBounds(width, height, view);
          const surfaceBoxes = viewer.surfaceBounds(
            width,
            height,
            view,
            snapshot.scene.surfaces.filter((s) => s.region).map((s) => s.id),
          );
          viewer.render(frame.width, frame.height, view, 'after');
          const perMm = lib.inputPxPerMm(
            (face, u, v) => viewer.faceToFrame(face, u, v),
            snapshot.scene.room!,
            frame,
            lib.fluxInputLayout(frame.width, frame.height).scale,
          );
          const widened = new lib.RoomViewerRenderer();
          let joints: Blob;
          try {
            await widened.setSnapshot(lib.widenJoints(snapshot, lib.widenedJointMm(perMm)), reader, {
              background: lib.FLUX_BACKDROP,
            });
            joints = await widened.export(view, { format: 'png', mode: 'after', longEdge: edge });
          } finally {
            widened.dispose();
          }
          const bitmap = await createImageBitmap(blob);
          const layout = lib.fluxInputLayout(bitmap.width, bitmap.height);
          const grounding = await lib.buildFluxGrounding({
            snapshot,
            reader,
            capture: bitmap,
            layout,
            boxes,
            surfaceBoxes,
            ceiling: lib.visibleCeiling(regions) ? lib.VIEWER_CEILING_COLOR : undefined,
            cutaway: true,
            azimuth: view.orbit ? view.orbit.azimuth : undefined,
          });
          const size = { width: bitmap.width, height: bitmap.height };
          bitmap.close();
          // The editor's own 3D view (view-state defaultRoomView, as tests/side-wall/render.ts draws it).
          const editorFrame = viewer.render(1200, 800, lib.defaultRoomView(), 'after');
          const editorCopy = document.createElement('canvas');
          editorCopy.width = editorFrame.width;
          editorCopy.height = editorFrame.height;
          editorCopy.getContext('2d')!.drawImage(editorFrame, 0, 0);
          const editor = editorCopy.toDataURL('image/png').split(',')[1];
          // HOSE_PARTS: the hose without its shadow, then hidden (restored after), and the 2D editor.
          let hose: Record<string, string | number> | undefined;
          if (hoseParts) {
            type Node = {
              isMesh?: boolean;
              userData: Record<string, unknown>;
              castShadow: boolean;
              visible: boolean;
            };
            const world = (
              viewer as unknown as {
                prepared?: { after: { world: { traverse(f: (n: Node) => void): void } } };
              }
            ).prepared?.after.world;
            const hoses: Node[] = [];
            world?.traverse((n) => {
              if (n.isMesh && n.userData.showerPart === 'hose') hoses.push(n);
            });
            const shot = async () =>
              blob64(await viewer.export(view, { format: 'png', mode: 'after', longEdge: edge }));
            hose = { meshes: hoses.length, again: await shot() };
            if (hoses.length) {
              for (const h of hoses) h.castShadow = false;
              hose.noShadow = await shot();
              for (const h of hoses) h.visible = false;
              hose.hidden = await shot();
              const hiddenFrame = viewer.render(1200, 800, lib.defaultRoomView(), 'after');
              const hiddenCopy = document.createElement('canvas');
              hiddenCopy.width = hiddenFrame.width;
              hiddenCopy.height = hiddenFrame.height;
              hiddenCopy.getContext('2d')!.drawImage(hiddenFrame, 0, 0);
              hose.editorHidden = hiddenCopy.toDataURL('image/png').split(',')[1];
              for (const h of hoses) {
                h.castShadow = true;
                h.visible = true;
              }
            }
            // The scene without its shower (where the shower is, in every view): 2D editor, 3D view, capture.
            const bare = {
              ...snapshot,
              scene: {
                ...snapshot.scene,
                fixtures: snapshot.scene.fixtures.filter((f) => !f.id.includes('shower')),
              },
            };
            for (const [key, shot] of [
              ['editor2d', snapshot],
              ['editor2dBare', bare],
            ] as const) {
              const compositor = new lib.PhotoCompositor();
              try {
                await compositor.setSnapshot(shot, reader);
                hose[key] = await blob64(await compositor.exportImage(shot, 1200, 800, 'image/png', false));
              } finally {
                compositor.dispose();
              }
            }
            const bareViewer = new lib.RoomViewerRenderer();
            try {
              await bareViewer.setSnapshot(bare, reader, { background: lib.FLUX_BACKDROP });
              hose.captureBare = await blob64(
                await bareViewer.export(view, { format: 'png', mode: 'after', longEdge: edge }),
              );
              const bareFrame = bareViewer.render(1200, 800, lib.defaultRoomView(), 'after');
              const bareCopy = document.createElement('canvas');
              bareCopy.width = bareFrame.width;
              bareCopy.height = bareFrame.height;
              bareCopy.getContext('2d')!.drawImage(bareFrame, 0, 0);
              hose.editor3dBare = bareCopy.toDataURL('image/png').split(',')[1];
            } finally {
              bareViewer.dispose();
            }
          }
          return {
            hose,
            editor,
            capture: await blob64(blob),
            input: await blob64(await lib.prepareFluxImage(blob)),
            joints: await blob64(joints),
            behind: { width: own.width, height: own.height, data: base64(own.shadowed) },
            soft: { width: soft.width, height: soft.height, data: base64(soft.shadowed) },
            layout,
            size,
            grounding: { scene: grounding.scene, placed: grounding.placed },
            prompt: lib.buildFluxPrompt(grounding.scene),
            mask: { width: regions.width, height: regions.height, regions: regions.regions },
            maskData: base64(regions.data),
            outsideData: base64(regions.outside),
            behindMask: {
              width: behindRegions.width,
              height: behindRegions.height,
              regions: behindRegions.regions,
            },
            behindData: base64(behindRegions.data),
            behindOutside: base64(behindRegions.outside),
          };
        } finally {
          viewer.dispose();
        }
      },
      { spec, used, hoseParts, hoseThick },
    );
    if (errors.length) throw new Error(errors.join('\n'));
    const dir = join(OUT as string, rev, 'scenes', spec.id);
    mkdirSync(dir, { recursive: true });
    const buf = (b: string) => Buffer.from(b, 'base64');
    writeFileSync(join(dir, 'capture.png'), buf(r.capture));
    writeFileSync(join(dir, 'editor-3d.png'), buf(r.editor));
    if (r.hose) {
      const names = {
        again: 'capture-again.png',
        noShadow: 'hose-noshadow.png',
        hidden: 'hose-hidden.png',
        editorHidden: 'editor-3d-hidden.png',
        editor2d: 'editor-2d.png',
        editor2dBare: 'editor-2d-bare.png',
        captureBare: 'capture-bare.png',
        editor3dBare: 'editor-3d-bare.png',
      } as const;
      for (const [key, file] of Object.entries(names))
        if (typeof r.hose[key] === 'string') writeFileSync(join(dir, file), buf(r.hose[key] as string));
      writeFileSync(join(dir, 'hose.json'), JSON.stringify({ meshes: r.hose.meshes }));
    }
    writeFileSync(join(dir, 'input.png'), buf(r.input));
    writeFileSync(join(dir, 'joints.png'), buf(r.joints));
    for (const [name, layer] of [
      ['behind.png', r.behind],
      ['soft.png', r.soft],
    ] as const)
      await sharp(buf(layer.data), { raw: { width: layer.width, height: layer.height, channels: 4 } })
        .png()
        .toFile(join(dir, name));
    writeFileSync(join(dir, 'grounding.json'), JSON.stringify(r.grounding, null, 1));
    writeFileSync(join(dir, 'layout.json'), JSON.stringify({ layout: r.layout, size: r.size }));
    writeFileSync(join(dir, 'prompt.txt'), r.prompt);
    writeFileSync(join(dir, 'spec.json'), JSON.stringify(spec, null, 1));
    writeFileSync(join(dir, 'regions.json'), JSON.stringify(r.mask));
    writeFileSync(join(dir, 'regions-behind.json'), JSON.stringify(r.behindMask));
    for (const [name, data, m] of [
      ['mask.png', r.maskData, r.mask],
      ['mask-outside.png', r.outsideData, r.mask],
      ['mask-behind.png', r.behindData, r.behindMask],
      ['mask-behind-outside.png', r.behindOutside, r.behindMask],
    ] as const)
      await sharp(buf(data), { raw: { width: m.width, height: m.height, channels: 1 } })
        .png()
        .toFile(join(dir, name));
    summary[spec.id] = {
      input: [r.layout.width, r.layout.height],
      prompt: r.prompt.length,
      ms: Date.now() - started,
    };
    console.log(rev, spec.id, JSON.stringify(summary[spec.id]));
  }
} finally {
  await browser.close();
}
writeFileSync(
  join(OUT as string, rev, 'capture-summary.json'),
  JSON.stringify({ rev: commit, patch: candidate?.patch, swapped, gpu, summary }, null, 1),
);
