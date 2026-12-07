/**
 * Step 138 2단계 (docs/hole-trace-20261206.md 2절): new basin answers through the app's whole path.
 * Chrome drives the local app (http://127.0.0.1:4123, main f8288ef as it is: the material form and
 * its direction-photo generator, with the class's guide shape picked and the product's site photo as
 * the reference). The page's POST /api/materials/direction-photo is answered here by the app's own
 * route (runDirectionPhoto: its checks, its prompt) whose AI binding goes through the item ledger
 * (CF_ITEM=hole-trace, tests/export-photoreal/ai.ts fluxCall: item cap, UTC day 9,000, KST day 150)
 * to the temporary Worker of the signed-in account. Only the login check is a double (as in
 * tests/basin-side/app-n1-cf.test.ts), and the browser's BiRefNet is a double that gives the
 * product's prepared cut-out (no model download); the picked candidate's cut-out turns white clear.
 * The page then runs fillHolesPng exactly as the app does.
 *
 * Per place: a left place sends its two 왼쪽 candidates (left1: the first only), a back place its first 뒤 candidate; every
 * other job of the run is answered 500 here without a call (not a limit, so the run goes on). Kept
 * per place under test-results/hole-trace/app/<place>/: the route's answers as received (raw-N.png),
 * the screen's candidates (screen-N.png, after the page's fill), the requests (requests.json). With
 * HOLE_TRACE_SAVE the place is registered (고른 사진 넣기 → 자재 등록) and the stored 왼쪽 photo is
 * compared with the screen candidate; with HOLE_TRACE_FIX a "고칠 점" of the picked 왼쪽 candidate is
 * sent (two calls) and its earlier picture compared with the screen candidate at the guide's size.
 * HOLE_TRACE_AUTO=1 does both, once over all runs (OUT/auto.json), at the first 왼쪽 place whose
 * screen candidate the page filled (it differs from every route answer). A place with a done.json is
 * never sent again.
 *
 *   HOLE_TRACE_PLACES=B6-left,B19-back [HOLE_TRACE_SAVE=B6-left] [HOLE_TRACE_FIX=B6-left]
 *   CF_ITEM=hole-trace CF_ITEM_CAP=11500 EXPORT_PHOTOREAL_ROOT=C:/dev/SJN-dev
 *   EXPORT_PHOTOREAL_AI_URL=http://127.0.0.1:9199 npx vitest run tests/hole-trace/app-path.test.ts
 * HOLE_TRACE_FAKE=1: the whole path with the guide sent back instead of a call (no ledger row).
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium, type Locator, type Page } from 'playwright';
import sharp from 'sharp';
import { describe, expect, it, vi } from 'vitest';
import { authenticatedApp, type AuthenticatedApp } from '../../e2e/helpers/authenticated-app';
import { runDirectionPhoto } from '../../src/lib/direction-photo/server';
import { fluxCall, StopRun } from '../export-photoreal/ai';
import { fluxNeurons } from '../export-photoreal/budget';
import { CLASSES } from '../sanitary-guides/classes';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';

const actor = { id: '' };
vi.mock('../../src/lib/auth/d1', () => ({
  getD1Actor: vi.fn(async () => ({ id: actor.id, isAdmin: true })),
}));

const BASE = 'http://127.0.0.1:4123';
const OUT = 'test-results/hole-trace/app';
const list = (name: string) => (process.env[name] ?? '').split(',').filter(Boolean);
const PLACES = list('HOLE_TRACE_PLACES');
const SAVE = new Set(list('HOLE_TRACE_SAVE'));
const FIX = new Set(list('HOLE_TRACE_FIX'));
const FAKE = !!process.env.HOLE_TRACE_FAKE;
const AUTO = !!process.env.HOLE_TRACE_AUTO;
/** Stage 2's share (step-138): 37 calls at most, over every run. */
const STAGE_CALLS = 37;

