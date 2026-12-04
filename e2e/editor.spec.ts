import { handleD1Request } from '../src/lib/d1';
import { authenticatedApp, type AuthenticatedApp } from './helpers/authenticated-app';
import { getActiveDesign } from '../src/lib/designs';
import { seedTestTiles } from '../tests/helpers/catalog-fixtures.mjs';
import { test, expect, type Page, type Locator } from '@playwright/test';
import sharp from 'sharp';
import {
  DEFAULT_TILE,
  DEFAULT_COLOR,
  type FixtureInstance,
  type ProjectDocument,
  type Quad,
} from '../src/lib/types';
import { fitPhotoWidth } from '../src/lib/product-photo-size';
import { fixtureSlotBox, keepBoxInside } from '../src/lib/room-slot';

let app: AuthenticatedApp;
test.beforeEach(async ({ page }) => {
  app = await authenticatedApp(page);
});
test.afterEach(async ({ page }) => {
  pausedMetadata.get(page)?.release();
  await app?.dispose();
});

test.use({ channel: 'chrome', actionTimeout: 15000 });

const grayPhoto = () =>
  sharp({ create: { width: 800, height: 600, channels: 3, background: '#808080' } })
    .png()
    .toBuffer();
const blueTile = () =>
  sharp({ create: { width: 200, height: 100, channels: 3, background: '#2277ee' } })
    .png()
    .toBuffer();
const redFixture = () =>
  sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200"><rect x="50" y="10" width="100" height="185" rx="20" fill="#ff2222"/></svg>',
    ),
  )
    .png()
    .toBuffer();
const wideRedFixture = () =>
  sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="400" height="200"><rect x="40" y="20" width="320" height="170" rx="20" fill="#ff2222"/></svg>',
    ),
  )
    .png()
    .toBuffer();

