import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { test, expect, type Page } from '@playwright/test';
import sharp from 'sharp';
import { savedProject } from '../tests/helpers/editor-actions';
import { authenticatedApp, type AuthenticatedApp } from './helpers/authenticated-app';
import { seed } from './helpers/material-seed';

/**
 * Step 131 (docs/request-count-20261206.md): the production check of 12-06 saw `/api/d1/role` 15 and
 * `/api/d1/assets` 120 times in one tab. The same signed-in flow here, on an isolated local D1/R2:
 * open a saved project (a wall tile and a basin) from the list → the material drawer → the export
 * dialog → one AI conversion (answered in the test: no Cloudflare call) → close. A measurement, not a
 * check: it runs with SJN_REQUEST_COUNT=1 and writes test-results/request-count/<who>.json — per step
 * every `/api/` request by kind and id, and for every `/api/d1/` fetch the page's call stack.
 */
test.skip(!process.env.SJN_REQUEST_COUNT, 'measurement: SJN_REQUEST_COUNT=1');
const OUT = 'test-results/request-count';
mkdirSync(OUT, { recursive: true });
let app: AuthenticatedApp | undefined;
test.afterEach(async () => {
  await app?.dispose();
  app = undefined;
});
test.use({ channel: 'chrome', actionTimeout: 20000 });
test.setTimeout(300000);

type Call = { kind: string; url: string; id?: string };
/** An /api/ request by kind: asset metadata, raw bytes and list images told apart (as d1-round3-baseline). */
function record(page: Page) {
  const calls: Call[] = [];
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (!url.pathname.startsWith('/api/')) return;
    let operation: string | undefined;
    try {
      operation = JSON.parse(request.postData() ?? 'null')?.operation;
    } catch {
      // a form upload
    }
    let kind = url.pathname + (operation ? `#${operation}` : '');
    if (url.pathname === '/api/d1/assets')
      kind +=
        url.searchParams.get('size') === 'list' ? '?list' : url.searchParams.has('raw') ? '?raw' : '?meta';
    calls.push({ kind, url: url.pathname + url.search, id: url.searchParams.get('id') ?? undefined });
  });
  return calls;
}
/** Per kind: requests, distinct ids, ids asked more than once and the most any id was asked. */
function tally(calls: Call[]) {
  const out: Record<string, { requests: number; ids?: number; repeatedIds?: number; most?: number }> = {};
  for (const call of calls) (out[call.kind] ??= { requests: 0 }).requests++;
  for (const [kind, row] of Object.entries(out)) {
    const ids = calls.filter((call) => call.kind === kind && call.id).map((call) => call.id!);
    if (!ids.length) continue;
    const seen = new Map<string, number>();
    for (const id of ids) seen.set(id, (seen.get(id) ?? 0) + 1);
    row.ids = seen.size;
    row.repeatedIds = [...seen.values()].filter((n) => n > 1).length;
    row.most = Math.max(...seen.values());
  }
  return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)));
}
/** Waits until nothing new has been asked for three seconds. */
async function settle(page: Page, calls: unknown[]) {
  for (let seen = -1; seen !== calls.length;) {
    seen = calls.length;
    await page.waitForTimeout(3000);
  }
}
/** Every `/api/d1/` fetch with the page's stack at the call (the component or hook that asked). */
async function traceFetches(page: Page) {
  await page.addInitScript(() => {
    const w = window as unknown as { __d1Calls: { url: string; stack: string }[] };
    w.__d1Calls = [];
    const original = window.fetch.bind(window);
    window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
      if (url.includes('/api/d1/'))
        w.__d1Calls.push({ url, stack: (new Error().stack ?? '').split('\n').slice(2, 14).join('\n') });
      return original(input, init);
    };
  });
}
async function takeStacks(page: Page) {
  return page.evaluate(() => {
    const w = window as unknown as { __d1Calls: { url: string; stack: string }[] };
    const out = w.__d1Calls ?? [];
    w.__d1Calls = [];
    return out;
  });
}

