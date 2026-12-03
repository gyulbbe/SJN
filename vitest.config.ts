import { defineConfig } from 'vitest/config';
import path from 'node:path';

/**
 * The test files that start a local D1/R2 (Miniflare/workerd) of their own. Started together they
 * collide on local connections (fetch failed, EADDRINUSE, storage 503: item 16, 2026-12-03), so they
 * run one file at a time (one fork), after every other file, which still runs in parallel as before.
 */
const LOCAL_D1 = [
  'tests/d1-*.test.ts',
  'tests/admin-projects.test.ts',
  'tests/miniflare-port.test.ts',
  'tests/reconstruction-cloud-gemma.test.ts',
  'tests/service-limit-server.test.ts',
  'tests/storage-server.test.ts',
  'tests/storage-status-reuse.test.ts',
];

export default defineConfig({
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  test: {
    environment: 'node',
    // No root `include`: a project that extends the root would add it to its own list.
    projects: [
      {
        extends: true,
        test: {
          name: 'unit',
          include: ['tests/**/*.test.ts'],
          exclude: LOCAL_D1,
          sequence: { groupOrder: 0 },
        },
      },
      {
        extends: true,
        test: {
          name: 'local-d1',
          include: LOCAL_D1,
          pool: 'forks',
          poolOptions: { forks: { singleFork: true } },
          sequence: { groupOrder: 1 },
          // Tests without a limit of their own get 15 s, not 5 s (item 19, 2026-12-04): under a full run
          // they took up to 4.94 s (d1-catalog), and d1-catalog "rejects free text" failed once at
          // 5.16 s (3.0 s alone); 15 s is about three times that. Limits set in a test still apply.
          testTimeout: 15_000,
        },
      },
    ],
  },
});