async function createProject(page: Page, name = '검증 공간') {
  await page.goto('/');
  await expect(page.getByRole('button', { name: '새 프로젝트', exact: true })).toBeEnabled({
    timeout: 30000,
  });
  await seedTestTiles(page);
  await page
    .getByTestId('project-upload')
    .setInputFiles({ name: `${name}.png`, mimeType: 'image/png', buffer: await grayPhoto() });
  await expect(page).toHaveURL(/\/projects\/[\w-]+/, { timeout: 30000 });
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 30000 });
  await expect(page.locator('.editor-error')).toHaveCount(0);
}
async function savedProject(page: Page): Promise<ProjectDocument> {
  await expect(page.getByTestId('save-status')).toHaveText('클라우드에 저장됨', { timeout: 30000 });
  return app.project(page.url().split('/').at(-1)!);
}
async function point(page: Page, x: number, y: number) {
  const box = (await page.getByTestId('editor-canvas').boundingBox())!;
  return { x: box.x + x * box.width, y: box.y + y * box.height };
}
/** A previously saved photo project; no removed region-creation UI is invoked. */
async function makeSurface(page: Page) {
  const p = await savedProject(page);
  const q: Quad = [
    { x: 0.1, y: 0.35 },
    { x: 0.9, y: 0.35 },
    { x: 0.9, y: 0.9 },
    { x: 0.1, y: 0.9 },
  ];
  getActiveDesign(p)!.scene.surfaces = [
    {
      id: crypto.randomUUID(),
      name: '저장된 바닥',
      kind: 'floor',
      mask: { polygon: q, strokes: [] },
      quad: q,
      widthMm: 2400,
      heightMm: 1800,
      calibrated: false,
      tile: { ...DEFAULT_TILE },
      color: { ...DEFAULT_COLOR },
    },
  ];
  const row = await app.env.DB.prepare('SELECT object_key FROM d1_projects WHERE id=? AND owner_id=?')
    .bind(p.id, app.actor.id)
    .first<{ object_key: string }>();
  if (!row) throw new Error('Missing isolated project fixture');
  const text = JSON.stringify(p);
  await app.env.ASSET_BUCKET.put(row.object_key, text, { httpMetadata: { contentType: 'application/json' } });
  await app.env.DB.prepare('UPDATE d1_projects SET byte_size=? WHERE id=?')
    .bind(new TextEncoder().encode(text).length, p.id)
    .run();
  await page.reload();
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 30000 });
  await page
    .getByLabel('타일 적용 위치', { exact: true })
    .selectOption(getActiveDesign(p)!.scene.surfaces[0].id);
}
async function setRange(locator: Locator, value: string) {
  await locator.evaluate((element, value) => {
    const input = element as HTMLInputElement;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, value);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, value);
  await locator.press('ArrowRight');
  await locator.press('ArrowLeft');
  await locator.blur();
}
async function pixels(page: Page, coordinates: { x: number; y: number }[]) {
  return page.locator('[data-testid="canvas-frame"] canvas').evaluate((canvas, coordinates) => {
    const source = canvas as HTMLCanvasElement,
      c = document.createElement('canvas');
    c.width = source.width;
    c.height = source.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(source, 0, 0);
    return coordinates.map((p) => [
      ...ctx.getImageData(Math.floor(p.x * c.width), Math.floor(p.y * c.height), 1, 1).data,
    ]);
  }, coordinates);
}
const pausedMetadata = new WeakMap<Page, { started: boolean; release: () => void; done: Promise<void> }>();
async function pauseViewMetadata(page: Page, assetId: string) {
  // Freeze a real disposable-D1 metadata response, then delay its delivery at one route layer.
  const response = await handleD1Request(
    'assets',
    new Request(new URL('/api/d1/assets?id=' + encodeURIComponent(assetId), page.url())),
    app.env,
    app.actor,
  );
  expect(response.status).toBe(200);
  const body = await response.text();
  let release!: () => void, complete!: () => void;
  const wait = new Promise<void>((resolve) => {
    release = resolve;
  });
  const done = new Promise<void>((resolve) => {
    complete = resolve;
  });
  const state = { started: false, release, done };
  pausedMetadata.set(page, state);
  await page.route(
    (url) =>
      url.pathname === '/api/d1/assets' &&
      url.searchParams.get('id') === assetId &&
      !url.searchParams.has('raw'),
    async (route) => {
      state.started = true;
      try {
        await wait;
        await route.fulfill({ status: response.status, headers: Object.fromEntries(response.headers), body });
      } finally {
        complete();
      }
    },
    { times: 1 },
  );
}
async function resumeViewMetadata(page: Page) {
  await expect.poll(() => pausedMetadata.get(page)?.started).toBe(true);
  const state = pausedMetadata.get(page)!;
  state.release();
  await state.done;
  pausedMetadata.delete(page);
  await page.evaluate(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
}
async function registerMaterial(
  page: Page,
  category: 'tile' | 'basin',
  secondDirection = '왼쪽',
  installation: 'floor' | 'wall' = 'floor',
) {
  const name = category === 'tile' ? '직접 등록한 블루 타일' : '직접 등록한 세면대';
  const buffer = category === 'tile' ? await blueTile() : await redFixture();
  await page.getByRole('button', { name: '신규 자재 등록', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: '신규 자재 등록', exact: true });
  await dialog.getByLabel('상품명').fill(name);
  await dialog.getByLabel('카테고리', { exact: true }).selectOption(category);
  await dialog.getByLabel('가로 (mm)', { exact: true }).fill('600');
  await dialog
    .getByLabel(category === 'tile' ? '세로 (mm)' : '높이 (mm)', { exact: true })
    .fill(category === 'tile' ? '300' : '600');
  if (category === 'tile') {
    await dialog.getByLabel('기본 줄눈 폭 (mm)', { exact: true }).fill('0');
    await dialog
      .getByLabel('+ 타일 텍스처 올리기', { exact: true })
      .setInputFiles({ name: 'texture.png', mimeType: 'image/png', buffer });
    await expect(dialog.getByRole('img', { name: '타일 텍스처 1', exact: true })).toBeVisible();
  } else {
    // The installation is set before the photos: it decides where their anchors start.
    await dialog.getByLabel('설치 방식', { exact: true }).selectOption(installation);
    await dialog.getByLabel('깊이 (mm)', { exact: true }).fill('400');
    await dialog.getByLabel('+ 제품 이미지 올리기', { exact: true }).setInputFiles([
      { name: 'fixture.png', mimeType: 'image/png', buffer },
      { name: 'wide-side.png', mimeType: 'image/png', buffer: await wideRedFixture() },
    ]);
    await expect(
      dialog.getByRole('img', { name: '배치 기준점을 지정할 제품 이미지', exact: true }),
    ).toHaveCount(2);
    await dialog.getByLabel('촬영 방향 2', { exact: true }).selectOption(secondDirection);
    await dialog.getByLabel('기준점 X').nth(1).fill('25');
    await dialog.getByRole('spinbutton', { name: /^Y/ }).nth(1).fill('80');
  }
  await dialog.getByRole('button', { name: '자재 등록', exact: true }).click();
  await expect(dialog).toHaveCount(0);
  if (category === 'basin') await page.getByRole('button', { name: '위생도기', exact: true }).click();
  await expect(page.getByRole('button', { name: new RegExp(`${name}.*600`) })).toBeVisible();
  return name;
}

test('기존 사진의 제품 방향·읽기 실패·지연 취소·배치·잠금·삭제·재진입', async ({ page }, testInfo) => {
  test.setTimeout(240000);
  await createProject(page, '제품 배치 검증');
  await makeSurface(page);
  await page.getByRole('button', { name: /라이트 스톤.*600/ }).click();
  const name = await registerMaterial(page, 'basin');
  await page.getByRole('button', { name: new RegExp(`${name}.*600`) }).click();
  await expect(page.getByRole('heading', { name: '제품 속성', exact: true })).toBeVisible();
  await page.getByLabel('기준점 가로 (%)', { exact: true }).fill('50');
  await page.getByLabel('기준점 세로 (%)', { exact: true }).fill('70');
  await setRange(page.getByLabel('그림자 진하기', { exact: true }), '0');
  const placed = await savedProject(page);
  expect(getActiveDesign(placed)!.scene.fixtures).toHaveLength(1);
  const fixture = getActiveDesign(placed)!.scene.fixtures[0];
  await page.getByTestId('fixture-view-1').click();
  await expect(page.getByRole('group', { name: '제품 촬영 방향', exact: true })).toHaveAttribute(
    'aria-busy',
    'false',
  );
  const side = await savedProject(page);
  expect(getActiveDesign(side)!.scene.fixtures[0].viewIndex).toBe(1);
  expect(getActiveDesign(side)!.scene.fixtures).toHaveLength(1);
  expect(getActiveDesign(side)!.scene.fixtures[0].id).toBe(fixture.id);
  expect(getActiveDesign(side)!.scene.fixtures[0].materialVersionId).toBe(fixture.materialVersionId);
  expect(getActiveDesign(side)!.materialUsage).toEqual(getActiveDesign(placed)!.materialUsage);
  await expect(page.getByTestId('fixture-view-1')).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByTestId('fixture-view-0')).toHaveAttribute('aria-pressed', 'false');
  await expect(
    page.getByTestId('fixture-view-1').getByRole('img', { name: '왼쪽 제품 사진', exact: true }),
  ).toBeVisible();
  expect(getActiveDesign(side)!.scene.fixtures[0].width).toBe(fixture.width);
  expect(getActiveDesign(side)!.scene.fixtures[0].height).toBeCloseTo(
    (((fixture.width * 800) / 600) * 200) / 400,
    8,
  );
  expect(getActiveDesign(side)!.scene.fixtures[0].position).toEqual(fixture.position);
  expect(getActiveDesign(side)!.scene.fixtures[0].anchor).toEqual({ x: 0.25, y: 0.8 });
  expect(getActiveDesign(side)!.history.past.length).toBe(getActiveDesign(placed)!.history.past.length + 1);
  await page.getByRole('button', { name: '실행 취소', exact: true }).click();
  expect(getActiveDesign(await savedProject(page))!.scene.fixtures[0]).toEqual(fixture);
  await page.getByRole('button', { name: '다시 실행', exact: true }).click();
  expect(getActiveDesign(await savedProject(page))!.scene.fixtures[0]).toEqual(
    getActiveDesign(side)!.scene.fixtures[0],
  );
  await page.getByRole('button', { name: '배치 잠금', exact: true }).click();
  await expect(page.getByTestId('fixture-view-0')).toBeDisabled();
  await expect(page.getByTestId('fixture-view-1')).toBeDisabled();
  await page.getByRole('button', { name: '잠금 해제', exact: true }).click();
  await page.getByTestId('fixture-view-0').click();
  await expect(page.getByRole('group', { name: '제품 촬영 방향', exact: true })).toHaveAttribute(
    'aria-busy',
    'false',
  );
  const beforeMove = await savedProject(page);
  expect(getActiveDesign(beforeMove)!.scene.fixtures[0]).toEqual(fixture);
  const sideAssetId = (await app.versions()).find((version) => version.id === fixture.materialVersionId)!
    .views[1].assetId;
  await page.route(
    (url) =>
      url.pathname === '/api/d1/assets' &&
      url.searchParams.get('id') === sideAssetId &&
      !url.searchParams.has('raw'),
    (route) => route.fulfill({ status: 404, json: { error: '제품 이미지 읽기 테스트 오류' } }),
    { times: 1 },
  );
  await page.getByTestId('fixture-view-1').click();
  await expect(page.getByRole('alert').filter({ hasText: '제품 이미지 읽기 테스트 오류' })).toBeVisible();
  expect(getActiveDesign(await savedProject(page))!.scene.fixtures[0]).toEqual(fixture);
  await pauseViewMetadata(page, sideAssetId);
  await page.getByTestId('fixture-view-1').click();
  await expect(page.getByRole('group', { name: '제품 촬영 방향', exact: true })).toHaveAttribute(
    'aria-busy',
    'true',
  );
  await page.keyboard.press('Escape');
  await resumeViewMetadata(page);
  expect(getActiveDesign(await savedProject(page))!.scene.fixtures[0]).toEqual(fixture);
  await pauseViewMetadata(page, sideAssetId);
  await page.getByTestId('fixture-view-1').click();
  await page.getByTestId('fixture-view-0').click();
  await resumeViewMetadata(page);
  expect(getActiveDesign(await savedProject(page))!.scene.fixtures[0]).toEqual(fixture);
  const testY = fixture.position.y - fixture.height * 0.5;
  await expect.poll(async () => (await pixels(page, [{ x: 0.5, y: testY }]))[0][0]).toBe(255);
  const start = await point(page, 0.5, testY),
    end = await point(page, 0.72, testY);
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  await page.mouse.move(end.x, end.y, { steps: 8 });
  await page.mouse.up();
  const moved = await savedProject(page);
  expect(getActiveDesign(moved)!.scene.fixtures[0].position.x).toBeCloseTo(0.72, 2);
  expect(getActiveDesign(moved)!.history.past.length).toBe(
    getActiveDesign(beforeMove)!.history.past.length + 1,
  );
  await expect.poll(async () => (await pixels(page, [{ x: 0.5, y: testY }]))[0][0]).toBeLessThan(240);
  await page.getByRole('button', { name: '실행 취소', exact: true }).click();
  const undone = await savedProject(page);
  expect(getActiveDesign(undone)!.scene.fixtures[0].position).toEqual(fixture.position);
  await page.getByRole('button', { name: '다시 실행', exact: true }).click();
  expect(getActiveDesign(await savedProject(page))!.scene.fixtures[0].position).toEqual(
    getActiveDesign(moved)!.scene.fixtures[0].position,
  );
  const restored = await savedProject(page);
  await page.screenshot({ path: testInfo.outputPath('product-after-move.png'), fullPage: true });
  const other = await page.context().newPage();
  await other.goto(page.url());
  await expect(other.getByTestId('editor-canvas')).toBeVisible({ timeout: 30000 });
  await other.locator('[data-entity="' + fixture.id + '"]').click();
  await expect(other.getByRole('button', { name: '제품 삭제', exact: true })).toBeEnabled();
  await expect(other.getByTestId('fixture-view-1')).toBeEnabled();
  // Same-account cloud tabs can edit; selecting a fixture alone must not write.
  expect(await savedProject(other)).toEqual(restored);
  await other.close();
  await page.reload();
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 30000 });
  expect(getActiveDesign(await savedProject(page))!.scene).toEqual(getActiveDesign(restored)!.scene);
  await page.locator('[data-entity="' + fixture.id + '"]').click();
  await pauseViewMetadata(page, sideAssetId);
  await page.getByTestId('fixture-view-1').click();
  await page.getByRole('button', { name: '제품 삭제', exact: true }).click();
  await resumeViewMetadata(page);
  expect(getActiveDesign(await savedProject(page))!.scene.fixtures).toHaveLength(0);
});

