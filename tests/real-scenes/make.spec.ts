/**
 * Step 187 (docs/real-scenes-20261223.md 2절): the 32 scenes, made by pressing the editor's own screen and
 * exported by the app's own dialog. Only POST /api/export/photoreal is answered here, with a saved answer:
 * without one the request (input, facts, the server's prompt) is written to requests/<answers>/<id> and the
 * run of that scene ends; answer.ts asks the model, and the next run finishes the picture in the app.
 * A saved answer is used only for the very same input and prompt (sha256).
 *
 * Env: REAL_SCENES_ANSWERS=local (default) | cf. Output: test-results/real-scenes/<answers>/<id>/.
 */
import { createHash } from 'node:crypto';
import { createReadStream, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer, type Server } from 'node:http';
import path, { join } from 'node:path';
import { expect, test, type Locator, type Page } from '@playwright/test';
import sharp from 'sharp';
import { authenticatedApp, type AuthenticatedApp } from '../../e2e/helpers/authenticated-app';
import { buildFluxPrompt } from '../../src/lib/ai-export/prompt';
import { fluxSceneSchema } from '../../src/lib/ai-export/scene-contract';
import { getActiveDesign } from '../../src/lib/designs';
import { editorAction, savedProject } from '../helpers/editor-actions';
import { assertMakeable, designProblems } from './makeable';
import { product, register, tile } from './products';
import { BAND_SCENES } from '../band-wall/scenes';
import { SCENES as REAL_SCENES, type Placed, type RealScene } from './scenes';

const ANSWERS = process.env.REAL_SCENES_ANSWERS ?? 'local';
// REAL_SCENES_SET=band-wall (step 188): the rooms of tests/band-wall/scenes.ts, in their own folder.
const bandWall = process.env.REAL_SCENES_SET === 'band-wall';
const SCENES = bandWall ? BAND_SCENES : REAL_SCENES;
const ROOT = bandWall ? 'test-results/band-wall/made' : 'test-results/real-scenes';
const only = process.env.REAL_SCENES_ONLY?.split(',');
const FACE = { back: '정면 벽', left: '왼쪽 벽', right: '오른쪽 벽' } as const;
const AZIMUTH = { front: 0, right: 90, back: 180, left: -90 } as const;
const sha = (b: Buffer | string) => createHash('sha256').update(b).digest('hex');

