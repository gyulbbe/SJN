import { mkdirSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import sharp from 'sharp';
import { authenticatedApp, type AuthenticatedApp } from './helpers/authenticated-app';
import { getActiveDesign } from '../src/lib/designs';
import { handleD1Request } from '../src/lib/d1';
import { localProductPhoto } from './helpers/local-product-photo';

/**
 * A floor toilet stands on the floor and against the wall behind it (docs/size-order-and-contact-
 * results-20261023.md): placed new it goes against the back wall; the switch "벽에 붙이기" turns it
 * off and on (one undo step each); dragged away it lets go, dragged near the wall it goes back; the
 * place survives a reload; and dragging sends no save until the drop (d1-query-budget 3절).
 */
const shots = 'test-results/fixture-contact/e2e';
mkdirSync(shots, { recursive: true });
let app: AuthenticatedApp | undefined;
test.afterEach(async () => {
  await app?.dispose();
  app = undefined;
});
test.use({ channel: 'chrome', actionTimeout: 20000 });
test.setTimeout(300000);

const NAME = '벽 붙이기 시험 변기';
const DEPTH = 640;
/** Another product to register: its photo, size and the angle name of its one photo. */
type SeedProduct = {
  name: string;
  png: Buffer;
  widthMm: number;
  heightMm: number;
  depthMm: number;
  direction: string;
  anchor: { x: number; y: number };
};
/** A grey toilet photo with a transparent margin: what shows ends at 0.882, the anchor is the default 0.97. */
async function seedToilet(app: AuthenticatedApp, product?: SeedProduct) {
  const png =
    product?.png ??
    (await sharp(
      Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500">
        <rect x="160" y="88" width="180" height="120" rx="14" fill="#8d8f93"/>
        <ellipse cx="250" cy="280" rx="100" ry="70" fill="#8d8f93"/>
        <rect x="190" y="280" width="120" height="161" fill="#8d8f93"/>
      </svg>`,
      ),
    )
      .png()
      .toBuffer());
  const size = await sharp(png).metadata();
  const owner = app.actor.id;
  const assetId = crypto.randomUUID(),
    materialId = crypto.randomUUID(),
    versionId = crypto.randomUUID();
  const key = `assets/${owner}/${assetId}/1`;
  const created = '2026-10-23T00:00:00.000Z';
  await app.env.ASSET_BUCKET.put(key, png, { httpMetadata: { contentType: 'image/png' } });
  await app.env.DB.batch([
    app.env.DB.prepare(
      'INSERT INTO d1_assets(id,owner_id,object_key,metadata_json,content_hash,created_at) VALUES(?,?,?,?,?,?)',
    ).bind(
      assetId,
      owner,
      key,
      JSON.stringify({
        id: assetId,
        ownerId: owner,
        name: 'toilet.png',
        kind: 'product',
        mime: 'image/png',
        width: size.width,
        height: size.height,
        size: png.length,
        createdAt: created,
      }),
      'hash-' + assetId,
      created,
    ),
    app.env.DB.prepare(
      "INSERT INTO d1_materials(id,owner_id,scope,current_version_id,created_at,updated_at,purpose) VALUES(?,?,'shared',?,?,?,'catalog')",
    ).bind(materialId, owner, versionId, created, created),
    app.env.DB.prepare(
      'INSERT INTO d1_material_versions(id,material_id,version,payload_json,category,view_count,created_at) VALUES(?,?,1,?,?,?,?)',
    ).bind(
      versionId,
      materialId,
      JSON.stringify({
        id: versionId,
        materialId,
        version: 1,
        name: product?.name ?? NAME,
        brand: '',
        code: 'WALL-1',
        category: 'toilet',
        scope: 'shared',
        description: '',
        color: '',
        finish: '',
        widthMm: product?.widthMm ?? 370,
        heightMm: product?.heightMm ?? 660,
        depthMm: product?.depthMm ?? DEPTH,
        usage: 'both',
        installation: 'floor',
        textureAssetIds: [],
        views: [
          {
            assetId,
            direction: product?.direction ?? '정면',
            anchor: product?.anchor ?? { x: 0.5, y: 0.97 },
          },
        ],
        defaultGroutWidth: 2,
        defaultGroutColor: '#d5d1c9',
        defaultPattern: 'grid',
        createdAt: created,
      }),
      'toilet',
      1,
      created,
    ),
    app.env.DB.prepare('INSERT INTO d1_material_assets(version_id,asset_id) VALUES(?,?)').bind(
      versionId,
      assetId,
    ),
  ]);
}
const savedStatus = (page: Page) =>
  expect(page.getByTestId('save-status')).toHaveText('클라우드에 저장됨', { timeout: 30000 });

test('변기: 벽에 붙어 놓이고, 스위치·실행 취소·끌기·다시 열기, 끄는 동안 저장 없음', async ({ page }) => {
  app = await authenticatedApp(page);
  await seedToilet(app);
  await page.setViewportSize({ width: 1440, height: 900 });
  const saves: number[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/d1/projects' && request.postData()?.includes('"save"'))
      saves.push(Date.now());
  });
  await page.goto('/');
  await expect(page.getByRole('button', { name: '새 프로젝트', exact: true })).toBeEnabled({
    timeout: 30000,
  });
  await page.getByRole('button', { name: '기본 공간으로 시작', exact: true }).click();
  await page.getByRole('button', { name: '공간 만들기', exact: true }).click();
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 45000 });
  await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 30000 });
  const panel = page.locator('aside.catalog-panel');
  await panel.getByRole('button', { name: '위생도기', exact: true }).click();
  await panel.locator('button.material-tile').filter({ hasText: NAME }).click();
  await expect(page.getByLabel('제품 배율', { exact: true })).toBeVisible();
  await savedStatus(page);
  const projectId = page.url().split('/').at(-1)!;
  const fixture = async () => getActiveDesign(await app!.project(projectId))!.scene.fixtures.at(-1)!;
  // Placed new, it goes against the back wall (its 640 mm depth: 320 from the wall in a 2400 room).
  expect((await fixture()).roomPlacement).toMatchObject({
    face: 'floor',
    againstWall: true,
    v: expect.closeTo(320 / 2400, 6),
  });
  const toggle = page.getByRole('switch', { name: '벽에 붙이기', exact: true });
  await expect(toggle).toBeChecked();
  await expect(page.getByText('제품의 뒤가 정면 벽에 닿아 있어요.', { exact: false })).toBeVisible();
  await page.screenshot({ path: `${shots}/editor-placed.png` });
  // Off, then one undo puts it back.
  await toggle.click();
  await savedStatus(page);
  await expect.poll(async () => 'againstWall' in (await fixture()).roomPlacement!).toBe(false);
  await page.getByRole('button', { name: '실행 취소', exact: true }).click();
  await savedStatus(page);
  await expect.poll(async () => (await fixture()).roomPlacement!.againstWall).toBe(true);
  await expect(toggle).toBeChecked();
  // The keyboard: Space turns it off and on.
  await toggle.focus();
  await page.keyboard.press('Space');
  await expect(toggle).not.toBeChecked();
  await page.keyboard.press('Space');
  await expect(toggle).toBeChecked();
  await savedStatus(page);
  // Dragged well away from the wall it lets go; no save while the pointer moves.
  const placed = await fixture();
  const envelope = page.locator(`rect[data-entity="${placed.id}"]`);
  const canvas = (await page.getByTestId('editor-canvas').boundingBox())!;
  let box = (await envelope.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const before = saves.length;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + canvas.height * 0.18, { steps: 10 });
  await page.waitForTimeout(1500);
  expect(saves.length).toBe(before);
  await page.mouse.up();
  await savedStatus(page);
  const away = await fixture();
  expect('againstWall' in away.roomPlacement!).toBe(false);
  expect(away.roomPlacement!.v).toBeGreaterThan(0.3);
  await expect(toggle).not.toBeChecked();
  // Dragged up to the wall it goes against it again.
  box = (await envelope.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 - canvas.height * 0.4, { steps: 10 });
  await page.mouse.up();
  await savedStatus(page);
  await expect
    .poll(async () => (await fixture()).roomPlacement)
    .toMatchObject({ againstWall: true, v: expect.closeTo(320 / 2400, 6) });
  // Reopened: the same.
  await page.reload();
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 45000 });
  await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 30000 });
  await page.locator(`rect[data-entity="${placed.id}"]`).click();
  await expect(page.getByRole('switch', { name: '벽에 붙이기', exact: true })).toBeChecked();
  expect((await fixture()).roomPlacement).toMatchObject({
    againstWall: true,
    v: expect.closeTo(320 / 2400, 6),
  });
  await page.screenshot({ path: `${shots}/editor-reopened.png` });
  // The space viewer from the four sides.
  await page.getByRole('button', { name: '공간 둘러보기', exact: true }).click();
  const viewer = page.getByRole('dialog', { name: '공간 둘러보기', exact: true });
  await expect(viewer).toBeVisible();
  for (const side of ['front', 'right', 'back', 'left']) {
    if (side !== 'front') await viewer.getByRole('button', { name: '오른쪽 90°', exact: true }).click();
    await page.waitForTimeout(1500);
    await viewer.screenshot({ path: `${shots}/viewer-${side}.png` });
  }
  await viewer.getByRole('button', { name: '공간 둘러보기 닫기', exact: true }).click();
  // A phone: the switch is there and big enough to press.
  await page.setViewportSize({ width: 375, height: 812 });
  await page.waitForTimeout(500);
  const properties = page.getByRole('button', { name: /^(자재·공간 속성|.* 속성)$/ }).last();
  if (!(await page.getByRole('switch', { name: '벽에 붙이기', exact: true }).isVisible()))
    await properties.click();
  const phoneSwitch = page.getByRole('switch', { name: '벽에 붙이기', exact: true });
  await phoneSwitch.scrollIntoViewIfNeeded();
  await expect(phoneSwitch).toBeVisible();
  const label = (await page.getByTestId('wall-contact-block').locator('label').boundingBox())!;
  expect(label.height).toBeGreaterThanOrEqual(44);
  await page.screenshot({ path: `${shots}/phone-375.png` });
});

test('변기를 왼쪽 벽 너머로 끌어도 제품 전체가 방 안에서 멈춘다(사용자 11-16)', async ({ page }) => {
  app = await authenticatedApp(page);
  await seedToilet(app);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: '새 프로젝트', exact: true })).toBeEnabled({
    timeout: 30000,
  });
  await page.getByRole('button', { name: '기본 공간으로 시작', exact: true }).click();
  await page.getByRole('button', { name: '공간 만들기', exact: true }).click();
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 45000 });
  await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 30000 });
  const panel = page.locator('aside.catalog-panel');
  await panel.getByRole('button', { name: '위생도기', exact: true }).click();
  await panel.locator('button.material-tile').filter({ hasText: NAME }).click();
  await expect(page.getByLabel('제품 배율', { exact: true })).toBeVisible();
  await savedStatus(page);
  const projectId = page.url().split('/').at(-1)!;
  const fixture = async () => getActiveDesign(await app!.project(projectId))!.scene.fixtures.at(-1)!;
  await expect.poll(async () => !!(await fixture())).toBe(true);
  const placed = await fixture();
  const room = getActiveDesign(await app!.project(projectId))!.scene.room!;
  // Far to the left and to the front, well past the left wall.
  const envelope = page.locator(`rect[data-entity="${placed.id}"]`);
  const canvas = (await page.getByTestId('editor-canvas').boundingBox())!;
  const box = (await envelope.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(canvas.x + 2, box.y + box.height / 2 + canvas.height * 0.3, { steps: 20 });
  await page.mouse.up();
  await savedStatus(page);
  const moved = (await fixture()).roomPlacement!;
  // It stops with what its photo shows on the wall: the part of the shown width left of the anchor
  // (since 12-01, item 18: the width the photo shows, about 337 mm here, not the registered 370).
  const b = moved.contentBounds;
  const shownMm =
    ((moved.heightMm * moved.imageAspect) / (b.bottom - b.top)) * (b.right - b.left) * moved.scale;
  const leftOfAnchor = ((0.5 - b.left) / (b.right - b.left)) * shownMm;
  expect(moved.u * room.widthMm).toBeGreaterThanOrEqual(leftOfAnchor - 1);
  expect(moved.u * room.widthMm).toBeLessThan(leftOfAnchor + 1);
  expect(moved.u).toBeLessThan(0.2);
  // The space viewer from the front: no "outside the room" notice.
  await page.getByRole('button', { name: '공간 둘러보기', exact: true }).click();
  const viewer = page.getByRole('dialog', { name: '공간 둘러보기', exact: true });
  await expect(viewer).toBeVisible();
  await viewer.getByRole('button', { name: 'After', exact: true }).click();
  await page.waitForTimeout(1500);
  await expect(viewer.getByText('제품이 방 밖으로 나가요', { exact: false })).toHaveCount(0);
  await viewer.screenshot({ path: `${shots}/viewer-left-wall.png` });
});

test('벽에 걸쳐 저장된 변기는 설계를 열면 방 안에 보이고, 여는 동안 저장 없음, 다음 편집 때 저장(12번)', async ({
  page,
}) => {
  app = await authenticatedApp(page);
  await seedToilet(app);
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: '새 프로젝트', exact: true })).toBeEnabled({
    timeout: 30000,
  });
  await page.getByRole('button', { name: '기본 공간으로 시작', exact: true }).click();
  await page.getByRole('button', { name: '공간 만들기', exact: true }).click();
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 45000 });
  await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 30000 });
  const panel = page.locator('aside.catalog-panel');
  await panel.getByRole('button', { name: '위생도기', exact: true }).click();
  await panel.locator('button.material-tile').filter({ hasText: NAME }).click();
  await expect(page.getByLabel('제품 배율', { exact: true })).toBeVisible();
  await savedStatus(page);
  const projectId = page.url().split('/').at(-1)!;
  const fixture = async () => getActiveDesign(await app!.project(projectId))!.scene.fixtures.at(-1)!;
  await expect.poll(async () => !!(await fixture())).toBe(true);
  // Saved the way designs were before 11-16: the anchor on the left wall, half the toilet beyond it.
  const document = await app.project(projectId);
  const stored = getActiveDesign(document)!.scene.fixtures.at(-1)!;
  stored.roomPlacement!.u = 0;
  stored.roomPlacement!.v = 0.55;
  delete stored.roomPlacement!.againstWall;
  const written = await handleD1Request(
    'projects',
    new Request('http://127.0.0.1:3000/api/d1/projects', {
      method: 'POST',
      body: JSON.stringify({
        operation: 'save',
        document,
        expectedStorageRevision: document.storageRevision,
      }),
      headers: { 'Content-Type': 'application/json' },
    }),
    app.env,
    app.actor,
  );
  expect(written.ok).toBe(true);
  const old = await fixture();
  expect(old.roomPlacement!.u).toBe(0);
  const room = getActiveDesign(await app.project(projectId))!.scene.room!;
  // Opened: no save while it is open and looked at.
  const saves: number[] = [];
  page.on('request', (request) => {
    if (new URL(request.url()).pathname === '/api/d1/projects' && request.postData()?.includes('"save"'))
      saves.push(Date.now());
  });
  await page.reload();
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 45000 });
  await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 30000 });
  await expect(page.getByTestId('save-status')).toHaveText('클라우드에 저장됨', { timeout: 30000 });
  await page.waitForTimeout(3000);
  expect(saves).toHaveLength(0);
  expect((await fixture()).roomPlacement!.u).toBe(0);
  await page.screenshot({ path: `${shots}/opened-at-wall.png` });
  // The space viewer (the 3D room the AI input is drawn from): inside, no "outside the room" notice.
  await page.getByRole('button', { name: '공간 둘러보기', exact: true }).click();
  const viewer = page.getByRole('dialog', { name: '공간 둘러보기', exact: true });
  await expect(viewer).toBeVisible();
  await viewer.getByRole('button', { name: 'After', exact: true }).click();
  await page.waitForTimeout(1500);
  await expect(viewer.getByText('제품이 방 밖으로 나가요', { exact: false })).toHaveCount(0);
  await viewer.screenshot({ path: `${shots}/opened-at-wall-viewer.png` });
  await viewer.getByRole('button', { name: '공간 둘러보기 닫기', exact: true }).click();
  expect(saves).toHaveLength(0);
  // The next ordinary edit (the exposure) saves the place inside, and the 2D drawing that goes with it.
  const exposure = page.getByRole('slider', { name: '노출', exact: true });
  await exposure.focus();
  await exposure.press('ArrowRight');
  await exposure.blur();
  await savedStatus(page);
  expect(saves.length).toBeGreaterThan(0);
  const saved = await fixture();
  expect(saved.roomPlacement!.u * room.widthMm).toBeGreaterThanOrEqual(
    (370 * saved.roomPlacement!.scale) / 2 - 1,
  );
  expect(saved.roomPlacement!.u).toBeLessThan(0.2);
  expect(saved.roomPlacement!.v).toBe(0.55);
  // Its 2D drawing went with it: from the middle (where it was placed) to the left wall, not left there.
  expect(saved.position.x).toBeLessThan(old.position.x - 0.1);
  // Reopened: the same, and no save.
  const count = saves.length;
  await page.reload();
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 45000 });
  await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 30000 });
  await page.waitForTimeout(3000);
  expect(saves).toHaveLength(count);
  const reopened = await fixture();
  expect(reopened.roomPlacement).toEqual(saved.roomPlacement);
  expect(reopened.position).toEqual(saved.position);
  await page.screenshot({ path: `${shots}/opened-after-edit.png` });
});

test('옆을 보는 사진 변기 둘을 새로 놓으면 왼쪽 벽을 따라 앞뒤 폭(등록 가로)으로 떨어져 놓인다(12번)', async ({
  page,
}) => {
  // A real registered photo: the local catalog's 스마트 변기 (400 × 520 × 700), its 오른쪽 photo only, so
  // the panel places it facing the right wall with its back on the left wall (700 mm across the room).
  const photo = await localProductPhoto('스마트 변기', '오른쪽');
  test.skip(!photo, '로컬 개발 카탈로그에 스마트 변기 오른쪽 사진이 없어요(npm run dev로 등록된 제품).');
  app = await authenticatedApp(page);
  const SIDE = '옆 사진 스마트 변기';
  await seedToilet(app, {
    name: SIDE,
    png: await sharp(photo!.png).png().toBuffer(),
    widthMm: photo!.widthMm,
    heightMm: photo!.heightMm,
    depthMm: photo!.depthMm,
    direction: '오른쪽',
    anchor: photo!.anchor,
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  await expect(page.getByRole('button', { name: '새 프로젝트', exact: true })).toBeEnabled({
    timeout: 30000,
  });
  await page.getByRole('button', { name: '기본 공간으로 시작', exact: true }).click();
  await page.getByRole('button', { name: '공간 만들기', exact: true }).click();
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 45000 });
  await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 30000 });
  const projectId = page.url().split('/').at(-1)!;
  const fixtures = async () => getActiveDesign(await app!.project(projectId))!.scene.fixtures;
  const panel = page.locator('aside.catalog-panel');
  await panel.getByRole('button', { name: '위생도기', exact: true }).click();
  const tile = panel.locator('button.material-tile').filter({ hasText: SIDE });
  await tile.click();
  await expect(page.getByLabel('제품 배율', { exact: true })).toBeVisible();
  await savedStatus(page);
  await expect.poll(async () => (await fixtures()).length).toBe(1);
  // The canvas back in focus with nothing selected, then the same product again.
  await page.keyboard.press('Escape');
  await tile.click();
  await savedStatus(page);
  await expect.poll(async () => (await fixtures()).length).toBe(2);
  const [first, second] = (await fixtures()).map((f) => f.roomPlacement!);
  const room = getActiveDesign(await app.project(projectId))!.scene.room!;
  // Both against the left wall: their anchor half the 700 mm depth from it.
  for (const placement of [first, second]) {
    expect(placement).toMatchObject({ face: 'floor', againstWall: true });
    expect(placement.u * room.widthMm).toBeCloseTo(photo!.depthMm / 2, 3);
  }
  // Along the wall they are 400 mm front to back each: 200 + 200 + 50 apart at least (the search
  // walks 50 mm steps), less than the 700 + 50 a box measured with the registered width across would
  // need.
  const apart = Math.abs(second.v - first.v) * room.depthMm;
  expect(apart).toBeGreaterThanOrEqual(photo!.widthMm + 50 - 1);
  expect(apart).toBeLessThan(photo!.depthMm + 50);
  await page.screenshot({ path: `${shots}/side-pair-editor.png` });
  // The space viewer: both inside the room, no "outside the room" notice.
  await page.getByRole('button', { name: '공간 둘러보기', exact: true }).click();
  const viewer = page.getByRole('dialog', { name: '공간 둘러보기', exact: true });
  await expect(viewer).toBeVisible();
  await viewer.getByRole('button', { name: 'After', exact: true }).click();
  await page.waitForTimeout(1500);
  await expect(viewer.getByText('제품이 방 밖으로 나가요', { exact: false })).toHaveCount(0);
  await viewer.screenshot({ path: `${shots}/side-pair-viewer.png` });
});