test('기본 공간 각도 썸네일 전환은 제품 개수·단가·설치 위치·배율을 유지한다', async ({ page }, testInfo) => {
  test.setTimeout(240000);
  await page.goto('/');
  await page.getByRole('button', { name: '기본 공간으로 시작', exact: true }).click();
  await page.getByRole('button', { name: '공간 만들기', exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/[\w-]+/, { timeout: 30000 });
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 30000 });
  const name = await registerMaterial(page, 'basin');
  await page.getByRole('button', { name: new RegExp(`${name}.*600`) }).click();
  await page.getByLabel('면 가로 위치 (%)', { exact: true }).fill('31');
  await page.getByLabel('면 깊이 위치 (%)', { exact: true }).fill('72');
  await setRange(page.getByLabel('제품 배율', { exact: true }), '143');
  const original = await savedProject(page);
  const before = getActiveDesign(original)!;
  const fixture = before.scene.fixtures[0];
  expect(fixture.roomPlacement?.scale).toBeCloseTo(1.43, 8);
  await expect(
    page.getByRole('group', { name: '제품 촬영 방향', exact: true }).getByRole('button'),
  ).toHaveCount(2);
  await page.getByTestId('fixture-view-1').click();
  await expect(page.getByTestId('fixture-view-1')).toHaveAttribute('aria-pressed', 'true');
  const changed = getActiveDesign(await savedProject(page))!;
  const next = changed.scene.fixtures[0];
  expect(changed.scene.fixtures).toHaveLength(1);
  expect(next.id).toBe(fixture.id);
  expect(next.materialVersionId).toBe(fixture.materialVersionId);
  expect(next.viewIndex).toBe(1);
  expect(changed.materialUsage).toEqual(before.materialUsage);
  for (const key of ['face', 'scale', 'widthMm', 'heightMm'] as const)
    expect(next.roomPlacement?.[key]).toEqual(fixture.roomPlacement?.[key]);
  // The place stays, moved only as far as keeping the whole product in the room needs: the 왼쪽
  // photo (wide) shows about 1.6 m across at 143%, so at 31% it would stand past the left wall
  // (since 23ef27d the room keeps the width a photo shows, item 18).
  const room = changed.scene.room!;
  const box = fixtureSlotBox(next, {
    [next.materialVersionId]: { depthMm: 400, views: [{ direction: '정면' }, { direction: '왼쪽' }] },
  })!;
  expect(box.widthMm).toBeCloseTo(shown(next), 6);
  const kept = keepBoxInside(room, next.roomPlacement!.face, box, {
    u: fixture.roomPlacement!.u,
    v: fixture.roomPlacement!.v,
  });
  expect(next.roomPlacement?.u).toBeCloseTo(kept.u, 9);
  expect(next.roomPlacement?.v).toBeCloseTo(kept.v, 9);
  expect(Math.abs(next.roomPlacement!.u - fixture.roomPlacement!.u) * room.widthMm).toBeLessThan(100);
  expect(next.roomPlacement?.imageAspect).toBe(2);
  expect(next.roomPlacement?.contentBounds).not.toEqual(fixture.roomPlacement?.contentBounds);
  const imagesFit = await page
    .getByRole('group', { name: '제품 촬영 방향', exact: true })
    .locator('img')
    .evaluateAll((images) =>
      images.every((image) => {
        const imageBox = image.getBoundingClientRect();
        const frame = image.parentElement!.getBoundingClientRect();
        return imageBox.width <= frame.width + 1 && imageBox.height <= frame.height + 1;
      }),
    );
  expect(imagesFit).toBe(true);
  await page.screenshot({ path: testInfo.outputPath('angle-thumbnails.png'), fullPage: true });
  await page.getByRole('button', { name: '실행 취소', exact: true }).click();
  expect(getActiveDesign(await savedProject(page))!.scene.fixtures[0]).toEqual(fixture);
  await page.getByRole('button', { name: '다시 실행', exact: true }).click();
  expect(getActiveDesign(await savedProject(page))!.scene.fixtures[0]).toEqual(next);
});

