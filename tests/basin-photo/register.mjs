// Backlog item 7 (the AI draws a basin as another shape or thing), step 65: registers the two LAUCHE
// basins of the three cases on the LOCAL dev server (http://127.0.0.1:3000, its local D1/R2 only) through
// the admin material form, as tests/fixture-haze/register.mjs does: 탑볼스탠드 Z01L (the angled stand) and
// 위니 LL-802 (the round half-pedestal), from the 2026-11-06 Hwashin site photos the supervisor copied into
// this checkout (test-results/위생도기-화신-20261106, user permission 12-01). 정면 only: the app makes other
// angles with Cloudflare, not used here. The app's own background removal cuts each photo out.
//
// Usage (dev server running): node tests/basin-photo/register.mjs [z01l,ll802]
// Output: test-results/basin-photo/register/<key>/{front.png,shots/}, result.json
import { chromium } from '@playwright/test';
import {
  copyFileSync,
  createReadStream,
  existsSync,
  mkdirSync,
  readFileSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { createServer } from 'node:http';
import path, { join } from 'node:path';
import sharp from 'sharp';
// THIS checkout only (git top level), never the running checkout: results, photos, account and model.
import { ROOT } from '../side-tile-ai/paths.mjs';
const MODELS = join(ROOT, 'tmp', 'background-model');

const BASE = 'http://127.0.0.1:3000';
const DIR = join(ROOT, 'test-results', 'basin-photo', 'register');
const STATE = join(DIR, 'state.json');
mkdirSync(DIR, { recursive: true });

const HWASHIN = join(ROOT, 'test-results', '위생도기-화신-20261106', 'LAUCHE', '세면대');
/** front photo, whether it has a backdrop, the size (W × H × D mm) and placement. */
const BASINS = {
  z01l: {
    name: '시험용 탑볼스탠드 Z01L 세면대 (화신 사진)',
    front: join(HWASHIN, '스탠드(LAR)', '탑볼스탠드 Z01L - 탑볼스탠드 W400 [71834]_1.jpg'),
    backdrop: true,
    size: [400, 680, 400],
    installation: 'floor',
    only: ['정면'],
  },
  ll802: {
    name: '시험용 위니 LL-802 세면대 (화신 사진)',
    front: join(
      HWASHIN,
      '반다리(세라믹)',
      '위니 LL-802 (후면타공가로180) - 위니 W450(앙카 불포함) [88101]_1.png',
    ),
    backdrop: true,
    size: [450, 380, 450],
    installation: 'wall',
    only: ['정면'],
  },
};
const keys = (process.argv[2] ?? 'z01l,ll802').split(',');

// Photos as the form gets them.
for (const key of keys) {
  const b = BASINS[key];
  if (!b) throw new Error(`basin ${key}?`);
  const dir = join(DIR, key);
  mkdirSync(join(dir, 'shots'), { recursive: true });
  // The site file as it is (a person uploads it; re-encoding a photo PNG can pass the app's upload limit).
  const meta = await sharp(b.front).metadata();
  // Under the local dev server's request limit (about 1 MB; the app allows 25 MB): JPEG q95 when larger.
  if (meta.format === 'png' && statSync(b.front).size < 900_000)
    copyFileSync(b.front, join(dir, 'front.png'));
  else
    await sharp(b.front)
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 95 })
      .toFile(join(dir, 'front.png'));
  if (b.only) continue;
  await sharp(b.left).png().toFile(join(dir, 'left.png'));
  if (b.right) await sharp(b.right).png().toFile(join(dir, 'right.png'));
  else await sharp(b.left).flop().png().toFile(join(dir, 'right.png'));
}

