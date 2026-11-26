import { mkdirSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import sharp from 'sharp';
import { authenticatedApp, type AuthenticatedApp } from './helpers/authenticated-app';
import { getActiveDesign } from '../src/lib/designs';
import { handleD1Request } from '../src/lib/d1';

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
/** A grey toilet photo with a transparent margin: what shows ends at 0.882, the anchor is the default 0.97. */
async function seedToilet(app: AuthenticatedApp) {
  const png = await sharp(
    Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="500" height="500">
        <rect x="160" y="88" width="180" height="120" rx="14" fill="#8d8f93"/>
        <ellipse cx="250" cy="280" rx="100" ry="70" fill="#8d8f93"/>
        <rect x="190" y="280" width="120" height="161" fill="#8d8f93"/>
      </svg>`,
    ),
  )
    .png()
    .toBuffer();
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
        width: 500,
        height: 500,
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
        name: NAME,
        brand: '',
        code: 'WALL-1',
        category: 'toilet',
        scope: 'shared',
        description: '',
        color: '',
        finish: '',
        widthMm: 370,
        heightMm: 660,
        depthMm: DEPTH,
        usage: 'both',
        installation: 'floor',
        textureAssetIds: [],
        views: [{ assetId, direction: '정면', anchor: { x: 0.5, y: 0.97 } }],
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
  // The anchor is the photo's middle across: half of the 370 mm width is left of it.
  expect(moved.u * room.widthMm).toBeGreaterThanOrEqual((370 * moved.scale) / 2 - 1);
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