test('이미지 확장자를 가장한 잘못된 파일을 거절한다', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('button', { name: '새 프로젝트', exact: true })).toBeEnabled({
    timeout: 30000,
  });
  await page
    .getByTestId('project-upload')
    .setInputFiles({ name: '공간.jpg', mimeType: 'image/jpeg', buffer: Buffer.from('not an image') });
  await expect(page.getByRole('alert').filter({ hasText: '올바른 JPG, PNG, WebP 이미지' })).toBeVisible();
  expect(page.url()).not.toContain('/projects/');
});

test('자동 저장 확정 전 뒤로 이동해도 복귀하면 마지막 편집을 복원한다', async ({ page }) => {
  await createProject(page, '즉시 이동 검증');
  await makeSurface(page);
  await savedProject(page);
  const expectedName = '이동 직전 마지막 프로젝트 이름';
  await page.getByLabel('프로젝트명', { exact: true }).fill(expectedName);
  const pendingStatus = await page.getByTestId('save-status').textContent();
  expect(pendingStatus).toBe('변경사항 저장 대기');
  // No save-status wait here: navigate while the debounce is still pending.
  await page.goBack();
  await expect(page.getByRole('button', { name: '새 프로젝트', exact: true })).toBeVisible();
  await page.goForward();
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 30000 });
  const returned = await savedProject(page);
  expect(returned.name).toBe(expectedName);
});