const manifest = JSON.parse(readFileSync(path.join(PREP, 'manifest.json'), 'utf8')) as Manifest;
const stageCalls = () => {
  const file = 'test-results/hole-trace/cf-ledger.jsonl';
  if (!existsSync(file)) return 0;
  return (
    readFileSync(file, 'utf8')
      .split(/\r?\n/)
      .filter(Boolean)
      .map((line) => JSON.parse(line) as { round?: string; status?: unknown })
      // A refused row was never sent (the ledger said no before the call).
      .filter((row) => row.round === 'hole-trace-app' && row.status !== 'refused').length
  );
};

/** The double of the browser's BiRefNet worker: the reference's prepared cut-out, else white → clear. */
async function installCutoutDouble(page: Page, cutoutPng: Buffer) {
  await page.addInitScript((cutout: string) => {
    const bytes = Uint8Array.from(atob(cutout), (c) => c.charCodeAt(0));
    class Double extends EventTarget {
      onmessage: ((event: MessageEvent) => void) | null = null;
      onerror = null;
      onmessageerror = null;
      postMessage(message: { id: number; blob?: Blob }) {
        void (async () => {
          const bitmap = await createImageBitmap(message.blob!);
          const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
          const context = canvas.getContext('2d')!;
          const asked = (window as unknown as { __holeTraceCutout?: boolean }).__holeTraceCutout;
          if (asked) {
            // The reference photo: its prepared cut-out at the size asked.
            const prepared = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
            context.drawImage(prepared, 0, 0, bitmap.width, bitmap.height);
          } else {
            context.drawImage(bitmap, 0, 0);
            const image = context.getImageData(0, 0, bitmap.width, bitmap.height);
            for (let i = 0; i < image.data.length; i += 4)
              if (image.data[i] > 250 && image.data[i + 1] > 250 && image.data[i + 2] > 250)
                image.data[i + 3] = 0;
            context.putImageData(image, 0, 0);
          }
          const blob = await canvas.convertToBlob({ type: 'image/png' });
          this.onmessage?.(
            new MessageEvent('message', {
              data: {
                type: 'result',
                id: message.id,
                result: {
                  blob,
                  width: bitmap.width,
                  height: bitmap.height,
                  analysisWidth: 512,
                  analysisHeight: 512,
                  backend: 'wasm',
                  precision: 'fp32',
                  downloadMs: 0,
                  initializationMs: 0,
                  processingMs: 1,
                  inferenceMs: 1,
                  cacheSource: 'memory',
                },
              },
            }),
          );
        })();
      }
      terminate() {}
    }
    (window as unknown as { Worker: unknown }).Worker = Double;
  }, cutoutPng.toString('base64'));
}

/** An image element's bytes as the page holds them. */
const imageBytes = async (image: Locator) =>
  Buffer.from(
    await image.evaluate(async (node) => {
      const blob = await (await fetch((node as HTMLImageElement).src)).blob();
      return [...new Uint8Array(await blob.arrayBuffer())];
    }),
  );
const sha = (b: Buffer) => createHash('sha256').update(b).digest('hex');

type Place = { place: string; id: string; view: 'left' | 'back'; calls: number };
/** `B6-left` (two 왼쪽 calls), `B20-left1` (one), `B19-back` (one 뒤 call). */
const parse = (place: string): Place => {
  const [id, kind] = place.split('-');
  if (kind === 'left') return { place, id, view: 'left', calls: 2 };
  if (kind === 'left1') return { place, id, view: 'left', calls: 1 };
  if (kind === 'back') return { place, id, view: 'back', calls: 1 };
  throw new Error(`${place}: left, left1 or back`);
};

