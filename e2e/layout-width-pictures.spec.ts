import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { authenticatedApp, type AuthenticatedApp } from './helpers/authenticated-app';
import { localProductPhoto } from './helpers/local-product-photo';
import { seedProduct } from './helpers/seed-product';
import { getActiveDesign } from '../src/lib/designs';
import { shownWidthMm } from '../src/lib/room-slot';
import type { LayoutItem } from '../src/lib/fixture-layout-contract';
import type { FixtureInstance } from '../src/lib/types';

/**
 * Open issue 13-a (docs/layout-width-20261205.md 5절): pictures to ask the user with, not a check of
 * the app. A layout is made as a person would (products placed from the panel in one room), then
 * pressed in a room of another size with the app's rule ("지금") and the trial candidate L1 (the
 * width the photo shows), set through the trial flag `sjn:trial-layout-measure`. Each press saves the
 * editor and the space viewer from the front. Runs only with PICTURES=<folder> and the local
 * catalog's photos (스마트 변기·사각 욕조 정면).
 */
const PICTURES = process.env.PICTURES;
let app: AuthenticatedApp | undefined;
test.afterEach(async () => {
  await app?.dispose();
  app = undefined;
});
test.use({ channel: 'chrome', actionTimeout: 20000 });
test.setTimeout(600000);

const TOILET = '폭 시험 스마트 변기',
  BATH = '폭 시험 사각 욕조';
const panel = (page: Page) => page.locator('aside.catalog-panel');

async function seed(page: Page) {
  const toilet = await localProductPhoto('스마트 변기', '정면');
  const bath = await localProductPhoto('사각 욕조', '정면');
  test.skip(!PICTURES || !toilet || !bath, 'PICTURES와 로컬 카탈로그 사진이 있을 때만 그림을 만들어요.');
  app = await authenticatedApp(page);
  await seedProduct(app, { ...toilet!, name: TOILET, category: 'toilet', direction: '정면' });
  await seedProduct(app, { ...bath!, name: BATH, category: 'bath', direction: '정면' });
  await page.setViewportSize({ width: 1440, height: 900 });
}
/** A new project with a basic room `widthM` wide; its id. */
async function newRoom(page: Page, widthM: string) {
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
  return page.url().split('/').at(-1)!;
}
const sceneOf = async (projectId: string) => getActiveDesign(await app!.project(projectId))!.scene;
/** The products placed from the panel one after another; the saved scene. */
async function fromPanel(page: Page, widthM: string, names: string[]) {
  const projectId = await newRoom(page, widthM);
  await panel(page).getByRole('button', { name: '위생도기', exact: true }).click();
  for (const [i, name] of names.entries()) {
    await panel(page).locator('button.material-tile').filter({ hasText: name }).click();
    await expect.poll(async () => (await sceneOf(projectId)).fixtures.length, { timeout: 30000 }).toBe(i + 1);
    await expect(page.getByTestId('save-status')).toHaveText('클라우드에 저장됨', { timeout: 30000 });
    await page.keyboard.press('Escape');
  }
  return sceneOf(projectId);
}
/** Registers the scene's products as a layout of a room `widthMm` wide. */
async function register(name: string, fixtures: FixtureInstance[], widthMm: number, depthMm: number) {
  const items: LayoutItem[] = [];
  for (const fixture of fixtures) {
    const row = await app!.env.DB.prepare('SELECT material_id FROM d1_material_versions WHERE id=?')
      .bind(fixture.materialVersionId)
      .first<{ material_id: string }>();
    const p = fixture.roomPlacement!;
    items.push({
      materialId: row!.material_id,
      face: p.face,
      u: p.u,
      v: p.v,
      scale: p.scale,
      ...(p.againstWall ? { againstWall: true as const } : {}),
      rotation: fixture.rotation,
      direction: '정면',
      color: { ...fixture.color },
      shadow: { ...fixture.shadow },
    });
  }
  await app!.env.DB.prepare(
    'INSERT INTO d1_fixture_layouts(id,name,display_order,items_json,room_json,created_by) VALUES(?,?,?,?,?,?)',
  )
    .bind(
      crypto.randomUUID(),
      name,
      0,
      JSON.stringify(items),
      JSON.stringify({ widthMm, depthMm, heightMm: 2400 }),
      app!.actor.id,
    )
    .run();
}
/** Presses the layout in a new room `widthM` wide, with or without the trial measure; saves pictures. */
async function press(
  page: Page,
  widthM: string,
  measure: 'shown' | undefined,
  picture: string,
  count: number,
) {
  const projectId = await newRoom(page, widthM);
  await page.evaluate((value) => {
    if (value) window.localStorage.setItem('sjn:trial-layout-measure', value);
    else window.localStorage.removeItem('sjn:trial-layout-measure');
  }, measure ?? '');
  await panel(page).getByRole('button', { name: '기본 배치', exact: true }).click();
  await page.getByTestId('fixture-layout-card').first().click();
  if (count)
    await expect.poll(async () => (await sceneOf(projectId)).fixtures.length, { timeout: 45000 }).toBe(count);
  else
    await expect(page.getByText('공간보다 커서 뺀 제품', { exact: false })).toBeVisible({ timeout: 45000 });
  await expect(page.getByTestId('save-status')).toHaveText('클라우드에 저장됨', { timeout: 30000 });
  await page.waitForTimeout(1500);
  mkdirSync(PICTURES!, { recursive: true });
  await page.getByTestId('editor-canvas').screenshot({ path: `${PICTURES}/${picture}-editor.png` });
  await page.getByRole('button', { name: '공간 둘러보기', exact: true }).click();
  const viewer = page.getByRole('dialog', { name: '공간 둘러보기', exact: true });
  await viewer.getByRole('button', { name: 'After', exact: true }).click();
  await page.waitForTimeout(2500);
  await viewer.screenshot({ path: `${PICTURES}/${picture}-viewer.png` });
  await viewer.getByRole('button', { name: '공간 둘러보기 닫기', exact: true }).click();
  const scene = await sceneOf(projectId);
  return scene.fixtures.map((f) => ({
    name: f.name,
    centre: Math.round(f.roomPlacement!.u * scene.room!.widthMm),
    shown: Math.round(shownWidthMm(f.roomPlacement!)!),
  }));
}
async function both(page: Page, widthM: string, place: string, count: number) {
  const now = await press(page, widthM, undefined, `${place}-now`, count);
  const l1 = await press(page, widthM, 'shown', `${place}-l1`, count);
  console.log(JSON.stringify({ place, now, l1 }));
}

