import { mkdirSync } from 'node:fs';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { authenticatedApp, type AuthenticatedApp } from './helpers/authenticated-app';
import { localProductPhoto } from './helpers/local-product-photo';

/**
 * Open issue 13-b (step 136, the user's decision 12-06: tell at registration): a 정면 photo whose
 * cut-out is far from left-right symmetric (mirror IoU < 0.8, src/lib/front-symmetry.ts) is told it
 * looks angled; registration still goes on. With the local catalogue's registered photos: 스마트 변기
 * 정면 (angled, 0.768) is told; 벽걸이 세면대 정면 (face-on with a side tap, 0.816, the closest to the
 * line) is not. PICTURES=<folder> also saves the two view cards there (13b-hint.png, 13b-no-hint.png).
 */
const shots = 'test-results/oblique-front-hint/e2e';
mkdirSync(shots, { recursive: true });
let app: AuthenticatedApp | undefined;
test.afterEach(async () => {
  await app?.dispose();
  app = undefined;
});
test.use({ channel: 'chrome', actionTimeout: 20000 });
test.setTimeout(240000);

async function openForm(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await page.getByRole('button', { name: '기본 공간으로 시작', exact: true }).click();
  await page.getByRole('button', { name: '공간 만들기', exact: true }).click();
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 45000 });
  await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 30000 });
  await page.getByRole('button', { name: '신규 자재 등록', exact: true }).click();
  return page.getByRole('dialog', { name: '신규 자재 등록', exact: true });
}
async function fill(form: Locator, input: { name: string; category: string; png: Buffer; sizes: number[] }) {
  await form.getByLabel('상품명').fill(input.name);
  await form.getByLabel('카테고리', { exact: true }).selectOption(input.category);
  const [w, h, d] = input.sizes;
  await form.getByLabel('가로 (mm)', { exact: true }).fill(String(w));
  await form.getByLabel('높이 (mm)', { exact: true }).fill(String(h));
  await form.getByLabel('깊이 (mm)', { exact: true }).fill(String(d));
  await form
    .getByLabel('+ 제품 이미지 올리기', { exact: true })
    .setInputFiles([{ name: 'front.png', mimeType: 'image/png', buffer: input.png }]);
  await form.getByLabel('촬영 방향 1', { exact: true }).selectOption('정면');
  // Measured once the photo is read (told or not, the value is on the card).
  await expect(form.getByTestId('front-symmetry')).toHaveAttribute('data-symmetry', /^\d\.\d{3}$/, {
    timeout: 20000,
  });
  return Number(await form.getByTestId('front-symmetry').getAttribute('data-symmetry'));
}
async function registered(name: string) {
  const row = await app!.env.DB.prepare(
    "SELECT v.id FROM d1_materials m JOIN d1_material_versions v ON v.id = m.current_version_id WHERE json_extract(v.payload_json, '$.name') = ?",
  )
    .bind(name)
    .first<{ id: string }>();
  return !!row;
}
async function picture(card: Locator, name: string) {
  await card.screenshot({ path: `${shots}/${name}.png` });
  const pictures = process.env.PICTURES;
  if (pictures) {
    mkdirSync(pictures, { recursive: true });
    await card.screenshot({ path: `${pictures}/${name}.png` });
  }
}

test('비스듬한 정면 사진(스마트 변기)은 안내가 뜨고 등록은 그대로 된다', async ({ page }) => {
  const photo = await localProductPhoto('스마트 변기', '정면');
  test.skip(!photo, '로컬 개발 카탈로그에 스마트 변기 정면 사진이 없어요.');
  app = await authenticatedApp(page);
  const form = await openForm(page);
  const name = '비스듬 시험 스마트 변기';
  const symmetry = await fill(form, {
    name,
    category: 'toilet',
    png: photo!.png,
    sizes: [photo!.widthMm, photo!.heightMm, photo!.depthMm || 600],
  });
  console.log(`스마트 변기 정면 대칭 ${symmetry}`);
  expect(symmetry).toBeLessThan(0.8);
  const hint = form.getByTestId('oblique-front-hint');
  await expect(hint).toHaveText(
    '사진이 비스듬히 찍힌 것 같아요. 정면에서 찍은 사진을 쓰면 3D에서 옆 제품과의 간격이 더 정확해요.',
  );
  await picture(form.locator('[class*="viewCard"]').first(), '13b-hint');
  await form.getByRole('button', { name: '자재 등록', exact: true }).click();
  await expect(form).toHaveCount(0);
  await expect.poll(() => registered(name), { timeout: 20000 }).toBe(true);
});

test('경계에 가까운 정면 사진(옆 수전 벽걸이 세면대, 0.816)은 안내가 없다', async ({ page }) => {
  const photo = await localProductPhoto('벽걸이 세면대', '정면');
  test.skip(!photo, '로컬 개발 카탈로그에 벽걸이 세면대 정면 사진이 없어요.');
  app = await authenticatedApp(page);
  const form = await openForm(page);
  const symmetry = await fill(form, {
    name: '경계 시험 벽걸이 세면대',
    category: 'basin',
    png: photo!.png,
    sizes: [photo!.widthMm, photo!.heightMm, photo!.depthMm || 400],
  });
  console.log(`벽걸이 세면대 정면 대칭 ${symmetry}`);
  expect(symmetry).toBeGreaterThanOrEqual(0.8);
  await expect(form.getByTestId('oblique-front-hint')).toHaveCount(0);
  await picture(form.locator('[class*="viewCard"]').first(), '13b-no-hint');
});
