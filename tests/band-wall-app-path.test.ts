/**
 * Step 189 (docs/band-wall-20261224.md 8절): the request with the camera's side and the region's shape
 * (request-on.json of band-wall/capture.ts; the app's request since step 190) through the app's own server code
 * (runFluxExport), its AI binding the trial's temporary Worker with the ledger. REAL CALLS, so it runs only when
 * named: BAND_PATH=<tree>:<id start>:<seed>[,…] [BAND_PATH_OUT=…]; BAND_PATH_DRY=1 compares the sentences only.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { runFluxExport } from '../src/lib/ai-export/server';
import { fluxCall } from './export-photoreal/ai';
import { fluxNeurons } from './export-photoreal/budget';

vi.mock('../src/lib/auth/d1', () => ({
  getD1Actor: vi.fn(async () => ({ id: 'fixture-user', isAdmin: false })),
}));
const asked = (process.env.BAND_PATH ?? '').split(',').filter(Boolean);
const dry = process.env.BAND_PATH_DRY === '1';
const out = process.env.BAND_PATH_OUT ?? 'test-results/band-wall/path';

describe.skipIf(!asked.length)('the app’s request path with the region view on', () => {
  it.each(asked)(
    '%s',
    async (name) => {
      const [tree, start, seed] = name.split(':');
      const root = join('test-results/band-wall', tree, 'scenes');
      const id = readdirSync(root).find((d) => d.startsWith(start))!;
      const input = readFileSync(join(root, id, 'input.png'));
      const { width = 0, height = 0 } = await sharp(input).metadata();
      const form = new FormData();
      form.set('seed', seed);
      form.set('image', new Blob([new Uint8Array(input)], { type: 'image/png' }), 'after.png');
      form.set('scene', readFileSync(join(root, id, 'request-on.json'), 'utf8'));
      const run = vi.fn(
        async (
          model: string,
          payload: { multipart: { body: ReadableStream; contentType: string } },
        ): Promise<Response> => {
          const sent = await new Response(payload.multipart.body, {
            headers: { 'Content-Type': payload.multipart.contentType },
          }).formData();
          const prompt = String(sent.get('prompt'));
          // The trial's P3, word for word (band-wall/answers.ts).
          expect(prompt).toBe(
            readFileSync(join('test-results/band-wall/P3/scenes', id, 'prompt.txt'), 'utf8'),
          );
          if (dry) return Response.json({ image: input.toString('base64') });
          const size = { width: Number(sent.get('width')), height: Number(sent.get('height')) };
          const image = Buffer.from(await (sent.get('input_image_0') as Blob).arrayBuffer());
          const answer = await fluxCall(
            {
              round: 'step-189',
              method: 'current',
              scene: `band-path-${id}`,
              seed: Number(sent.get('seed')),
              model,
              estimate: fluxNeurons([{ width, height }], size),
              sizes: { inputs: 1, input: [width, height], output: [size.width, size.height] },
            },
            { images: [image], prompt, ...size, seed: Number(sent.get('seed')) },
          );
          return Response.json({ image: Buffer.from(answer.image).toString('base64') });
        },
      );
      const response = await runFluxExport(
        new Request('https://sjn.example/api/export/photoreal', {
          method: 'POST',
          headers: { origin: 'https://sjn.example' },
          body: form,
        }),
        { platform: 'cloudflare', APP_ENV: 'development', STORAGE_MODE: 'd1', AI: { run } } as never,
      );
      expect(response.status).toBe(200);
      expect(run).toHaveBeenCalledTimes(1);
      if (dry) return;
      mkdirSync(join(out, 'raw'), { recursive: true });
      writeFileSync(
        join(out, 'raw', `${id}-${seed}.png`),
        await sharp(Buffer.from(await response.arrayBuffer()))
          .png()
          .toBuffer(),
      );
    },
    240_000,
  );
});
