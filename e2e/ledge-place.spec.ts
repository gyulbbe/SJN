import { mkdirSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';
import sharp from 'sharp';
import { savedProject } from '../tests/helpers/editor-actions';
import { getActiveDesign } from '../src/lib/designs';
import { authenticatedApp, type AuthenticatedApp } from './helpers/authenticated-app';
import { seedProduct } from './helpers/seed-product';

/**
 * A floor product on a wall with a ledge (젠다이) goes in front of it (docs/ledge-place-20261226.md, the
 * user's choice of 2026-12-24): seen as soon as it is placed, dragged along it stays, pulled away it lets
 * go, it follows the ledge's depth and goes to the wall when the ledge is deleted. One save each.
 */
const shots = 'test-results/ledge-place/e2e';
mkdirSync(shots, { recursive: true });
let app: AuthenticatedApp | undefined;
test.afterEach(async () => {
  await app?.dispose();
  app = undefined;
});
test.use({ channel: 'chrome', actionTimeout: 20000 });
test.setTimeout(300000);

const NAME = '젠다이 앞 시험 변기';
const DEPTH = 640;
const ROOM = 2400;
/** A magenta toilet: found again on the canvas by its colour. */
const photo = () =>
  sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500">
        <rect x="160" y="60" width="180" height="200" rx="14" fill="#e010c0"/>
        <ellipse cx="250" cy="290" rx="100" ry="70" fill="#e010c0"/>
        <rect x="190" y="290" width="120" height="160" fill="#e010c0"/>
      </svg>`,
    ),
  )
    .png()
    .toBuffer();
const stage = (page: Page) => page.getByTestId('room-editor-canvas');
async function ready(page: Page) {
  await expect(stage(page)).toBeVisible({ timeout: 45000 });
  await expect(stage(page)).toHaveAttribute('data-render-state', 'ready', { timeout: 45000 });
  await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 45000 });
}
/** Where the magenta toilet shows on the page, and how many pixels of it. */
async function seen(page: Page, name: string) {
  const box = (await stage(page).boundingBox())!;
  const png = await page.screenshot({ path: `${shots}/${name}.png`, clip: box });
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  let n = 0,
    sx = 0,
    sy = 0;
  for (let i = 0; i < info.width * info.height; i++) {
    const [r, g, b] = [data[i * 3], data[i * 3 + 1], data[i * 3 + 2]];
    if (r - g < 60 || b - g < 50) continue;
    n++;
    sx += i % info.width;
    sy += Math.floor(i / info.width);
  }
  const scale = box.width / info.width;
  return { n, x: box.x + (sx / Math.max(1, n)) * scale, y: box.y + (sy / Math.max(1, n)) * scale };
}
async function ledgeForm(page: Page, fields: Record<string, number>) {
  const form = page.getByTestId('wall-feature-card');
  await expect(form).toBeVisible();
  for (const [label, value] of Object.entries(fields))
    await form.getByLabel(`${label} (mm)`, { exact: true }).fill(String(value));
  await form.getByRole('button', { name: '적용', exact: true }).click();
  await expect(form).toHaveCount(0);
}

test('젠다이 앞에 놓이고, 끌기·당기기·되돌리기·다시 열기·깊이 바꾸기·지우기를 따른다', async ({ page }) => {
  app = await authenticatedApp(page);
  await seedProduct(app, {
    name: NAME,
    category: 'toilet',
    direction: '정면',
    png: await photo(),
    widthMm: 370,
    heightMm: 660,
    depthMm: DEPTH,
    anchor: { x: 0.5, y: 0.9 },
  });
  await page.setViewportSize({ width: 1440, height: 1000 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: '새 프로젝트', exact: true })).toBeEnabled({
    timeout: 30000,
  });
  await page.getByRole('button', { name: '기본 공간으로 시작', exact: true }).click();
  await page.getByRole('button', { name: '공간 만들기', exact: true }).click();
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 45000 });
  let revision = (await savedProject(page)).editRevision;
  const saved = async () => {
    const project = await savedProject(page, revision);
    revision = project.editRevision;
    return getActiveDesign(project)!.scene;
  };
  /** The toilet's place: what it is against, and its back's distance from the back wall (mm). */
  const placed = async () => {
    const p = (await saved()).fixtures[0].roomPlacement!;
    expect(p.againstWall && p.againstLedge).toBeFalsy();
    return {
      against: p.againstLedge ? 'ledge' : p.againstWall ? 'wall' : 'free',
      back: Math.round(p.v * ROOM - DEPTH / 2),
      u: p.u,
    };
  };

  // A ledge 1 m high along the whole back wall.
  await page.getByTestId('wall-feature-tool').click();
  await page.getByTestId('wall-feature-shape-ledge').click();
  const canvas = (await page.getByTestId('editor-canvas').boundingBox())!;
  await page.mouse.click(canvas.x + canvas.width * 0.5, canvas.y + canvas.height * 0.42);
  await ledgeForm(page, { 폭: ROOM, 높이: 1000, 바닥에서: 0, '왼쪽 끝에서': 0, 깊이: 200 });
  await saved();
  await ready(page);
  await page.getByRole('button', { name: '선택 / 이동', exact: true }).click();

  // Placed: seen at once, its back on the ledge.
  const panel = page.locator('aside.catalog-panel');
  await panel.getByRole('button', { name: '위생도기', exact: true }).click();
  await panel.locator('button.material-tile').filter({ hasText: NAME }).click();
  expect(await placed()).toMatchObject({ against: 'ledge', back: 200, u: 0.5 });
  await ready(page);
  await page.waitForTimeout(800);
  const at = await seen(page, '1-placed');
  expect(at.n).toBeGreaterThan(2000);
  const toggle = page.getByRole('switch', { name: '벽에 붙이기', exact: true });
  await expect(toggle).toBeChecked();
  await expect(page.getByText('제품의 뒤가 젠다이 앞에 닿아 있어요.', { exact: false })).toBeVisible();

  const drag = async (dx: number, dy: number, from: { x: number; y: number }) => {
    await page.mouse.move(from.x, from.y);
    await page.mouse.down();
    await page.mouse.move(from.x + dx, from.y + dy, { steps: 12 });
    await page.mouse.up();
  };
  // Dragged along the ledge (and a little towards the wall) it stays in front of it.
  await drag(90, -6, at);
  const along = await placed();
  expect(along).toMatchObject({ against: 'ledge', back: 200 });
  expect(along.u).toBeGreaterThan(0.55);
  await ready(page);
  await page.waitForTimeout(800);
  const beside = await seen(page, '2-dragged-along');
  expect(beside.x - at.x).toBeGreaterThan(50);
  expect(beside.n).toBeGreaterThan(2000);
  // Pulled to the front it lets go; one undo puts it back.
  await drag(0, 110, beside);
  const pulled = await placed();
  expect(pulled.against).toBe('free');
  expect(pulled.back).toBeGreaterThan(300);
  await expect(toggle).not.toBeChecked();
  await expect(page.getByText('켜면 제품의 뒤를 젠다이 앞에 붙여요.', { exact: false })).toBeVisible();
  await seen(page, '3-pulled-away');
  await page.getByRole('button', { name: '실행 취소', exact: true }).click();
  expect(await placed()).toEqual(along);
  // The switch: off it only lets go, on it goes back.
  await toggle.click();
  expect(await placed()).toMatchObject({ against: 'free', back: 200 });
  await toggle.click();
  expect(await placed()).toEqual(along);

  // Reopened: the same, and nothing is saved by opening.
  let saves = 0;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/d1/projects' && request.postData()?.includes('"save"'))
      saves++;
  });
  await page.reload();
  await ready(page);
  await page.waitForTimeout(2500);
  expect(saves).toBe(0);
  const again = getActiveDesign(await savedProject(page))!.scene.fixtures[0].roomPlacement!;
  expect(again).toMatchObject({ againstLedge: true, u: along.u });
  expect((await seen(page, '4-reopened')).n).toBeGreaterThan(2000);

  // The ledge made deeper: the toilet follows. Deleted: it goes to the wall.
  const ledge = async () => {
    await page.getByTestId('wall-feature-tool').click();
    const box = (await stage(page).boundingBox())!;
    await page.mouse.click(box.x + box.width * 0.4, box.y + box.height * 0.6);
  };
  await ledge();
  await ledgeForm(page, { 깊이: 350 });
  expect(await placed()).toMatchObject({ against: 'ledge', back: 350 });
  await ready(page);
  await page.waitForTimeout(800);
  expect((await seen(page, '5-deeper')).n).toBeGreaterThan(2000);
  await page.getByRole('button', { name: '선택 / 이동', exact: true }).click();
  await ledge();
  await page.getByTestId('wall-feature-card').getByRole('button', { name: '삭제', exact: true }).click();
  expect(await placed()).toMatchObject({ against: 'wall', back: 0 });
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 45000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${shots}/6-ledge-deleted.png` });
});
