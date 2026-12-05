import { authenticatedApp, type AuthenticatedApp } from './helpers/authenticated-app';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

let app: AuthenticatedApp | undefined;
test.afterEach(async () => {
  await app?.dispose();
  app = undefined;
});
test.use({ channel: 'chrome', actionTimeout: 20000 });
test.setTimeout(300000);

// Item 11-2 A (the user's decision, 2026-12-05, docs/basin-default-shapes-20261205.md 9절): a basin
// on a standard form is told, above the make button, that a guide shape makes its side·back photos
// closer, with a button to the shape list. Making without one is as before, to the byte. The model
// and the cut-out are doubles; no AI runs.

async function installCutoutDouble(page: Page) {
  await page.addInitScript(() => {
    class Double extends EventTarget {
      onmessage: ((event: MessageEvent) => void) | null = null;
      onerror = null;
      onmessageerror = null;
      postMessage(message: { id: number; blob?: Blob }) {
        void (async () => {
          const bitmap = await createImageBitmap(message.blob!);
          const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
          const context = canvas.getContext('2d')!;
          context.drawImage(bitmap, 0, 0);
          const image = context.getImageData(0, 0, bitmap.width, bitmap.height);
          for (let i = 0; i < image.data.length; i += 4)
            if (image.data[i] > 250 && image.data[i + 1] > 250 && image.data[i + 2] > 250)
              image.data[i + 3] = 0;
          context.putImageData(image, 0, 0);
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
  });
}

/**
 * One request as sent, but its seed (drawn at random each run): the form's field names in order, and
 * each field's bytes (text as is, files as sha256).
 */
type Sent = { direction: string; fields: [string, string][] };
const sha = (bytes: Buffer) => createHash('sha256').update(bytes).digest('hex');
/** The model double: the guide back, twice as large (what it was asked is kept). */
async function mockModel(page: Page, sent: Sent[]) {
  await page.route('**/api/materials/direction-photo', async (route) => {
    const request = route.request();
    const form = await new Response(new Uint8Array(request.postDataBuffer()!), {
      headers: { 'content-type': request.headers()['content-type'] },
    }).formData();
    const fields: [string, string][] = [];
    for (const [key, value] of form.entries())
      fields.push([
        key,
        key === 'seed'
          ? 'seed'
          : typeof value === 'string'
            ? value
            : `${value.type} ${sha(Buffer.from(await value.arrayBuffer()))}`,
      ]);
    sent.push({ direction: JSON.parse(String(form.get('spec'))).direction, fields });
    const guide = Buffer.from(await (form.get('guide') as Blob).arrayBuffer());
    const meta = await sharp(guide).metadata();
    await route.fulfill({
      contentType: 'image/png',
      body: await sharp(guide)
        .flatten({ background: '#ffffff' })
        .resize(meta.width! * 2, meta.height! * 2)
        .png()
        .toBuffer(),
    });
  });
}

/** The 자재 등록 form with a wall basin, its generator open. */
async function basinForm(page: Page) {
  await page.getByRole('button', { name: '자재 등록', exact: true }).click();
  const form = page.getByRole('dialog', { name: '자재 등록', exact: true });
  await form.getByLabel('상품명').fill('안내 시험 세면대');
  await form.getByLabel('카테고리', { exact: true }).selectOption('basin');
  await form.getByLabel('가로 (mm)', { exact: true }).fill('560');
  await form.getByLabel('높이 (mm)', { exact: true }).fill('370');
  await form.getByLabel('깊이 (mm)', { exact: true }).fill('460');
  await form.getByLabel('설치 방식', { exact: true }).selectOption('wall');
  const generator = form.getByTestId('ai-direction-photos');
  await generator.getByText('AI로 방향 사진 만들기', { exact: true }).click();
  return { form, generator };
}

async function addRef(generator: Locator) {
  const buffer = await sharp({ create: { width: 64, height: 48, channels: 3, background: '#d8d8dc' } })
    .extend({ top: 8, bottom: 8, left: 8, right: 8, background: '#ffffff' })
    .png()
    .toBuffer();
  await generator
    .getByLabel('+ 참고 사진 올리기(1~3장)', { exact: true })
    .setInputFiles({ name: 'ref.png', mimeType: 'image/png', buffer });
  await expect(generator.getByRole('img', { name: '참고 사진 1(배경 지움)', exact: true })).toBeVisible();
  await expect(generator.getByTestId('ai-guides').getByRole('img', { name: '왼쪽 가이드' })).toBeVisible({
    timeout: 30000,
  });
  await expect(generator.getByTestId('ai-guide-redraw')).toHaveCount(0, { timeout: 30000 });
}

/** Make with what is picked now: every request, sorted (the calls run in any order). */
async function makeAll(generator: Locator, sent: Sent[]) {
  sent.length = 0;
  await generator.getByRole('button', { name: '방향 사진 만들기', exact: true }).click();
  await expect.poll(() => sent.length, { timeout: 30000 }).toBe(4);
  await expect(
    generator.getByRole('group', { name: '왼쪽 후보' }).getByRole('button', { name: /후보 \d$/ }),
  ).toHaveCount(2, { timeout: 30000 });
  return sent.map((s) => JSON.stringify(s)).sort();
}

test('모양 안 고른 세면대에 안내가 보이고, 단추는 모양 칸으로 가며, 모양을 고르면 사라진다', async ({
  page,
}) => {
  app = await authenticatedApp(page);
  await installCutoutDouble(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const sent: Sent[] = [];
  await mockModel(page, sent);
  await page.goto('/admin/materials');

  const { form, generator } = await basinForm(page);
  const hint = generator.getByTestId('ai-basin-shape-hint');
  const select = generator.getByLabel('가이드 모양', { exact: true });
  await expect(select).toHaveValue('wall-round');
  await expect(hint).toBeVisible();
  await expect(hint).toContainText(
    '세면대 모양을 고르면 옆·뒤 사진이 더 정확해집니다. 안 고르면 기본 모양(벽걸이 · 둥근 그릇)으로 만들어요.',
  );
  await expect(hint).toContainText('안 골라도 만들 수 있어요.');

  // The button: to the shape list, which gets the focus.
  await form.evaluate((node) => {
    const scroller = [node, ...node.querySelectorAll('*')].find(
      (el) => el.scrollHeight > el.clientHeight + 10 && getComputedStyle(el).overflowY !== 'visible',
    );
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
  });
  await hint.getByRole('button', { name: '세면대 모양 고르기', exact: true }).click();
  await expect(select).toBeFocused();
  await expect(select).toBeInViewport();
  await page.keyboard.press('Escape');

  // Another standard form names it; the hint stays.
  await select.selectOption('pedestal-rectangular');
  await expect(hint).toContainText('기본 모양(받침대 · 사각 그릇)');
  // A guide shape: gone at once. A standard form again: back.
  await select.selectOption('semi-round');
  await expect(hint).toHaveCount(0);
  await select.selectOption('wall-round');
  await expect(hint).toBeVisible();

  // Only a front made (1.8 times as wide as deep, on the wall): no hint.
  await form.getByLabel('가로 (mm)', { exact: true }).fill('900');
  await form.getByLabel('깊이 (mm)', { exact: true }).fill('400');
  await expect(hint).toHaveCount(0);
  await form.getByLabel('가로 (mm)', { exact: true }).fill('560');
  await form.getByLabel('깊이 (mm)', { exact: true }).fill('460');
  await expect(hint).toBeVisible();

  // Not picking makes as before: the photo with every direction, the standard form, no shape.
  await addRef(generator);
  await expect(generator.getByTestId('ai-estimate')).toContainText('AI 요청 4회');
  const requests = await makeAll(generator, sent);
  for (const s of sent) {
    expect(s.fields.map(([key]) => key)).toEqual(['guide', 'refs', 'seed', 'spec']);
    expect(JSON.parse(s.fields.find(([key]) => key === 'spec')![1])).toEqual({
      category: 'basin',
      form: 'wall-round',
      direction: s.direction,
      installation: 'wall',
      sizeMm: [560, 370, 460],
      photoAngles: ['unknown'],
    });
  }
  expect(requests).toHaveLength(4);

  // Another product: no hint (a toilet).
  await form.getByLabel('카테고리', { exact: true }).selectOption('toilet');
  await expect(generator.getByLabel('변기 몸통', { exact: true })).toBeAttached();
  await expect(hint).toHaveCount(0);
  expect(errors).toEqual([]);
});

/**
 * What a basin with no shape sends and how the generator looks, written for a comparison with the
 * code before the hint (step 101): S101_RECORD=<folder> writes requests.json and the pictures.
 */
test('기록: 모양 안 고른 세면대의 요청과 화면', async ({ page }) => {
  const out = process.env.S101_RECORD;
  test.skip(!out, 'S101_RECORD 없음');
  mkdirSync(out!, { recursive: true });
  app = await authenticatedApp(page);
  await installCutoutDouble(page);
  const sent: Sent[] = [];
  await mockModel(page, sent);
  await page.goto('/admin/materials');
  const { generator } = await basinForm(page);
  await addRef(generator);
  // The generator from its shape list to the make button.
  const shot = async (name: string) => {
    await page.mouse.move(0, 0);
    const box = (await generator.getByLabel('가이드 모양', { exact: true }).boundingBox())!;
    const end = (await generator.getByTestId('ai-estimate').boundingBox())!;
    const button = (await generator.getByRole('button', { name: '방향 사진 만들기' }).boundingBox())!;
    const whole = (await generator.boundingBox())!;
    await page.screenshot({
      path: path.join(out!, name),
      clip: {
        x: whole.x,
        y: box.y - 40,
        width: whole.width,
        height: Math.max(end.y, button.y + button.height) + 16 - (box.y - 40),
      },
    });
  };
  await generator.getByTestId('ai-estimate').scrollIntoViewIfNeeded();
  await shot('no-shape.png');
  const select = generator.getByLabel('가이드 모양', { exact: true });
  await select.selectOption('semi-round');
  await expect(generator.getByTestId('ai-guide-redraw')).toHaveCount(0, { timeout: 30000 });
  await generator.getByTestId('ai-estimate').scrollIntoViewIfNeeded();
  await shot('shape-picked.png');
  // Back to no pick, then made: the requests.
  await select.selectOption('wall-round');
  await expect(generator.getByTestId('ai-guide-redraw')).toHaveCount(0, { timeout: 30000 });
  writeFileSync(path.join(out!, 'requests.json'), JSON.stringify(await makeAll(generator, sent), null, 1));
});
