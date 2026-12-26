/**
 * The pictures of docs/ledge-place-20261226.md, on the real editor (port 4123, the machine's own GPU).
 * Usage: EXPORT_PHOTOREAL_ROOT=C:/dev/SJN-dev npx playwright test -c tests/ledge-place/playwright.config.ts
 */
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { defineConfig } from '@playwright/test';
import base from '../real-scenes/playwright.config';

const here = path.dirname(fileURLToPath(import.meta.url));
export default defineConfig({
  ...base,
  testDir: here,
  testMatch: 'pictures.spec.ts',
  outputDir: path.resolve(here, '../../test-results/ledge-place/playwright'),
  workers: 1,
});