// The cut-out model and runtime from disk.
const roots = [MODELS, path.resolve('node_modules/onnxruntime-web/dist')];
const models = createServer((req, res) => {
  const name = path.basename(new URL(req.url ?? '/', 'http://localhost').pathname);
  const file = roots.map((r) => join(r, name)).find((f) => existsSync(f));
  if (!file) {
    res.writeHead(404, { 'Access-Control-Allow-Origin': '*' });
    res.end();
    return;
  }
  res.writeHead(200, {
    'Content-Type': name.endsWith('.wasm')
      ? 'application/wasm'
      : /\.m?js$/.test(name)
        ? 'text/javascript'
        : 'application/octet-stream',
    'Content-Length': statSync(file).size,
    'Access-Control-Allow-Origin': '*',
  });
  createReadStream(file).pipe(res);
});
await new Promise((resolve) => models.listen(0, '127.0.0.1', resolve));
const origin = `http://127.0.0.1:${models.address().port}`;

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const results = {};
try {
  const fresh = !existsSync(STATE);
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1100 },
    ...(fresh ? {} : { storageState: STATE }),
  });
  const redirect = (route) =>
    route.fulfill({
      status: 307,
      headers: {
        location: `${origin}/${path.basename(new URL(route.request().url()).pathname)}`,
        'access-control-allow-origin': '*',
      },
    });
  await context.route('https://huggingface.co/**', redirect);
  await context.route('https://cdn.jsdelivr.net/npm/onnxruntime-web@1.29.0/dist/**', redirect);
  const page = await context.newPage();
  page.on('pageerror', (e) => console.log('PAGEERROR', String(e).slice(0, 300)));
  page.setDefaultTimeout(60000);

  // Sign in with the local test account when there is no session yet.
  await page.goto(`${BASE}/`, { waitUntil: 'domcontentloaded' });
  const signedIn = async () =>
    page.evaluate(() =>
      fetch('/api/auth/get-session').then(async (r) => r.ok && (await r.text()).includes('"user"')),
    );
  if (!(await signedIn())) {
    const account = JSON.parse(readFileSync(join(ROOT, 'test-results', 'e2e-flow', 'account.json'), 'utf8'));
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle' });
    await page.locator('input[name=username]').fill(account.username);
    await page.locator('input[type=password]').first().fill(account.password);
    await page.locator('button[type=submit]').click();
    await page.waitForTimeout(5000);
    if (!(await signedIn())) throw new Error('local sign-in failed');
    await context.storageState({ path: STATE });
  }
  console.log('signed in (local)');

  for (const key of keys) {
    const b = BASINS[key];
    const dir = join(DIR, key);
    const shot = (name) => page.screenshot({ path: join(dir, 'shots', `${name}.png`) });
    await page.goto(`${BASE}/admin/materials`, { waitUntil: 'networkidle' });
    await page.getByRole('button', { name: '자재 등록', exact: true }).first().click();
    const form = page.getByRole('dialog', { name: '자재 등록', exact: true });
    await form.getByLabel('상품명').fill(b.name);
    await form.getByLabel('카테고리', { exact: true }).selectOption(b.category ?? 'basin');
    await form.getByLabel('가로 (mm)', { exact: true }).fill(String(b.size[0]));
    await form.getByLabel('높이 (mm)', { exact: true }).fill(String(b.size[1]));
    await form.getByLabel('깊이 (mm)', { exact: true }).fill(String(b.size[2]));
    await form.getByLabel('설치 방식').selectOption(b.installation);
    const views = [
      ['정면', 'front'],
      ['왼쪽', 'left'],
      ['오른쪽', 'right'],
    ].filter(([direction]) => !b.only || b.only.includes(direction));
    await form.getByLabel('+ 제품 이미지 올리기', { exact: true }).setInputFiles(
      views.map(([, file]) => ({
        name: `${key}-${file}.${readFileSync(join(dir, `${file}.png`))[0] === 0xff ? 'jpg' : 'png'}`,
        mimeType: readFileSync(join(dir, `${file}.png`))[0] === 0xff ? 'image/jpeg' : 'image/png',
        buffer: readFileSync(join(dir, `${file}.png`)),
      })),
    );
    for (const [index, [direction]] of views.entries())
      await form
        .getByLabel(`촬영 방향 ${index + 1}`, { exact: true })
        .selectOption(direction)
        .catch(async (error) => {
          await form
            .getByText('설치 방식')
            .first()
            .scrollIntoViewIfNeeded()
            .catch(() => {});
          await page.mouse.wheel(0, 600);
          await page.waitForTimeout(500);
          await shot(`no-direction-${index + 1}`);
          console.log('FORM TEXT:', (await form.innerText()).slice(-1200));
          throw error;
        });
    await form.getByRole('img', { name: '배치 기준점을 지정할 제품 이미지', exact: true }).first().waitFor();
    if (b.backdrop)
      for (const [direction] of views) {
        await form
          .getByRole('button', { name: `${direction} 사진 AI 배경 제거 테스트`, exact: true })
          .click();
        const upload = page.getByRole('button', { name: '투명 PNG 업로드', exact: true });
        const ready = async () =>
          (await upload.count()) === 1 && (await upload.isEnabled({ timeout: 1000 }).catch(() => false));
        for (let i = 0; i < 180 && !(await ready()); i++) await page.waitForTimeout(1000);
        if (!(await ready())) {
          await shot(`no-cutout-${direction}`);
          throw new Error(`${key} ${direction}: no cut-out (buttons ${await upload.count()})`);
        }
        await upload.click();
        await upload.waitFor({ state: 'detached', timeout: 60000 });
        console.log(key, direction, 'cut out');
      }
    await shot('form');
    await form.getByRole('button', { name: '자재 등록', exact: true }).click();
    await form.waitFor({ state: 'detached', timeout: 60000 });
    await shot('after-save');
    results[key] = { name: b.name, saved: true };
    console.log(key, 'registered');
  }
} finally {
  writeFileSync(join(DIR, 'result.json'), JSON.stringify(results, null, 1));
  await browser.close();
  models.close();
}
