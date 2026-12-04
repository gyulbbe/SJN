import { authenticatedApp, type AuthenticatedApp } from './helpers/authenticated-app';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { createHash } from 'node:crypto';
import sharp from 'sharp';

let app: AuthenticatedApp | undefined;
test.afterEach(async () => {
  await app?.dispose();
  app = undefined;
});
test.use({ channel: 'chrome', actionTimeout: 20000 });
test.setTimeout(300000);

// A basin's guide shape (item 11, 2026-12-04, docs/basin-side-20261204.md 6절): the 23 shapes of the
// sanitary-ware trial beside the four standard forms, picked once in the material form, saved with the
// material, picked again when it is opened, and drawn as its guide. A material saved before keeps no
// shape and opens on its installation's default. The model and the cut-out are doubles; no AI runs.

const NEW = '모양 시험 세면대',
  OLD = '예전 방식 세면대';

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

type Sent = { keys: string[]; refs: number; spec: Record<string, unknown>; guideHash: string };
/** The model double: the guide back, twice as large (what it was asked is kept). */
async function mockModel(page: Page, sent: Sent[]) {
  await page.route('**/api/materials/direction-photo', async (route) => {
    const request = route.request();
    const form = await new Response(new Uint8Array(request.postDataBuffer()!), {
      headers: { 'content-type': request.headers()['content-type'] },
    }).formData();
    const guide = Buffer.from(await (form.get('guide') as Blob).arrayBuffer());
    sent.push({
      keys: [...new Set(form.keys())],
      refs: form.getAll('refs').length,
      spec: JSON.parse(String(form.get('spec'))),
      guideHash: createHash('sha256').update(guide).digest('hex'),
    });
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

/** A direction's guide shown (정면 when not said), hashed (sha256 of its PNG bytes), once it is drawn. */
async function frontGuide(generator: Locator, direction = '정면') {
  const image = generator
    .getByTestId('ai-guides')
    .getByRole('img', { name: `${direction} 가이드`, exact: true });
  await expect(image).toBeVisible({ timeout: 30000 });
  const bytes = await image.evaluate(async (node) => {
    const blob = await (await fetch((node as HTMLImageElement).src)).blob();
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  return createHash('sha256').update(Buffer.from(bytes)).digest('hex');
}
/** The guide drawn for what is picked now (it is drawn again a moment after a change). */
async function settledFrontGuide(generator: Locator, not?: string) {
  let hash = '';
  await expect
    .poll(
      async () => {
        hash = await frontGuide(generator);
        return hash !== not;
      },
      { timeout: 30000 },
    )
    .toBe(true);
  // Drawn twice in a row the same: settled.
  await expect.poll(() => frontGuide(generator), { timeout: 30000 }).toBe(hash);
  return hash;
}

async function register(page: Page, name: string, pick?: string) {
  await page.getByRole('button', { name: '자재 등록', exact: true }).click();
  const form = page.getByRole('dialog', { name: '자재 등록', exact: true });
  await form.getByLabel('상품명').fill(name);
  await form.getByLabel('카테고리', { exact: true }).selectOption('basin');
  await form.getByLabel('가로 (mm)', { exact: true }).fill('520');
  await form.getByLabel('높이 (mm)', { exact: true }).fill('360');
  await form.getByLabel('깊이 (mm)', { exact: true }).fill('455');
  await form.getByLabel('설치 방식', { exact: true }).selectOption('wall');
  const buffer = await sharp({ create: { width: 64, height: 48, channels: 4, background: '#9aa4b0' } })
    .png()
    .toBuffer();
  await form
    .getByLabel('+ 제품 이미지 올리기', { exact: true })
    .setInputFiles({ name: 'basin.png', mimeType: 'image/png', buffer });
  const generator = form.getByTestId('ai-direction-photos');
  await generator.getByText('AI로 방향 사진 만들기', { exact: true }).click();
  const select = generator.getByLabel('가이드 모양', { exact: true });
  await expect(select).toHaveValue('wall-round');
  const standard = await settledFrontGuide(generator);
  let shaped: string | undefined;
  if (pick) {
    await select.selectOption(pick);
    shaped = await settledFrontGuide(generator, standard);
  }
  await form.getByRole('button', { name: '자재 등록', exact: true }).click();
  await expect(form).toHaveCount(0);
  return { standard, shaped };
}

async function reopen(page: Page, name: string) {
  // The nearest box around the card's title that holds a 정보 수정 button: that card.
  const card = page
    .getByRole('button', { name, exact: true })
    .locator('xpath=ancestor::*[.//button[normalize-space()="정보 수정"]][1]');
  await card.getByRole('button', { name: '정보 수정', exact: true }).click();
  const form = page.getByRole('dialog', { name: '자재 수정', exact: true });
  await expect(form).toBeVisible();
  const generator = form.getByTestId('ai-direction-photos');
  await generator.getByText('AI로 방향 사진 만들기', { exact: true }).click();
  return { form, generator };
}

test('세면대 가이드 모양을 고르면 저장되고, 다시 열면 그 모양과 가이드로 열리며, 예전 자재는 그대로다', async ({
  page,
}, info) => {
  app = await authenticatedApp(page);
  await installCutoutDouble(page);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  const sent: Sent[] = [];
  await mockModel(page, sent);
  await page.goto('/admin/materials');

  // The list offers the four standard forms and, apart, the 23 trial shapes; another kind its own list.
  const old = await register(page, OLD);
  const made = await register(page, NEW, 'semi-skirt-rect');
  expect(made.shaped).not.toBe(made.standard);
  // A pick is the material's: saved with it. Not picking saves nothing (as before 2026-12-04).
  const [saved] = await app.versions(NEW);
  expect(saved.basinShape).toBe('semi-skirt-rect');
  const [kept] = await app.versions(OLD);
  expect('basinShape' in kept).toBe(false);
  // What opening could change: the versions and which one is current (the card's list image is
  // written by itself after a save, so assets are not compared).
  const saves = async () => {
    const { materials, versions } = await app!.snapshot();
    return { current: materials.map((m) => m.current_version_id).sort(), versions };
  };
  const before = await saves();

  // Opened again: its shape is picked and its guide is the one drawn when it was picked.
  let { form, generator } = await reopen(page, NEW);
  const select = generator.getByLabel('가이드 모양', { exact: true });
  await expect(select).toHaveValue('semi-skirt-rect');
  await expect(select.locator('optgroup')).toHaveCount(2);
  await expect(select.locator('optgroup').nth(0).locator('option')).toHaveCount(4);
  await expect(select.locator('optgroup').nth(1).locator('option')).toHaveCount(23);
  expect(await settledFrontGuide(generator)).toBe(made.shaped);
  await generator.screenshot({ path: info.outputPath('reopened-shape.png') });

  // Its requests (item 11 N1, step 90): the front as before, with the photo and its angle; the side
  // with the guide alone, the shape and the photo's colour in words. Two candidates each: 4 calls.
  const photo = async (background: string) =>
    sharp({ create: { width: 64, height: 48, channels: 3, background } })
      .extend({ top: 8, bottom: 8, left: 8, right: 8, background: '#ffffff' })
      .png()
      .toBuffer();
  await generator
    .getByLabel('+ 참고 사진 올리기(1~3장)', { exact: true })
    .setInputFiles({ name: 'ref.png', mimeType: 'image/png', buffer: await photo('#2a2a2e') });
  await expect(generator.getByRole('img', { name: '참고 사진 1(배경 지움)', exact: true })).toBeVisible();
  await expect(generator.getByTestId('ai-basin-guide-note')).toContainText('읽은 색: 검정');
  await expect(generator.getByTestId('ai-estimate')).toContainText('AI 요청 4회');
  const leftGuide = await frontGuide(generator, '왼쪽');
  await generator.getByRole('button', { name: '방향 사진 만들기', exact: true }).click();
  for (const direction of ['정면', '왼쪽'])
    await expect(
      generator.getByRole('group', { name: `${direction} 후보` }).getByRole('button', { name: /후보 \d$/ }),
    ).toHaveCount(2, { timeout: 30000 });
  expect(sent).toHaveLength(4);
  const front = sent.filter((s) => s.spec.direction === 'front');
  const left = sent.filter((s) => s.spec.direction === 'left');
  expect(front).toHaveLength(2);
  expect(left).toHaveLength(2);
  for (const s of front) {
    expect(s.keys).toEqual(['guide', 'refs', 'seed', 'spec']);
    expect(s.refs).toBe(1);
    expect(s.spec).toEqual({
      category: 'basin',
      form: 'wall-rectangular',
      direction: 'front',
      installation: 'wall',
      sizeMm: [520, 360, 455],
      photoAngles: ['unknown'],
    });
    expect(s.guideHash).toBe(made.shaped);
  }
  for (const s of left) {
    expect(s.keys).toEqual(['guide', 'seed', 'spec']);
    expect(s.refs).toBe(0);
    expect(s.spec).toEqual({
      category: 'basin',
      form: 'wall-rectangular',
      direction: 'left',
      installation: 'wall',
      sizeMm: [520, 360, 455],
      shape: 'semi-skirt-rect',
      colour: 'black',
    });
    expect(s.guideHash).toBe(leftGuide);
  }
  // "고칠 점" of the side: the earlier candidate and the guide, still no photo (2 more calls).
  const leftGroup = generator.getByRole('group', { name: '왼쪽 후보' });
  await leftGroup.getByRole('button', { name: '왼쪽 후보 1', exact: true }).click();
  const fixGroup = generator.getByRole('group', { name: '왼쪽 고른 후보 고치기' });
  await fixGroup.getByText('고른 후보 고치기', { exact: true }).click();
  await fixGroup.getByRole('button', { name: '사진 색 그대로', exact: true }).click();
  await expect(fixGroup).toContainText('이 방향은 참고 사진 대신 색을 글로 보내요');
  await fixGroup.getByRole('button', { name: '왼쪽 고쳐서 다시 만들기', exact: true }).click();
  await expect.poll(() => sent.length, { timeout: 30000 }).toBe(6);
  for (const s of sent.slice(4)) {
    expect(s.keys).toEqual(['guide', 'seed', 'spec', 'previous', 'feedback']);
    expect(s.refs).toBe(0);
    expect(s.spec).toMatchObject({ direction: 'left', shape: 'semi-skirt-rect', colour: 'black' });
  }
  sent.length = 0;

  // Closed without saving: nothing written.
  await form.getByRole('button', { name: '취소', exact: true }).last().click();
  await expect(form).toHaveCount(0);
  expect(await saves()).toEqual(before);

  // The material saved before opens on its installation's default with the standard guide, and
  // saving it again (no pick) keeps it without a shape and with its photos.
  ({ form, generator } = await reopen(page, OLD));
  await expect(generator.getByLabel('가이드 모양', { exact: true })).toHaveValue('wall-round');
  expect(await settledFrontGuide(generator)).toBe(old.standard);
  // Its requests are as before: the photo with every direction, no shape, no colour (4 calls).
  await expect(generator.getByTestId('ai-basin-guide-note')).toHaveCount(0);
  await generator
    .getByLabel('+ 참고 사진 올리기(1~3장)', { exact: true })
    .setInputFiles({ name: 'ref.png', mimeType: 'image/png', buffer: await photo('#2a2a2e') });
  await expect(generator.getByRole('img', { name: '참고 사진 1(배경 지움)', exact: true })).toBeVisible();
  await generator.getByRole('button', { name: '방향 사진 만들기', exact: true }).click();
  await expect.poll(() => sent.length, { timeout: 30000 }).toBe(4);
  await expect(
    generator.getByRole('group', { name: '왼쪽 후보' }).getByRole('button', { name: /후보 \d$/ }),
  ).toHaveCount(2, { timeout: 30000 });
  for (const s of sent) {
    expect(s.refs).toBe(1);
    expect(s.spec).toEqual({
      category: 'basin',
      form: 'wall-round',
      direction: s.spec.direction,
      installation: 'wall',
      sizeMm: [520, 360, 455],
      photoAngles: ['unknown'],
    });
  }
  expect(sent.map((s) => s.spec.direction).sort()).toEqual(['front', 'front', 'left', 'left']);
  await form.getByRole('button', { name: '새 버전 저장', exact: true }).click();
  await expect(form).toHaveCount(0);
  const versions = (await app.versions(OLD)).sort((a, b) => a.version - b.version);
  expect(versions).toHaveLength(2);
  for (const v of versions) expect('basinShape' in v).toBe(false);
  expect(versions[1].views).toEqual(versions[0].views);

  // Another product keeps its own list (a toilet: three bodies, no basin shape).
  await page.getByRole('button', { name: '자재 등록', exact: true }).click();
  const other = page.getByRole('dialog', { name: '자재 등록', exact: true });
  await other.getByLabel('카테고리', { exact: true }).selectOption('toilet');
  const toilet = other.getByTestId('ai-direction-photos');
  await toilet.getByText('AI로 방향 사진 만들기', { exact: true }).click();
  const body = toilet.getByLabel('변기 몸통', { exact: true });
  await expect(body).toHaveValue('two-piece');
  await expect(body.locator('option')).toHaveCount(3);
  await expect(body.locator('optgroup')).toHaveCount(0);
  await expect(toilet.getByLabel('가이드 모양', { exact: true })).toHaveCount(0);
  expect(errors).toEqual([]);
});