test('각도 이름이 방향을 정한다: 직접 고른 안 맞는 각도는 알리고 맞는 각도로 바꿔 준다', async ({ page }) => {
  test.setTimeout(240000);
  await page.goto('/');
  await page.getByRole('button', { name: '기본 공간으로 시작', exact: true }).click();
  await page.getByRole('button', { name: '공간 만들기', exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/[\w-]+/, { timeout: 30000 });
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 30000 });
  // Photos: 정면 (first) and 오른쪽 (second).
  const name = await registerMaterial(page, 'basin', '오른쪽');
  await page.getByRole('button', { name: new RegExp(`${name}.*600`) }).click();
  const face = page.getByLabel('제품 설치 면', { exact: true });
  const info = page.getByTestId('facing-info');
  const warning = page.getByTestId('facing-warning');
  const fit = page.getByRole('button', { name: '맞는 각도로 바꾸기', exact: true });
  const fixture = async () => getActiveDesign(await savedProject(page))!.scene.fixtures[0];
  // The direction is no longer chosen by hand.
  await expect(page.getByLabel('제품 보는 방향', { exact: true })).toHaveCount(0);
  // The floor takes any name.
  await face.selectOption('floor');
  await expect(info).toContainText('각도 ‘정면’');
  await expect(warning).toHaveCount(0);
  // The left wall: the face change brings the 오른쪽 photo by itself, so there is nothing to warn about.
  await face.selectOption('left');
  await expect(page.getByTestId('fixture-view-1')).toHaveAttribute('aria-pressed', 'true');
  await expect(info).toContainText('각도 ‘오른쪽’ · 방 안쪽을 봐요');
  await expect(warning).toHaveCount(0);
  expect((await fixture()).viewIndex).toBe(1);
  // A photo picked by hand stays, even when it does not suit: warned, never blocked; the button
  // switches to the 오른쪽 photo.
  await page.getByTestId('fixture-view-0').click();
  await expect(page.getByTestId('fixture-view-0')).toHaveAttribute('aria-pressed', 'true');
  await expect(warning).toContainText('왼쪽 벽에는 ‘오른쪽’ 각도가 어울려요');
  await page.screenshot({ path: test.info().outputPath('left-wall-front-angle.png'), fullPage: true });
  expect((await fixture()).viewIndex).toBe(0);
  await fit.click();
  await expect(page.getByTestId('fixture-view-1')).toHaveAttribute('aria-pressed', 'true');
  await expect(info).toContainText('각도 ‘오른쪽’ · 방 안쪽을 봐요');
  await expect(warning).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('left-wall-right-angle.png'), fullPage: true });
  expect((await fixture()).viewIndex).toBe(1);
  // Right wall: 오른쪽 does not suit, and this product has no 왼쪽 photo to switch to.
  await face.selectOption('right');
  await expect(warning).toContainText('오른쪽 벽에는 ‘왼쪽’ 각도가 어울려요');
  await expect(warning).toContainText('이 제품에는 ‘왼쪽’ 각도 사진이 없어요');
  await expect(fit).toHaveCount(0);
  expect((await fixture()).viewIndex).toBe(1);
  // Back wall: 정면 suits it and there is such a photo, so the face change brings it.
  await face.selectOption('back');
  await expect(page.getByTestId('fixture-view-0')).toHaveAttribute('aria-pressed', 'true');
  await expect(warning).toHaveCount(0);
  await expect(info).toContainText('각도 ‘정면’ · 정면(방 안쪽)을 봐요');
  const placement = (await fixture()).roomPlacement!;
  expect(placement.face).toBe('back');
  expect((await fixture()).viewIndex).toBe(0);
  // The direction is the photo's name alone: nothing else is saved for it.
  expect('facing' in placement).toBe(false);
});

