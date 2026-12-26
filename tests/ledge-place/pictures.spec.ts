import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import { authenticatedApp, type AuthenticatedApp } from '../../e2e/helpers/authenticated-app';
import { getActiveDesign } from '../../src/lib/designs';
import { savedProject } from '../helpers/editor-actions';
import { product, register, tile } from '../real-scenes/products';
import type { ProductKey } from '../real-scenes/scenes';

/**
 * Screens with registered products and tiles (docs/ledge-place-20261226.md), as pressed by a person:
 *   ledge-first     a 1 m ledge, then the toilet (the new rule)
 *   ledge-after     the toilet, then the ledge: inside it, which is also what the app before drew for
 *                   ledge-first (the same saved place, tests/ledge-place/check.mjs)
 *   wall-basin      a wall basin on a wall with a ledge
 *   basin-toilet    a wall basin put on the wall of a toilet, where the app puts it
 *   four-views      공간 둘러보기 of an HSC 606 on the right wall, its first picture from each side (step 191 A)
 */
const OUT = 'test-results/ledge-place/pictures';
mkdirSync(OUT, { recursive: true });
let app: AuthenticatedApp | undefined;
test.afterEach(async () => {
  await app?.dispose();
  app = undefined;
});
const WIDTH = 1.8;

async function start(page: Page, products: ProductKey[]) {
  app = await authenticatedApp(page);
  const names: Record<string, string> = {};
  for (const key of products) names[key] = await register(app, await product(key));
  const tiles = { wall: await register(app, tile('black')), floor: await register(app, tile('wood')) };
  await page.goto('/');
  await expect(page.getByRole('button', { name: '새 프로젝트', exact: true })).toBeEnabled({
    timeout: 45_000,
  });
  await page.getByRole('button', { name: '기본 공간으로 시작', exact: true }).click();
  const size = page.getByRole('dialog', { name: '공간 크기 설정', exact: true });
  await size.getByLabel('가로 (m)', { exact: true }).fill(String(WIDTH));
  await size.getByLabel('깊이 (m)', { exact: true }).fill('2.4');
  await size.getByRole('button', { name: '공간 만들기', exact: true }).click();
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 60_000 });
  let revision = (await savedProject(page)).editRevision;
  const saved = async () => {
    const project = await savedProject(page, revision);
    revision = project.editRevision;
    return getActiveDesign(project)!.scene;
  };
  const press = async (tab: string, name: string) => {
    const panel = page.locator('aside.catalog-panel');
    await panel.getByRole('button', { name: tab, exact: true }).click();
    await panel.locator('button.material-tile').filter({ hasText: name }).first().click();
    return saved();
  };
  await press('바닥 타일', tiles.floor);
  await press('벽 타일', tiles.wall);
  return {
    saved,
    place: (key: ProductKey) => press('위생도기', names[key]),
    ledge: async () => {
      await page.getByTestId('wall-feature-tool').click();
      await page.getByTestId('wall-feature-shape-ledge').click();
      const box = (await page.getByTestId('editor-canvas').boundingBox())!;
      await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.3);
      const form = page.getByTestId('wall-feature-card');
      for (const [label, value] of [
        ['폭', WIDTH * 1000],
        ['높이', 1000],
        ['바닥에서', 0],
        ['왼쪽 끝에서', 0],
        ['깊이', 150],
      ] as const)
        await form.getByLabel(`${label} (mm)`, { exact: true }).fill(String(value));
      await form.getByRole('button', { name: '적용', exact: true }).click();
      await expect(page.getByTestId('room-editor-canvas')).toBeVisible({ timeout: 45_000 });
      await page.getByRole('button', { name: '선택 / 이동', exact: true }).click();
      return saved();
    },
    toBackWall: async () => {
      await page.getByLabel('제품 설치 면', { exact: true }).selectOption('back');
      return saved();
    },
  };
}
async function shot(page: Page, name: string) {
  // Nothing picked, so no outline lies over the room.
  await page.keyboard.press('Escape');
  await page.waitForTimeout(2500);
  const stage = page.getByTestId('room-editor-canvas').or(page.getByTestId('editor-canvas')).first();
  await page.screenshot({ path: `${OUT}/${name}.png`, clip: (await stage.boundingBox())! });
}

test('ledge-first', async ({ page }) => {
  const room = await start(page, ['lc2100']);
  await room.ledge();
  const scene = await room.place('lc2100');
  expect(scene.fixtures[0].roomPlacement!.againstLedge).toBe(true);
  await shot(page, 'ledge-first');
});
test('ledge-after', async ({ page }) => {
  const room = await start(page, ['lc2100']);
  await room.place('lc2100');
  const scene = await room.ledge();
  expect(scene.fixtures[0].roomPlacement!.againstWall).toBe(true);
  await shot(page, 'ledge-after');
});
test('wall-basin', async ({ page }) => {
  const room = await start(page, ['wallBasin']);
  await room.ledge();
  await room.place('wallBasin');
  const scene = await room.toBackWall();
  console.log(JSON.stringify(scene.fixtures.map((f) => f.roomPlacement)));
  await shot(page, 'wall-basin');
});
test('basin-toilet', async ({ page }) => {
  const room = await start(page, ['lc2100', 'wallBasin']);
  await room.place('lc2100');
  await room.place('wallBasin');
  const scene = await room.toBackWall();
  console.log(JSON.stringify(scene.fixtures.map((f) => f.roomPlacement)));
  await shot(page, 'basin-toilet');
});
test('four-views', async ({ page }) => {
  const room = await start(page, ['hsc606']);
  const scene = await room.place('hsc606');
  console.log(JSON.stringify(scene.fixtures.map((f) => f.roomPlacement)));
  await page.getByRole('button', { name: '공간 둘러보기', exact: true }).click();
  const viewer = page.getByRole('dialog', { name: '공간 둘러보기', exact: true });
  await expect(viewer).toBeVisible();
  for (const side of ['front', 'right', 'back', 'left']) {
    if (side !== 'front') await viewer.getByRole('button', { name: '오른쪽 90°', exact: true }).click();
    await page.waitForTimeout(2500);
    await viewer.screenshot({ path: `${OUT}/viewer-${side}.png` });
  }
  // Opened again at the saved right view: the viewer's very first picture, and the picture it downloads.
  await viewer.getByRole('button', { name: '왼쪽 90°', exact: true }).click();
  await viewer.getByRole('button', { name: '왼쪽 90°', exact: true }).click();
  await expect(viewer.getByText('프로젝트에 시점 저장됨')).toBeVisible();
  await page.waitForTimeout(2500);
  await page.reload();
  await page.getByRole('button', { name: '공간 둘러보기', exact: true }).click({ timeout: 60_000 });
  await expect(viewer).toBeVisible();
  await page.waitForTimeout(4000);
  await viewer.screenshot({ path: `${OUT}/viewer-reopened.png` });
  const download = page.waitForEvent('download', { timeout: 90_000 });
  await viewer.getByRole('button', { name: '현재 시점 다운로드', exact: true }).click();
  await (await download).saveAs(`${OUT}/viewer-download.png`);
});