for (const admin of [true, false]) {
  const who = admin ? 'admin' : 'member';
  test(`${who}: 프로젝트 열기 → 자재 서랍 → AI 변환 창 → 변환 1회 → 닫기`, async ({ page }) => {
    app = await authenticatedApp(page, { admin });
    await seed(app);
    // The seed writes a stand-in content hash; the browser's asset cache keeps only bytes whose SHA-256
    // matches, so give every seeded asset its real hash (as production has) or every read goes raw again.
    const rows = await app.env.DB.prepare('SELECT id, object_key FROM d1_assets').all<{
      id: string;
      object_key: string;
    }>();
    for (const row of rows.results) {
      const object = await app.env.ASSET_BUCKET.get(row.object_key);
      const bytes = Buffer.from(await object!.arrayBuffer());
      await app.env.DB.prepare('UPDATE d1_assets SET content_hash=? WHERE id=?')
        .bind(createHash('sha256').update(bytes).digest('hex'), row.id)
        .run();
    }
    const png = await sharp({ create: { width: 992, height: 672, channels: 3, background: '#2b2b2b' } })
      .png()
      .toBuffer();
    // Nothing reaches an AI service: the conversion and the product check are answered here.
    let aiCalls = 0;
    await page.route('**/api/export/**', async (route) => {
      aiCalls++;
      const path = new URL(route.request().url()).pathname;
      if (path === '/api/export/photoreal')
        return route.fulfill({ status: 200, contentType: 'image/png', body: png });
      if (path === '/api/export/photoreal/check') {
        const req = route.request();
        const form = await new Response(new Uint8Array(req.postDataBuffer()!), {
          headers: { 'content-type': req.headers()['content-type'] },
        }).formData();
        const scene = JSON.parse(String(form.get('scene')));
        return route.fulfill({
          json: {
            fixtures: scene.fixtures.map((f: { kind: string }, i: number) => ({
              index: i + 1,
              kind: f.kind,
              present: 'yes',
              seenAs: f.kind,
            })),
          },
        });
      }
      return route.abort();
    });
    await traceFetches(page);
    // A saved project with a wall tile and a basin (not counted).
    await page.goto('/');
    await page.getByRole('button', { name: '기본 공간으로 시작', exact: true }).click();
    await page.getByRole('button', { name: '공간 만들기', exact: true }).click();
    await expect(page.getByTestId('editor-canvas')).toBeVisible({ timeout: 45000 });
    const name = '요청 횟수 재현';
    await page.getByLabel('프로젝트명', { exact: true }).fill(name);
    await page.getByRole('button', { name: '벽 타일', exact: true }).click();
    await page.locator('button.material-tile').first().click();
    // Products are for administrators only (a member's drawer has no 위생도기).
    if (admin) {
      await page.getByRole('button', { name: '위생도기', exact: true }).click();
      await page.locator('button.material-tile').first().click();
    }
    await page.getByRole('button', { name: '지금 저장', exact: true }).click();
    await savedProject(page);

    const calls = record(page);
    const steps: Record<string, unknown> = {};
    const stacks: Record<string, { url: string; stack: string }[]> = {};
    const keep = async (step: string) => {
      await settle(page, calls);
      steps[step] = tally(calls);
      stacks[step] = await takeStacks(page);
      writeFileSync(`${OUT}/${who}.json`, JSON.stringify({ steps, aiCalls }, null, 2));
      writeFileSync(`${OUT}/${who}-stacks.json`, JSON.stringify(stacks, null, 1));
      writeFileSync(`${OUT}/${who}-${step}-urls.json`, JSON.stringify(calls, null, 1));
      calls.splice(0);
    };
    await page.goto('/');
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible({ timeout: 30000 });
    await keep('1-home');
    await page.getByRole('heading', { name, exact: true }).click();
    await expect(page.getByLabel('프로젝트명', { exact: true })).toHaveValue(name, { timeout: 45000 });
    await expect(page.locator('.canvas-loading')).toHaveCount(0, { timeout: 30000 });
    await keep('2-project-open');
    await page.getByRole('button', { name: '벽 타일', exact: true }).click();
    await keep('3-drawer-wall-tiles');
    if (admin) {
      await page.getByRole('button', { name: '위생도기', exact: true }).click();
      await keep('4-drawer-fixtures');
    }
    await page.getByRole('button', { name: '내보내기', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: '이미지 내보내기' });
    await expect(
      dialog.getByRole('button', { name: 'AI 변환 · flux-2-klein-4b', exact: true }),
    ).toBeVisible();
    await keep('5-export-open');
    await dialog.getByRole('button', { name: 'AI 변환 · flux-2-klein-4b', exact: true }).click();
    await expect(dialog.getByAltText('FLUX 4B 현장 사진 변환 결과')).toBeVisible({ timeout: 90000 });
    await keep('6-convert');
    await dialog.locator('.modal-header button.icon-btn').click();
    await expect(dialog).toHaveCount(0);
    await keep('7-export-closed');
    // The same drawer and the dialog again: what a second look asks for.
    await page.getByRole('button', { name: '바닥 타일', exact: true }).click();
    await keep('8-drawer-floor-tiles');
    await page.getByRole('button', { name: '벽 타일', exact: true }).click();
    await keep('9-drawer-wall-tiles-again');
    await page.getByRole('button', { name: '내보내기', exact: true }).click();
    await expect(
      dialog.getByRole('button', { name: 'AI 변환 · flux-2-klein-4b', exact: true }),
    ).toBeVisible();
    await keep('10-export-open-again');
    // One minute left alone with the editor visible (the role check runs every 30 s).
    await dialog.locator('.modal-header button.icon-btn').click();
    calls.splice(0);
    await takeStacks(page);
    await page.waitForTimeout(60_000);
    steps['11-idle-60s'] = tally(calls);
    writeFileSync(`${OUT}/${who}.json`, JSON.stringify({ steps, aiCalls }, null, 2));
  });
}