async function openRoomProject(page: Page) {
  await page.goto('/');
  await page.getByRole('button', { name: '기본 공간으로 시작', exact: true }).click();
  await page.getByRole('button', { name: '공간 만들기', exact: true }).click();
  await expect(page).toHaveURL(/\/projects\/[\w-]+/, { timeout: 30000 });
  await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 30000 });
  await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 30000 });
}
const fixtures = async (page: Page) => getActiveDesign(await savedProject(page))!.scene.fixtures;
/**
 * The width a photo product shows across its face (mm): the visible part of its photo drawn at the
 * registered height. Free places and keeping a product inside the room measure this width since
 * 23ef27d (item 18, user decision 12-01), not the registered one: the red front photo below (100 of
 * 200 px wide, 185 of 200 px high) shows about 324 mm for its registered 600.
 */
function shown(fixture: FixtureInstance) {
  const p = fixture.roomPlacement!;
  const b = p.contentBounds;
  return fitPhotoWidth(p.heightMm, b, p.imageAspect) * (b.right - b.left) * p.scale;
}

test('벽에 놓는 제품은 놓을 때 그 벽에 맞는 각도 사진으로 놓인다', async ({ page }) => {
  test.setTimeout(240000);
  await openRoomProject(page);
  // A wall basin with 정면 and 오른쪽 photos: with no wall picked it goes to the first wall (the left
  // one), where 오른쪽 is the photo that looks into the room.
  const name = await registerMaterial(page, 'basin', '오른쪽', 'wall');
  await page.getByRole('button', { name: new RegExp(`${name}.*600`) }).click();
  await expect(page.getByTestId('facing-info')).toContainText('각도 ‘오른쪽’ · 방 안쪽을 봐요');
  await expect(page.getByTestId('facing-warning')).toHaveCount(0);
  await expect(page.getByTestId('auto-detection-notice')).toHaveCount(0);
  await expect(page.getByTestId('fixture-view-1')).toHaveAttribute('aria-pressed', 'true');
  const [placed] = await fixtures(page);
  expect(placed.roomPlacement?.face).toBe('left');
  expect(placed.viewIndex).toBe(1);
  // The picture is the 오른쪽 photo's: its aspect and visible area, not the 정면 photo's.
  expect(placed.roomPlacement?.imageAspect).toBe(2);
  await page.screenshot({ path: test.info().outputPath('wall-product-suiting-angle.png'), fullPage: true });
});

