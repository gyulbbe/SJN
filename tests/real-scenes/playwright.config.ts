/**
 * The scene maker of step 187 (make.spec.ts): the real editor on port 4123, the machine's own GPU (the
 * cut-out model needs WebGPU), three scenes at a time.
 * Usage: npx playwright test -c tests/real-scenes/playwright.config.ts [-g <scene id>]
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
export default defineConfig({
  testDir: here,
  testMatch: 'make.spec.ts',
  outputDir: path.join(root, 'test-results/real-scenes/playwright'),
  fullyParallel: true,
  workers: Number(process.env.REAL_SCENES_WORKERS ?? 3),
  timeout: 420_000,
  expect: { timeout: 20_000 },
  reporter: 'list',
  use: {
    baseURL: 'http://127.0.0.1:4123',
    channel: 'chrome',
    viewport: { width: 1440, height: 1000 },
    actionTimeout: 25_000,
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'node scripts/dev-local.mjs next --port 4123',
    cwd: root,
    url: 'http://127.0.0.1:4123',
    reuseExistingServer: true,
    timeout: 240_000,
  },
});