// The cut-out model and its runtime from disk, as tests/side-tile-ai/refine.ts serves them.
let server: Server, origin: string;
test.beforeAll(async () => {
  server = createServer((req, res) => {
    const name = path.basename(new URL(req.url ?? '/', 'http://localhost').pathname);
    const file = name.endsWith('.onnx')
      ? join('tmp/background-model', name)
      : join('node_modules/onnxruntime-web/dist', name);
    if (!existsSync(file) || !statSync(file).isFile()) return void res.writeHead(404).end();
    res.writeHead(200, {
      'Content-Type': file.endsWith('.wasm')
        ? 'application/wasm'
        : /\.m?js$/.test(file)
          ? 'text/javascript'
          : 'application/octet-stream',
      'Content-Length': statSync(file).size,
      'Access-Control-Allow-Origin': '*',
    });
    createReadStream(file).pipe(res);
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
test.afterAll(() => void server?.close());

let app: AuthenticatedApp | undefined;
test.afterEach(async () => {
  await app?.dispose();
  app = undefined;
});

const panel = (page: Page) => page.locator('aside.catalog-panel');
const card = (page: Page, name: string) =>
  panel(page).locator('button.material-tile').filter({ hasText: name });
const tab = (page: Page, name: string) => panel(page).getByRole('button', { name, exact: true }).click();
async function ready(page: Page) {
  await expect(
    page.getByTestId('editor-canvas').or(page.getByTestId('room-editor-canvas')).first(),
  ).toBeVisible({
    timeout: 60_000,
  });
  await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 45_000 });
}
async function newRoom(page: Page, room: { w: number; d: number }) {
  const size = page.getByRole('dialog', { name: '공간 크기 설정', exact: true });
  await size.getByLabel('가로 (m)', { exact: true }).fill(String(room.w));
  await size.getByLabel('깊이 (m)', { exact: true }).fill(String(room.d));
  await size.getByRole('button', { name: '공간 만들기', exact: true }).click();
  await ready(page);
}
/** Presses a product card, then what the inspector changes about it. `count` products stand after it. */
async function place(page: Page, p: Placed, names: Record<string, string>, stands: () => Promise<unknown>) {
  await tab(page, '위생도기').catch(() => {}); // The studio has the products alone.
  await card(page, names[p.product]).first().click();
  await stands();
  if (p.face) {
    const face = page.getByLabel('제품 설치 면', { exact: true });
    await face.selectOption(p.face);
    await expect(face).toHaveValue(p.face);
    await stands();
  }
  for (const [label, value] of [
    ['면 가로 위치 (%)', p.u],
    ['면 깊이 위치 (%)', p.v],
  ] as const) {
    if (value === undefined) continue;
    const field = page.getByLabel(label, { exact: true });
    await field.fill(String(value));
    await expect(field).toHaveValue(String(value));
    await page.waitForTimeout(700);
    await stands();
  }
  if (p.model) {
    await page.getByRole('switch', { name: '표준 모형으로 보기' }).click();
    await expect(page.getByTestId('standard-model-notice')).toContainText('표준 모형은 일반 모양');
    await stands();
  }
}
const bytesOf = (image: Locator) =>
  image
    .evaluate(async (node) => {
      const bytes = new Uint8Array(await (await fetch((node as HTMLImageElement).src)).arrayBuffer());
      let text = '';
      for (let i = 0; i < bytes.length; i += 0x8000)
        text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(text);
    })
    .then((s) => Buffer.from(s, 'base64'));

/** 벽 구조: drawn on the back wall, then its numbers typed on the card. */
async function wallFeature(page: Page, kind: NonNullable<RealScene['feature']>, widthMm: number) {
  await page.getByTestId('wall-feature-tool').click();
  await page.getByTestId(`wall-feature-shape-${kind === 'niche' ? 'niche' : 'ledge'}`).click();
  const box = (await page.getByTestId('editor-canvas').boundingBox())!;
  await page.mouse.click(box.x + box.width * 0.5, box.y + box.height * 0.42);
  const form = page.getByTestId('wall-feature-card');
  await expect(form).toBeVisible();
  const fill = async (label: string, value: number) =>
    form.getByLabel(`${label} (mm)`, { exact: true }).fill(String(value));
  if (kind === 'niche') {
    await fill('폭', 600);
    await fill('높이', 300);
    await fill('바닥에서', 1200);
    await fill('왼쪽 끝에서', widthMm - 900);
    await fill('깊이', 120);
  } else {
    // A shelf is a ledge off the floor; the other stands on it, the wall's whole width.
    await fill('폭', kind === 'shelf' ? 900 : widthMm);
    await fill('높이', kind === 'shelf' ? 60 : 1000);
    await fill('바닥에서', kind === 'shelf' ? 1300 : 0);
    await fill('왼쪽 끝에서', kind === 'shelf' ? 150 : 0);
    await fill('깊이', 150);
  }
  await form.getByRole('button', { name: '적용', exact: true }).click();
  await expect(page.getByTestId('room-editor-canvas')).toBeVisible({ timeout: 45_000 });
  await page.getByRole('button', { name: '선택 / 이동', exact: true }).click();
}

for (const scene of SCENES.filter((s) => !only || only.some((o) => s.id.startsWith(o))))
  test(scene.id, async ({ page }) => {
    const out = join(ROOT, ANSWERS, scene.id);
    mkdirSync(out, { recursive: true });
    app = await authenticatedApp(page, { allowModelDownloads: true });
    for (const pattern of [
      'https://huggingface.co/**',
      'https://cdn.jsdelivr.net/npm/onnxruntime-web@1.29.0/dist/**',
    ])
      await page.context().route(pattern, (route) =>
        route.fulfill({
          status: 307,
          headers: {
            location: `${origin}/${path.basename(new URL(route.request().url()).pathname)}`,
            'access-control-allow-origin': '*',
          },
        }),
      );
    let asked: { answered: boolean } | undefined;
    await page.context().route('**/api/export/photoreal', async (route) => {
      const form = await new Response(new Uint8Array(route.request().postDataBuffer()!), {
        headers: { 'content-type': route.request().headers()['content-type'] },
      }).formData();
      const input = Buffer.from(await (form.get('image') as Blob).arrayBuffer());
      const facts = fluxSceneSchema.parse(JSON.parse(String(form.get('scene'))));
      const prompt = buildFluxPrompt(facts);
      writeFileSync(join(out, 'input.png'), input);
      writeFileSync(join(out, 'facts.json'), JSON.stringify(facts, null, 1));
      writeFileSync(join(out, 'prompt.txt'), prompt);
      const { data } = await sharp(input).raw().toBuffer({ resolveWithObject: true });
      const key = { input: sha(data), prompt: sha(prompt) };
      writeFileSync(join(out, 'request.json'), JSON.stringify(key));
      const answer = join(out, 'raw.png');
      const same = existsSync(answer) && readFileSync(join(out, 'answer.json'), 'utf8');
      const answered =
        !!same && JSON.parse(same).input === key.input && JSON.parse(same).prompt === key.prompt;
      asked = { answered };
      await route.fulfill(
        answered
          ? { status: 200, contentType: 'image/png', body: readFileSync(answer) }
          : { status: 503, json: { error: '저장한 답이 아직 없어요.' } },
      );
    });
    await page
      .context()
      .route('**/api/export/photoreal/check', (route) =>
        route.fulfill({ json: { fixtures: [], extras: [] } }),
      );

    // The scene's products and tiles, registered.
    const names: Record<string, string> = {};
    for (const key of new Set(scene.products.map((p) => p.product)))
      names[key] = await register(app, await product(key));
    for (const key of new Set([
      scene.wallTile,
      scene.floorTile,
      ...(scene.band ? [scene.band] : []),
      ...(scene.region ? [scene.region.tile] : []),
      ...Object.values(scene.faceTiles ?? {}),
    ]))
      names['tile:' + key] = await register(app, tile(key));

    const layout = scene.group === 'layout';
    if (layout) {
      // 기본 배치 registered on the administrators' own screen, in a room of the usual size.
      await page.goto('/admin/layouts');
      await page.getByRole('link', { name: '새 배치', exact: true }).click();
      await newRoom(page, { w: 2.4, d: 2.4 });
      for (const [i, p] of scene.products.entries())
        await place(page, p, names, async () => {
          await expect(page.getByText(/제품 \d+개/).first()).toContainText(`제품 ${i + 1}개`, {
            timeout: 45_000,
          });
          await ready(page);
        });
      await page.getByLabel('기본 배치 이름', { exact: true }).fill('점검 배치');
      await page.getByTestId('layout-save').click();
      await expect(page.getByTestId('layout-save-status')).toHaveText('저장됨 · 이용자에게 보여요');
    }

    await page.goto('/');
    await expect(page.getByRole('button', { name: '새 프로젝트', exact: true })).toBeEnabled({
      timeout: 45_000,
    });
    await page.getByRole('button', { name: '기본 공간으로 시작', exact: true }).click();
    await newRoom(page, scene.room);
    await savedProject(page);
    for (const [name, key] of [
      ['바닥 타일', scene.floorTile],
      ['벽 타일', scene.wallTile],
    ] as const) {
      const before = (await savedProject(page)).editRevision;
      await tab(page, name);
      await card(page, names['tile:' + key])
        .first()
        .click();
      await savedProject(page, before);
    }
    if (scene.feature) {
      const before = (await savedProject(page)).editRevision;
      await wallFeature(page, scene.feature, scene.room.w * 1000);
      await savedProject(page, before);
    }
    if (scene.band) {
      await tab(page, '벽 타일');
      const where = page.getByLabel('타일 적용 위치', { exact: true });
      await where.selectOption({ label: FACE.back });
      await page.getByTestId('region-add-band').click();
      await expect(where.locator('option:checked')).toContainText('부분 타일');
      const before = (await savedProject(page)).editRevision;
      await card(page, names['tile:' + scene.band])
        .first()
        .click();
      await savedProject(page, before);
      await where.selectOption('all');
    }
    for (const [face, key] of Object.entries(scene.faceTiles ?? {})) {
      await tab(page, '벽 타일');
      const where = page.getByLabel('타일 적용 위치', { exact: true });
      await where.selectOption({ label: FACE[face as keyof typeof FACE] });
      const before = (await savedProject(page)).editRevision;
      await card(page, names['tile:' + key])
        .first()
        .click();
      await savedProject(page, before);
      await where.selectOption('all');
    }
    if (scene.region) {
      const { face, tile: key, left, bottom, width, height } = scene.region;
      await tab(page, '벽 타일');
      const where = page.getByLabel('타일 적용 위치', { exact: true });
      await where.selectOption({ label: FACE[face] });
      await page.getByTestId('region-add').click();
      await expect(where.locator('option:checked')).toContainText('부분 타일');
      // Into the lower left corner first, so any size fits.
      for (const [label, value] of [
        ['왼쪽 끝에서', 0],
        ['바닥에서', 0],
        ['폭', width],
        ['높이', height],
        ['왼쪽 끝에서', left],
        ['바닥에서', bottom],
      ] as const) {
        const field = page.getByTestId('region-fields').getByLabel(`${label} 숫자 입력`, { exact: true });
        await field.fill(String(value));
        await field.press('Enter');
        await expect(field).toHaveValue(String(value));
      }
      const before = (await savedProject(page)).editRevision;
      await card(page, names['tile:' + key])
        .first()
        .click();
      await savedProject(page, before);
      await where.selectOption('all');
    }
    if (layout) {
      await tab(page, '기본 배치');
      await page.getByTestId('fixture-layout-card').first().click();
      await expect(page.getByText(/제품 \d+개/).first()).toContainText(`제품 ${scene.products.length}개`, {
        timeout: 45_000,
      });
    } else
      for (const [i, p] of scene.products.entries())
        await place(page, p, names, async () => {
          await expect
            .poll(async () => getActiveDesign(await savedProject(page))!.scene.fixtures.length, {
              timeout: 45_000,
            })
            .toBe(i + 1);
        });
    if (scene.smc) {
      const before = (await savedProject(page)).editRevision;
      await page.getByTestId('ceiling-toggle').click();
      await savedProject(page, before);
    }
    await page.waitForTimeout(1500);
    const project = await savedProject(page);
    const design = getActiveDesign(project)!.scene;
    const versions = Object.fromEntries((await app.versions()).map((v) => [v.id, v]));
    assertMakeable(scene.id, designProblems(design, versions, { azimuth: AZIMUTH[scene.view] }));
    expect(design.fixtures).toHaveLength(scene.products.length);
    writeFileSync(join(out, 'design.json'), JSON.stringify({ design, versions }, null, 1));
    await page.screenshot({ path: join(out, 'editor.png') });

    // The export dialog, as a person uses it.
    await (await editorAction(page, '내보내기')).click();
    const dialog = page.getByRole('dialog', { name: '이미지 내보내기' });
    const now = dialog.getByRole('radio', { name: '지금 방식', exact: true });
    if (!(await now.isChecked())) await dialog.getByText('지금 방식', { exact: true }).first().click();
    await expect(now).toBeChecked();
    const preview = dialog.getByTestId('flux-view-preview');
    await expect(preview.locator('canvas')).toBeVisible({ timeout: 60_000 });
    for (let i = 0; i < ((AZIMUTH[scene.view] + 360) % 360) / 90; i++)
      await dialog.getByRole('button', { name: '오른쪽으로 90° 돌리기', exact: true }).click();
    await expect(preview).toHaveAttribute('data-azimuth', String(AZIMUTH[scene.view]));
    await dialog.getByRole('button', { name: 'AI 변환 · flux-2-klein-4b', exact: true }).click();
    await expect.poll(() => asked?.answered, { timeout: 120_000 }).toBeDefined();
    if (!asked!.answered) return;
    const result = dialog.getByAltText('FLUX 4B 현장 사진 변환 결과');
    await expect(result).toBeVisible({ timeout: 60_000 });
    // The refine is over when the added-object check has been asked and the button is free again.
    await expect(dialog.getByRole('button', { name: /AI 변환 · flux-2-klein-4b/ })).toBeEnabled({
      timeout: 180_000,
    });
    writeFileSync(join(out, 'source.png'), await bytesOf(dialog.getByAltText('AI 변환 기준 원본')));
    writeFileSync(join(out, 'final.png'), await bytesOf(result));
    const original = dialog.getByRole('button', { name: /^AI 원본/ });
    const refined = (await original.count()) > 0;
    if (refined) await original.click();
    writeFileSync(join(out, 'ai.png'), await bytesOf(result));
    writeFileSync(
      join(out, 'result.json'),
      JSON.stringify({ refined, text: await dialog.innerText() }, null, 1),
    );
  });