test('그림 1: 스마트 변기 둘(2.4m에서 등록) → 1.8m 방', async ({ page }) => {
  await seed(page);
  const scene = await fromPanel(page, '2.4', [TOILET, TOILET]);
  await register('스마트 변기 둘', scene.fixtures, 2400, scene.room!.depthMm);
  await both(page, '1.8', 'place-1', 2);
});

test('그림 2: 사각 욕조 + 스마트 변기(3.6m에서 등록) → 2.4m 방', async ({ page }) => {
  await seed(page);
  const scene = await fromPanel(page, '3.6', [BATH, TOILET]);
  await register('욕조와 변기', scene.fixtures, 3600, scene.room!.depthMm);
  await both(page, '2.4', 'place-2', 2);
});

test('그림 3: 왼쪽 벽 가까이 등록한 스마트 변기(2.4m) → 1.8m 방', async ({ page }) => {
  await seed(page);
  const scene = await fromPanel(page, '2.4', [TOILET]);
  const toilet = scene.fixtures[0]!;
  const p = toilet.roomPlacement!;
  const share = (toilet.anchor.x - p.contentBounds!.left) / (p.contentBounds!.right - p.contentBounds!.left);
  // Its visible left edge 20 mm from the left wall, as if dragged there.
  p.u = (20 + share * shownWidthMm(p)!) / 2400;
  await register('벽 가까이 변기', [toilet], 2400, scene.room!.depthMm);
  await both(page, '1.8', 'place-3', 1);
});

test('그림 4: 사각 욕조(3.6m에서 등록) → 1.6m 방', async ({ page }) => {
  await seed(page);
  const scene = await fromPanel(page, '3.6', [BATH]);
  await register('욕조 하나', scene.fixtures, 3600, scene.room!.depthMm);
  // Today the bath is left out ("공간보다 커서 뺀 제품"); L1 places it.
  const now = await press(page, '1.6', undefined, 'place-4-now', 0);
  const l1 = await press(page, '1.6', 'shown', 'place-4-l1', 1);
  console.log(JSON.stringify({ place: 'place-4', now, l1 }));
});