describe.skipIf(!PLACES.length)('step 138: basin answers through the app path', () => {
  it('sends each place through the screen once', { timeout: 3_600_000 }, async () => {
    if (!FAKE) {
      expect(path.resolve(process.env.EXPORT_PHOTOREAL_ROOT ?? '').toLowerCase()).toBe(
        path.resolve(process.cwd()).toLowerCase(),
      );
      expect(process.env.EXPORT_PHOTOREAL_AI_URL).toMatch(/^http:\/\/127\.0\.0\.1:\d+$/);
      expect(process.env.CF_ITEM).toBe('hole-trace');
    }
    const browser = await chromium.launch({ channel: 'chrome', headless: true });
    try {
      for (const p of PLACES.map(parse)) {
        const dir = path.join(OUT, p.place);
        if (existsSync(path.join(dir, 'done.json'))) continue;
        mkdirSync(dir, { recursive: true });
        const cls = CLASSES.find((c) => c.id === p.id)!;
        const product = manifest[p.id].other!;
        const shape = (cls.model as { shape: string }).shape;
        const context = await browser.newContext({ viewport: { width: 1440, height: 1000 }, baseURL: BASE });
        const page = await context.newPage();
        let app: AuthenticatedApp | undefined;
        try {
          app = await authenticatedApp(page as never);
          actor.id = app.actor.id;
          await installCutoutDouble(page, readFileSync(product.cutout));
          // What the route was asked and answered, in order.
          const requests: {
            n: number;
            direction: string;
            seed: number;
            sent: boolean;
            status: number;
            refs: number;
            previous?: string;
            raw?: string;
            prompt?: string;
          }[] = [];
          const allowed: Record<string, number> = {};
          let stopped: string | undefined;
          await page.route('**/api/materials/direction-photo', async (route) => {
            const original = route.request();
            const body = original.postDataBuffer()!;
            const contentType = original.headers()['content-type'];
            const form = await new Response(new Uint8Array(body), {
              headers: { 'content-type': contentType },
            }).formData();
            const spec = JSON.parse(String(form.get('spec'))) as { direction: string };
            const seed = Number(form.get('seed'));
            const previous = form.get('previous');
            const n = requests.length + 1;
            const row: (typeof requests)[number] = {
              n,
              direction: spec.direction,
              seed,
              sent: false,
              status: 500,
              refs: form.getAll('refs').length,
            };
            requests.push(row);
            if (previous instanceof Blob) {
              const file = path.join(dir, `previous-${n}.png`);
              writeFileSync(file, Buffer.from(await previous.arrayBuffer()));
              row.previous = file;
            }
            if (stopped || (allowed[spec.direction] ?? 0) <= 0 || stageCalls() >= STAGE_CALLS)
              return route.fulfill({
                status: 500,
                json: {
                  error: stopped ? `hole-trace: 멈춤(${stopped})` : 'hole-trace: 이 방향은 보내지 않음',
                },
              });
            allowed[spec.direction]--;
            const request = new Request(`${BASE}/api/materials/direction-photo`, {
              method: 'POST',
              headers: {
                'content-type': contentType,
                origin: BASE,
                ...(original.headers()['x-sjn-user-id'] && {
                  'X-SJN-User-Id': original.headers()['x-sjn-user-id'],
                }),
              },
              body: new Uint8Array(body),
            });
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
                  row.prompt = String(fields.get('prompt'));
                  // The fake answer: the saved step-134 answer of this place (holes and all), else the guide.
                  const saved = `test-results/basin-side-20261204/runs/cf/${p.id}/other/N1R/${p.view}-1003.png`;
                  if (FAKE && existsSync(saved))
                    return Response.json({
                      image: (await sharp(saved).resize(width, height).png().toBuffer()).toString('base64'),
                    });
                  if (FAKE)
                    return Response.json({
                      image: (
                        await sharp(images[0])
                          .flatten({ background: '#ffffff' })
                          .resize(width, height)
                          .png()
                          .toBuffer()
                      ).toString('base64'),
                    });
                  const sizes = await Promise.all(
                    images.map(async (image) => {
                      const m = await sharp(image).metadata();
                      return { width: m.width!, height: m.height! };
                    }),
                  );
                  const { image } = await fluxCall(
                    {
                      round: 'hole-trace-app',
                      method: previous instanceof Blob ? 'N1-app-fix' : 'N1-app',
                      scene: `${p.place}-${n}`,
                      seed: Number(fields.get('seed')),
                      model,
                      estimate: fluxNeurons(sizes, { width, height }),
                      sizes: { inputs: images.length, output: [width, height] },
                    },
                    { images, prompt: row.prompt, width, height, seed: Number(fields.get('seed')) },
                  );
                  return Response.json({ image: image.toString('base64') });
                },
              },
            };
            let response: Response;
            try {
              response = await runDirectionPhoto(request, env);
            } catch (error) {
              if (error instanceof StopRun) stopped = error.message;
              row.sent = !(error instanceof StopRun);
              return route.fulfill({
                status: 503,
                json: { error: `hole-trace: ${error instanceof Error ? error.message : String(error)}` },
              });
            }
            row.sent = true;
            row.status = response.status;
            const bytes = Buffer.from(await response.arrayBuffer());
            if (response.ok) {
              row.raw = path.join(dir, `raw-${n}.png`);
              writeFileSync(row.raw, bytes);
            }
            writeFileSync(path.join(dir, 'requests.json'), JSON.stringify(requests, null, 1));
            return route.fulfill({
              status: response.status,
              headers: Object.fromEntries(response.headers),
              body: bytes,
            });
          });

          await page.goto('/');
          await page.getByRole('button', { name: '기본 공간으로 시작', exact: true }).click();
          await page.getByRole('button', { name: '공간 만들기', exact: true }).click();
          await page.getByTestId('editor-canvas').waitFor({ timeout: 60000 });
          await page.getByRole('button', { name: '신규 자재 등록', exact: true }).click();
          const form = page.getByRole('dialog', { name: '신규 자재 등록', exact: true });
          await form.getByLabel('상품명').fill(`구멍 흔적 ${p.place} ${product.cd}`);
          await form.getByLabel('카테고리', { exact: true }).selectOption('basin');
          const [w, h, d] = product.sizeMm.map(Math.round);
          await form.getByLabel('가로 (mm)', { exact: true }).fill(String(w));
          await form.getByLabel('높이 (mm)', { exact: true }).fill(String(h));
          await form.getByLabel('깊이 (mm)', { exact: true }).fill(String(d));
          await form.getByLabel('설치 방식', { exact: true }).selectOption(cls.installation);
          const generator = form.getByTestId('ai-direction-photos');
          await generator.getByText('AI로 방향 사진 만들기', { exact: true }).click();
          await generator.getByLabel('가이드 모양', { exact: true }).selectOption(shape);
          await page.evaluate(() => {
            (window as unknown as { __holeTraceCutout?: boolean }).__holeTraceCutout = true;
          });
          await generator
            .getByLabel('+ 참고 사진 올리기(1~3장)', { exact: true })
            .setInputFiles(product.photo);
          await generator
            .getByRole('img', { name: '참고 사진 1(배경 지움)', exact: true })
            .waitFor({ timeout: 60000 });
          await page.evaluate(() => {
            (window as unknown as { __holeTraceCutout?: boolean }).__holeTraceCutout = false;
          });
          const direction = p.view === 'left' ? '왼쪽' : '뒤';
          await generator
            .getByTestId('ai-guides')
            .getByRole('img', { name: `${direction} 가이드`, exact: true })
            .waitFor({ timeout: 60000 });
          await page.waitForTimeout(1500);
          allowed[p.view] = p.calls;
          await generator.getByRole('button', { name: '방향 사진 만들기', exact: true }).click();
          const candidates = generator.getByRole('group', { name: `${direction} 후보` });
          // A refused call (StopRun → 503) ends the page's run with no candidate: stop there.
          await expect
            .poll(
              async () =>
                !!stopped || (await candidates.getByRole('button', { name: /후보 \d$/ }).count()) > 0,
              {
                timeout: 600000,
              },
            )
            .toBe(true);
          if (stopped && !(await candidates.getByRole('button', { name: /후보 \d$/ }).count())) {
            writeFileSync(path.join(dir, 'stopped.json'), JSON.stringify({ stopped, requests }, null, 1));
            console.log(`${p.place}: stopped (${stopped})`);
            break;
          }
          await expect.poll(() => generator.getByText(/만드는 중/).count(), { timeout: 600000 }).toBe(0);
          const screens: string[] = [];
          for (let i = 1; i <= 2; i++) {
            const button = generator.getByRole('button', { name: `${direction} 후보 ${i}`, exact: true });
            if (!(await button.count())) continue;
            const file = path.join(dir, `screen-${i}.png`);
            writeFileSync(file, await imageBytes(button.locator('img')));
            screens.push(file);
          }
          await page.screenshot({ path: path.join(dir, 'page.png') });
          const result: Record<string, unknown> = { place: p.place, product: product.cd, shape, screens };
          // The candidate to save or fix: the first made one.
          // The candidate the page changed (filled): a screen candidate whose pixels no route answer
          // has (the page decodes every answer and writes it again as a PNG, the same pixels).
          const rgb = async (b: Buffer | string) => sharp(b).removeAlpha().raw().toBuffer();
          const rawFiles = requests.filter((r) => r.raw).map((r) => r.raw!);
          const rawPixels = await Promise.all(rawFiles.map((f) => rgb(f)));
          const screenPixels = await Promise.all(screens.map((f) => rgb(f)));
          const filled = screenPixels.map((b) => !rawPixels.some((r) => r.equals(b)));
          const filledAt = filled.indexOf(true);
          result.filled = filled;
          // Its own answer: the route answer whose pixels no other screen candidate has.
          const rawOf = (i: number) =>
            rawFiles.find((_, k) => !screenPixels.some((b, j) => j !== i && b.equals(rawPixels[k])));
          // HOLE_TRACE_AUTO: save and fix the first place where the page filled a candidate, once.
          const autoDone = existsSync(path.join(OUT, 'auto.json'));
          const auto = AUTO && !autoDone && filledAt >= 0 && p.view === 'left';
          const pick = (auto ? filledAt : 0) + 1;
          const doSave = SAVE.has(p.place) || auto,
            doFix = FIX.has(p.place) || auto;
          if ((doSave || doFix) && screens.length) {
            await generator.getByRole('button', { name: `${direction} 후보 ${pick}`, exact: true }).click();
          }
          if (doFix && screens.length) {
            allowed[p.view] = 2;
            const fixGroup = generator.getByRole('group', { name: `${direction} 고른 후보 고치기` });
            await fixGroup.getByText('고른 후보 고치기', { exact: true }).click();
            await fixGroup.getByRole('button', { name: '없는 물건 빼기', exact: true }).click();
            await fixGroup
              .getByRole('button', { name: `${direction} 고쳐서 다시 만들기`, exact: true })
              .click();
            await expect
              .poll(() => candidates.getByRole('button', { name: /후보 \d$/ }).count(), { timeout: 600000 })
              .toBe(4);
            for (let i = 3; i <= 4; i++) {
              const button = generator.getByRole('button', { name: `${direction} 후보 ${i}`, exact: true });
              writeFileSync(path.join(dir, `screen-${i}.png`), await imageBytes(button.locator('img')));
            }
            // The earlier picture sent: the screen candidate 1 at the guide's size (shrinkToGuide).
            const sent = requests.filter((r) => r.previous).map((r) => readFileSync(r.previous!));
            const guide = await imageBytes(
              generator
                .getByTestId('ai-guides')
                .getByRole('img', { name: `${direction} 가이드`, exact: true }),
            );
            const gm = await sharp(guide).metadata();
            const shrink = async (file: string) =>
              page.evaluate(
                async ({ b64, width, height }) => {
                  const blob = new Blob([Uint8Array.from(atob(b64), (c) => c.charCodeAt(0))]);
                  const bitmap = await createImageBitmap(blob);
                  const canvas = document.createElement('canvas');
                  canvas.width = width;
                  canvas.height = height;
                  const context = canvas.getContext('2d')!;
                  context.fillStyle = '#ffffff';
                  context.fillRect(0, 0, width, height);
                  context.imageSmoothingQuality = 'high';
                  context.drawImage(bitmap, 0, 0, width, height);
                  const out = await new Promise<Blob>((r) => canvas.toBlob((b) => r(b!), 'image/png'));
                  return [...new Uint8Array(await out.arrayBuffer())];
                },
                { b64: readFileSync(file).toString('base64'), width: gm.width!, height: gm.height! },
              );
            const fromScreen = Buffer.from(await shrink(path.join(dir, `screen-${pick}.png`)));
            const rawFirst = rawOf(pick - 1);
            const fromRaw = rawFirst ? Buffer.from(await shrink(rawFirst)) : undefined;
            result.fix = {
              pick,
              previousCount: sent.length,
              previousIsScreen: sent.map((b) => b.equals(fromScreen)),
              previousIsRaw: fromRaw ? sent.map((b) => b.equals(fromRaw)) : [],
            };
          }
          if (doSave && screens.length) {
            await generator.getByRole('button', { name: '고른 사진 넣기', exact: true }).click();
            await generator
              .getByTestId('ai-notice')
              .filter({ hasText: '칸에 넣었어요' })
              .waitFor({ timeout: 120000 });
            await form.getByRole('button', { name: '자재 등록', exact: true }).click();
            await form.waitFor({ state: 'detached', timeout: 60000 });
            const row = await app.env.DB.prepare(
              "SELECT v.payload_json AS p FROM d1_materials m JOIN d1_material_versions v ON v.id = m.current_version_id WHERE json_extract(v.payload_json, '$.name') = ?",
            )
              .bind(`구멍 흔적 ${p.place} ${product.cd}`)
              .first<{ p: string }>();
            const material = JSON.parse(row!.p) as { views: { direction: string; assetId: string }[] };
            const stored: Record<string, unknown> = {};
            for (const view of material.views) {
              const asset = await app.env.DB.prepare('SELECT object_key FROM d1_assets WHERE id = ?')
                .bind(view.assetId)
                .first<{ object_key: string }>();
              const object = await app.env.ASSET_BUCKET.get(asset!.object_key);
              const bytes = Buffer.from(await object!.arrayBuffer());
              const file = path.join(dir, `stored-${view.direction}.png`);
              writeFileSync(file, bytes);
              stored[view.direction] = file;
            }
            // The stored 왼쪽: where opaque, the screen candidate's pixels (the filled picture), and
            // not the route's answer where the fill changed it.
            const left = stored['왼쪽'] as string | undefined;
            if (left) {
              const s = await sharp(left).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
              const c = await sharp(path.join(dir, `screen-${pick}.png`))
                .ensureAlpha()
                .raw()
                .toBuffer();
              const raw = rawOf(pick - 1);
              const r = raw ? await sharp(raw).ensureAlpha().raw().toBuffer() : undefined;
              let opaque = 0,
                sameAsScreen = 0,
                filledPx = 0,
                filledSame = 0;
              for (let i = 0; i < s.info.width * s.info.height; i++) {
                if (s.data[i * 4 + 3] !== 255) continue;
                opaque++;
                const same = [0, 1, 2].every((k) => s.data[i * 4 + k] === c[i * 4 + k]);
                if (same) sameAsScreen++;
                if (r && [0, 1, 2].some((k) => r[i * 4 + k] !== c[i * 4 + k])) {
                  filledPx++;
                  if (same) filledSame++;
                }
              }
              result.save = { pick, stored, opaque, sameAsScreen, filledPx, filledSame };
            }
          }
          if (auto)
            writeFileSync(path.join(OUT, 'auto.json'), JSON.stringify({ place: p.place, pick }, null, 1));
          result.requests = requests;
          result.sha = Object.fromEntries(screens.map((f) => [path.basename(f), sha(readFileSync(f))]));
          writeFileSync(path.join(dir, 'requests.json'), JSON.stringify(requests, null, 1));
          if (stopped) {
            writeFileSync(path.join(dir, 'stopped.json'), JSON.stringify({ stopped, ...result }, null, 1));
            console.log(`${p.place}: stopped (${stopped})`);
            break;
          }
          writeFileSync(path.join(dir, 'done.json'), JSON.stringify(result, null, 1));
          console.log(
            `${p.place}: ${screens.length} candidates, ${requests.filter((r) => r.sent).length} sent`,
          );
        } finally {
          await app?.dispose();
          await context.close();
        }
      }
    } finally {
      await browser.close();
    }
  });
});
