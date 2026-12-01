import { mkdirSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import { authenticatedApp, type AuthenticatedApp } from './helpers/authenticated-app';
import { localProductPhoto } from './helpers/local-product-photo';
import { seedProduct } from './helpers/seed-product';
import { getActiveDesign } from '../src/lib/designs';
import { fitPhotoWidth } from '../src/lib/product-photo-size';
import type { FixtureInstance } from '../src/lib/types';

/**
 * Backlog item 18 (open issue 13): a photo shows a width other than its registered one. The user's
 * two pictures (docs/plans/pictures/keep-inside-rest/step-56/), placed from the panel with the local
 * catalog's registered photos (스마트 변기 정면 shows 489 mm for 400, 사각 욕조 정면 899 mm for 1700).
 * Until step 59 the free place was measured with the registered width (500 mm apart, 11 mm between;
 * 1100 mm apart, 406 mm between); since then with the width shown (user decision 12-01).
 * PICTURES=<folder> also saves the editor and the space viewer from the front there.
 */
const shots = 'test-results/front-photo-width/e2e';
mkdirSync(shots, { recursive: true });
let app: AuthenticatedApp | undefined;
test.afterEach(async () => {
  await app?.dispose();
  app = undefined;
});
test.use({ channel: 'chrome', actionTimeout: 20000 });
test.setTimeout(300000);

const TOILET = '폭 시험 스마트 변기',
  BATH = '폭 시험 사각 욕조';
/** The width the room shows (mm): the visible part of the photo at the registered height. */
function shown(fixture: FixtureInstance) {
  const p = fixture.roomPlacement!;
  const b = p.contentBounds;
  return fitPhotoWidth(p.heightMm, b, p.imageAspect) * (b.right - b.left) * p.scale;
}
/** Places the named products from the panel, one after the other, in a room `widthM` wide. */
async function place(page: Page, widthM: string, names: string[], picture: string) {
  const toilet = await localProductPhoto('스마트 변기', '정면');
  const bath = await localProductPhoto('사각 욕조', '정면');
  test.skip(!toilet || !bath, '로컬 개발 카탈로그에 스마트 변기·사각 욕조 정면 사진이 없어요.');
  app = await authenticatedApp(page);
  await seedProduct(app, { ...toilet!, name: TOILET, category: 'toilet', direction: '정면' });
  await seedProduct(app, { ...bath!, name: BATH, category: 'bath', direction: '정면' });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: '새 프로젝트', exact: true })).toBeEnabled({
    timeout: 30000,
  });
  await page.getByRole('button', { name: '기본 공간으로 시작', exact: true }).click();
  const size = page.getByRole('dialog', { name: '공간 크기 설정', exact: true });
  await size.getByLabel('가로 (m)', { exact: true }).fill(widthM);
  await size.getByRole('button', { name: '공간 만들기', exact: true }).click();
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 45000 });
  await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 30000 });
  const projectId = page.url().split('/').at(-1)!;
  const design = async () => getActiveDesign(await app!.project(projectId))!;
  const panel = page.locator('aside.catalog-panel');
  await panel.getByRole('button', { name: '위생도기', exact: true }).click();
  for (const [i, name] of names.entries()) {
    await panel.locator('button.material-tile').filter({ hasText: name }).click();
    await expect.poll(async () => (await design()).scene.fixtures.length, { timeout: 30000 }).toBe(i + 1);
    await expect(page.getByTestId('save-status')).toHaveText('클라우드에 저장됨', { timeout: 30000 });
    await page.keyboard.press('Escape');
  }
  await page.getByTestId('editor-canvas').screenshot({ path: `${shots}/${picture}.png` });
  const pictures = process.env.PICTURES;
  if (pictures) {
    mkdirSync(pictures, { recursive: true });
    await page.getByTestId('editor-canvas').screenshot({ path: `${pictures}/${picture}-editor.png` });
    await page.getByRole('button', { name: '공간 둘러보기', exact: true }).click();
    const viewer = page.getByRole('dialog', { name: '공간 둘러보기', exact: true });
    await viewer.getByRole('button', { name: 'After', exact: true }).click();
    await page.waitForTimeout(2000);
    await viewer.screenshot({ path: `${pictures}/${picture}-viewer.png` });
    await viewer.getByRole('button', { name: '공간 둘러보기 닫기', exact: true }).click();
  }
  const { scene } = await design();
  const [a, b] = scene.fixtures;
  const centre = Math.abs(a.roomPlacement!.u - b.roomPlacement!.u) * scene.room!.widthMm;
  return { a, b, centre, gap: centre - shown(a) / 2 - shown(b) / 2 };
}

test('그림 1: 스마트 변기 둘은 보이는 폭으로 50mm 넘게 떨어진다(가운데 550mm, 틈 61mm)', async ({ page }) => {
  const { a, b, centre, gap } = await place(page, '2.4', [TOILET, TOILET], 'picture-1');
  expect(shown(a)).toBeCloseTo(489, 0);
  expect(b.roomPlacement!.widthMm).toBe(400);
  expect(gap).toBeGreaterThanOrEqual(50 - 1e-6);
  expect(centre).toBeCloseTo(550, 0);
});

test('그림 2: 3.6m 방 사각 욕조 옆 변기는 가까운 빈자리(보이는 틈 50–100mm)', async ({ page }) => {
  const { a, gap } = await place(page, '3.6', [BATH, TOILET], 'picture-2');
  expect(shown(a)).toBeCloseTo(899, 0);
  expect(gap).toBeGreaterThanOrEqual(50 - 1e-6);
  expect(gap).toBeLessThan(100 + 1e-6);
});