test('맞는 각도 사진이 없으면 정면으로 놓고 알린다', async ({ page }) => {
  test.setTimeout(240000);
  await openRoomProject(page);
  // 정면 and 왼쪽 only: nothing looks into the room from the left wall.
  const name = await registerMaterial(page, 'basin', '왼쪽', 'wall');
  await page.getByRole('button', { name: new RegExp(`${name}.*600`) }).click();
  const notice = page.getByTestId('auto-detection-notice');
  await expect(notice).toContainText('‘오른쪽’ 각도 사진이 없어 ‘정면’ 사진으로 놓았어요.');
  // The inspector says what to do about it, once.
  await expect(page.getByTestId('facing-warning')).toContainText('이 제품에는 ‘오른쪽’ 각도 사진이 없어요');
  await expect(page.getByTestId('facing-warning')).toHaveCount(1);
  await expect(notice).not.toContainText('자재 편집');
  const [placed] = await fixtures(page);
  expect(placed.viewIndex).toBe(0);
  expect(placed.roomPlacement?.face).toBe('left');
  await page.screenshot({ path: test.info().outputPath('wall-product-missing-angle.png'), fullPage: true });
});

test('바닥 제품을 연달아 놓아도 같은 자리에 겹치지 않는다', async ({ page }) => {
  test.setTimeout(240000);
  await openRoomProject(page);
  const name = await registerMaterial(page, 'basin');
  const tile = page.getByRole('button', { name: new RegExp(`${name}.*600`) });
  await tile.click();
  await expect.poll(async () => (await fixtures(page)).length).toBe(1);
  await tile.click();
  await expect.poll(async () => (await fixtures(page)).length).toBe(2);
  await tile.click();
  await expect.poll(async () => (await fixtures(page)).length).toBe(3);
  const all = await fixtures(page);
  // The floor is 2400 × 2400 mm; each product is as wide as its photo shows (about 324 mm, not the
  // registered 600) and 400 deep, with 50 mm between.
  const rects = all.map((item) => {
    const p = item.roomPlacement!;
    expect(p.face).toBe('floor');
    const half = shown(item) / 2;
    expect(half * 2).toBeGreaterThan(300);
    expect(half * 2).toBeLessThan(350);
    const x = (p.u - 0.5) * 2400,
      z = p.v * 2400;
    return { x0: x - half, x1: x + half, z0: z - 200 * p.scale, z1: z + 200 * p.scale };
  });
  for (const r of rects) {
    expect(r.x0).toBeGreaterThanOrEqual(-1200 - 0.5);
    expect(r.x1).toBeLessThanOrEqual(1200 + 0.5);
    expect(r.z0).toBeGreaterThanOrEqual(-0.5);
    expect(r.z1).toBeLessThanOrEqual(2400.5);
  }
  for (let i = 0; i < rects.length; i++)
    for (let j = i + 1; j < rects.length; j++) {
      const a = rects[i],
        b = rects[j];
      const apart =
        a.x1 + 50 <= b.x0 + 1e-6 ||
        b.x1 + 50 <= a.x0 + 1e-6 ||
        a.z1 + 50 <= b.z0 + 1e-6 ||
        b.z1 + 50 <= a.z0 + 1e-6;
      expect(apart, `product ${i} and ${j} overlap`).toBe(true);
    }
  await expect(page.getByTestId('auto-detection-notice')).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('floor-products-apart.png'), fullPage: true });
});

