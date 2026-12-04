import { existsSync, mkdirSync, readFileSync, appendFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import sharp from 'sharp';
import { FLUX_MODEL } from '../../src/lib/ai-export/contract';
import { requestDirectionPhoto } from '../../src/lib/direction-photo/client';
import type { DirectionPhotoSpec } from '../../src/lib/direction-photo/contract';
import { runDirectionPhoto } from '../../src/lib/direction-photo/server';
import { fluxCall } from '../export-photoreal/ai';
import { fluxNeurons } from '../export-photoreal/budget';
import { BASIN_SIDE_LEDGER } from '../export-photoreal/paths.mjs';
import { OUT, RUNS } from './paths.mjs';

/**
 * Step 90's two Cloudflare calls (docs/basin-side-20261204.md 6절), through the app's request path:
 * the material form's request (requestDirectionPhoto: the app's guide, no photo, the spec with the
 * shape and the colour, app-n1-prep.ts) to the route (runDirectionPhoto: its checks and its prompt)
 * and from the route's AI binding to the local temporary Worker of the signed-in account, written in
 * item 11's own ledger (tests/export-photoreal/ai.ts fluxCall: the day's share over both ledgers, no
 * retry). Only the login check is a double (as in tests/direction-photo-server.test.ts).
 *
 * Skipped unless BASIN_N1_CF names the places to send (01, 15 or 01,15); a place with an answer is
 * never sent again. EXPORT_PHOTOREAL_ROOT must be this checkout and EXPORT_PHOTOREAL_AI_URL the Worker.
 *
 *   BASIN_N1_CF=01 npx vitest run tests/basin-side/app-n1-cf.test.ts
 */
vi.mock('../../src/lib/auth/d1', () => ({
  getD1Actor: vi.fn(async () => ({ id: 'basin-n1-step-90', isAdmin: true })),
}));

const PLACES = (process.env.BASIN_N1_CF ?? '').split(',').filter(Boolean);
const FAKE = !!process.env.BASIN_N1_FAKE;
const APP_N1 = path.join(OUT as string, 'app-n1');
export const appAnswer = (id: string, view: string) =>
  path.join(RUNS as string, 'cf-app', id, 'other', 'N1', `${view}-1001.png`);

describe.skipIf(!PLACES.length)('step 90: N1 through the app to Cloudflare', () => {
  it('sends each place once and keeps the answer', { timeout: 300_000 }, async () => {
    const root = path.resolve(process.env.EXPORT_PHOTOREAL_ROOT ?? '').toLowerCase();
    expect(root).toBe(path.resolve(process.cwd()).toLowerCase());
    expect(process.env.EXPORT_PHOTOREAL_AI_URL).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
    const realFetch = globalThis.fetch;
    for (const place of PLACES) {
      const input = JSON.parse(readFileSync(path.join(APP_N1, place, 'input.json'), 'utf8')) as {
        id: string;
        view: string;
        product: number;
        seed: number;
        spec: DirectionPhotoSpec;
      };
      // BASIN_N1_FAKE=1: the whole path with the guide sent back instead of a call (no ledger row).
      const out = FAKE
        ? path.join(APP_N1, 'fake', `${input.id}-${input.view}.png`)
        : appAnswer(input.id, input.view);
      if (existsSync(out)) continue;
      const guide = readFileSync(path.join(APP_N1, place, 'guide.png'));
      // The trial's N1 prompt of the same place and seed, as sent on 12-04 (held-out stage): the
      // route must write the same, or nothing is sent.
      const trial = readFileSync(
        path.join(RUNS as string, 'cf', input.id, 'other', 'N1', 'prompts.jsonl'),
        'utf8',
      )
        .split(/\r?\n/)
        .filter(Boolean)
        .map((line) => JSON.parse(line) as { view: string; seed: number; prompt: string })
        .find((row) => row.view === input.view && row.seed === input.seed);
      if (!trial) throw new Error(`${place}: no trial N1 prompt`);
      const sent: { prompt: string; images: number }[] = [];
      // The route's AI binding: the model's own fields, through the ledger to the Worker.
      const env = {
        platform: 'cloudflare' as const,
        APP_ENV: 'development',
        STORAGE_MODE: 'd1',
        AI: {
          run: async (
            model: string,
            payload: { multipart: { body: ReadableStream; contentType: string } },
          ) => {
            const fields = await new Response(payload.multipart.body, {
              headers: { 'Content-Type': payload.multipart.contentType },
            }).formData();
            const images: Buffer[] = [];
            for (let i = 0; fields.has(`input_image_${i}`); i++)
              images.push(Buffer.from(await (fields.get(`input_image_${i}`) as Blob).arrayBuffer()));
            const width = Number(fields.get('width')),
              height = Number(fields.get('height'));
            const sizes = await Promise.all(
              images.map(async (image) => {
                const m = await sharp(image).metadata();
                return { width: m.width!, height: m.height! };
              }),
            );
            const prompt = String(fields.get('prompt'));
            sent.push({ prompt, images: images.length });
            if (prompt !== trial.prompt || images.length !== 1 || model !== FLUX_MODEL)
              throw new Error(`${place}: not the trial's N1 request; nothing sent`);
            if (FAKE)
              return Response.json({
                image: (await sharp(images[0]).resize(width, height).png().toBuffer()).toString('base64'),
              });
            const { image } = await fluxCall(
              {
                round: 'basin-side-app',
                method: 'N1-app',
                scene: `${input.id}-other-${input.view}`,
                seed: Number(fields.get('seed')),
                model,
                estimate: fluxNeurons(sizes, { width, height }),
                sizes: { inputs: images.length, output: [width, height] },
                ledger: BASIN_SIDE_LEDGER as string,
              },
              { images, prompt, width, height, seed: Number(fields.get('seed')) },
            );
            return Response.json({ image: image.toString('base64') });
          },
        },
      };
      // The page's fetch reaches the route; the ledger's own fetch goes out to the Worker.
      vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
        if (String(url) !== '/api/materials/direction-photo') return realFetch(url, init);
        const request = new Request('https://sjn.local/api/materials/direction-photo', {
          ...init,
          headers: { ...(init?.headers as Record<string, string>), origin: 'https://sjn.local' },
        });
        const response = await runDirectionPhoto(request, env);
        // Kept as the route answered, before the page decodes it (the page's decode needs a browser:
        // step 90's first call was lost there, its answer read by nothing).
        if (response.ok) {
          mkdirSync(path.dirname(out), { recursive: true });
          await sharp(Buffer.from(await response.clone().arrayBuffer()))
            .png()
            .toFile(out);
        }
        return response;
      });
      try {
        // The page's own request; its decode (createImageBitmap) has no node counterpart.
        await requestDirectionPhoto({
          guide: new Blob([new Uint8Array(guide)], { type: 'image/png' }),
          refs: [],
          seed: input.seed,
          spec: input.spec,
          signal: new AbortController().signal,
          userId: 'basin-n1-step-90',
        }).catch((error: unknown) => {
          if (!(error instanceof ReferenceError && /createImageBitmap/.test(error.message))) throw error;
        });
        expect(sent).toHaveLength(1);
        expect(sent[0].images).toBe(1);
        expect(existsSync(out)).toBe(true);
        appendFileSync(
          path.join(path.dirname(out), 'prompts.jsonl'),
          JSON.stringify({
            view: input.view,
            seed: input.seed,
            spec: input.spec,
            prompt: sent[0].prompt,
            sameAsTrialN1: trial.prompt === sent[0].prompt,
          }) + '\n',
        );
      } finally {
        vi.unstubAllGlobals();
      }
    }
  });
});