test('설치 면을 바꾸면 각도도 함께 바뀌고 실행 취소 한 번으로 둘 다 돌아온다', async ({ page }) => {
  test.setTimeout(240000);
  await openRoomProject(page);
  const name = await registerMaterial(page, 'basin', '오른쪽');
  await page.getByRole('button', { name: new RegExp(`${name}.*600`) }).click();
  const face = page.getByLabel('제품 설치 면', { exact: true });
  await expect.poll(async () => (await fixtures(page)).length).toBe(1);
  const [before] = await fixtures(page);
  expect(before.roomPlacement?.face).toBe('floor');
  expect(before.viewIndex).toBe(0);
  await face.selectOption('left');
  await expect(page.getByTestId('facing-notice')).toHaveText('각도를 ‘오른쪽’으로 바꿨어요.');
  await expect(page.getByTestId('fixture-view-1')).toHaveAttribute('aria-pressed', 'true');
  const [after] = await fixtures(page);
  expect(after.roomPlacement?.face).toBe('left');
  expect(after.viewIndex).toBe(1);
  // Everything the photo decides follows: anchor, visible area, aspect.
  expect(after.roomPlacement?.imageAspect).toBe(2);
  expect(after.anchor).not.toEqual(before.anchor);
  await page.screenshot({ path: test.info().outputPath('face-change-angle.png'), fullPage: true });
  // One undo puts the face and the photo back together; one redo brings both again.
  await page.getByRole('button', { name: '실행 취소', exact: true }).click();
  const [undone] = await fixtures(page);
  expect(undone).toEqual(before);
  await page.getByRole('button', { name: '다시 실행', exact: true }).click();
  const [redone] = await fixtures(page);
  expect(redone).toEqual(after);
  // To the floor the photo stays: it takes any name.
  await face.selectOption('floor');
  await expect(page.getByTestId('fixture-view-1')).toHaveAttribute('aria-pressed', 'true');
  expect((await fixtures(page))[0].viewIndex).toBe(1);
});

test('제품을 복제하면 원본 위가 아니라 가까운 빈 자리에 놓인다', async ({ page }) => {
  test.setTimeout(240000);
  await openRoomProject(page);
  const name = await registerMaterial(page, 'basin');
  await page.getByRole('button', { name: new RegExp(`${name}.*600`) }).click();
  await expect.poll(async () => (await fixtures(page)).length).toBe(1);
  await page.getByRole('button', { name: '복제', exact: true }).click();
  await expect.poll(async () => (await fixtures(page)).length).toBe(2);
  const [original, copy] = await fixtures(page);
  expect(copy.id).not.toBe(original.id);
  expect(copy.roomPlacement?.face).toBe('floor');
  const gapX = Math.abs(copy.roomPlacement!.u - original.roomPlacement!.u) * 2400;
  const gapZ = Math.abs(copy.roomPlacement!.v - original.roomPlacement!.v) * 2400;
  // As wide as the photos show (about 324 mm), 400 deep, 50 mm apart: clear along one of the axes.
  const across = shown(original) / 2 + shown(copy) / 2 + 50;
  expect(across).toBeLessThan(650);
  expect(gapX >= across - 1e-6 || gapZ >= 450 - 1e-6).toBe(true);
  await expect(page.getByTestId('facing-notice')).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath('copy-apart.png'), fullPage: true });
});
