/**
 * Step 131 (docs/request-count-20261206.md): what one of each request the production check of 12-06
 * saw costs in D1, the route's own sign-in and role check included — the role check, an asset's
 * metadata, a card's list image, a drawer page, a project's materials and the project itself. Real
 * Miniflare D1/R2 and Better Auth sessions; every statement goes through meterD1. The catalogue is the
 * e2e seed (130 shared materials, one image each) at N and 5N. A measurement with its budget
 * (d1-query-budget 2절): it runs with SJN_D1_COST=1 and writes test-results/request-count/cost.json.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { startMiniflare } from './helpers/miniflare';
import { allD1Migrations, applyD1Migrations } from './helpers/d1-migrations';
import { meterD1, type D1QueryRecord } from './helpers/d1-meter';
import { seed } from '../e2e/helpers/material-seed';
import type { AuthenticatedApp } from '../e2e/helpers/authenticated-app';
import type { D1DatabaseLike } from '../src/lib/d1/types';
import { normalizeProjectDocument } from '../src/lib/comparison';
import { DEFAULT_ROOM, createRoomSurfaces } from '../src/lib/room-geometry';
import { DEFAULT_COLOR, EMPTY_MASK, type ProjectDocument } from '../src/lib/types';

const runtime = vi.hoisted(() => ({ value: { platform: 'node' } as Record<string, unknown> }));
vi.mock('@/lib/platform/runtime', () => ({
  getRuntimeEnvironment: () => runtime.value,
  continueInBackground: () => {},
}));
import { POST as authPost } from '@/app/api/auth/[...all]/route';
import { GET as roleRoute } from '@/app/api/d1/role/route';
import { GET as assetsGet } from '@/app/api/d1/assets/route';
import { POST as materialsRoute } from '@/app/api/d1/materials/route';
import { POST as projectsRoute } from '@/app/api/d1/projects/route';

const origin = 'https://request-count.test';
const OUT = 'test-results/request-count';
let mf: Miniflare;
let db: D1DatabaseLike;
let ready: Record<string, unknown>;
const cookies: Record<'member' | 'admin', string> = { member: '', admin: '' };
const ids: Record<'member' | 'admin', string> = { member: '', admin: '' };
let ip = 1;

const request = (path: string, who?: 'member' | 'admin', init: RequestInit = {}) =>
  new Request(origin + path, {
    ...init,
    headers: {
      origin,
      'cf-connecting-ip': `203.0.113.${ip++ % 250}`,
      ...(who ? { cookie: cookies[who], 'X-SJN-User-Id': ids[who] } : {}),
      ...(init.body && typeof init.body === 'string' ? { 'content-type': 'application/json' } : {}),
      ...(init.headers as Record<string, string> | undefined),
    },
  });
const post = (path: string, who: 'member' | 'admin', body: unknown) =>
  request(path, who, { method: 'POST', body: JSON.stringify(body) });

type Cost = {
  status: number;
  queries: number;
  rowsRead: number;
  rowsWritten: number;
  records: D1QueryRecord[];
};
async function metered(run: () => Promise<Response>): Promise<Cost> {
  const meter = meterD1(db);
  runtime.value = { ...ready, DB: meter.db };
  try {
    const response = await run();
    await response.arrayBuffer();
    return { status: response.status, ...meter.summary(), records: [...meter.records] };
  } finally {
    runtime.value = ready;
  }
}
const results: Record<string, Record<string, unknown>> = {};
function keep(name: string, size: 'N' | '5N', cost: Cost) {
  (results[name] ??= {})[size] = {
    status: cost.status,
    queries: cost.queries,
    rowsRead: cost.rowsRead,
    rowsWritten: cost.rowsWritten,
    statements: cost.records.map((r) => ({ sql: r.sql.slice(0, 160), read: r.rowsRead ?? 0 })),
  };
  console.log(`${name} (${size}): ${cost.status}, ${cost.queries} queries, read ${cost.rowsRead}`);
  return cost;
}
async function signUp(who: 'member' | 'admin') {
  const response = await authPost(
    request('/api/auth/sign-up/email', undefined, {
      method: 'POST',
      body: JSON.stringify({ username: `count${who}`, password: `count-${who}-password` }),
    }),
  );
  expect(response.status, await response.clone().text()).toBe(200);
  cookies[who] = response.headers
    .getSetCookie()
    .map((value) => value.split(';')[0])
    .join('; ');
  const row = await db
    .prepare('SELECT id FROM "user" WHERE username=?')
    .bind(`count${who}`)
    .first<{ id: string }>();
  ids[who] = row!.id;
}
/** The e2e catalogue (130 shared materials owned by the administrator), `times` over. */
async function catalogue(times: number) {
  const fake = {
    actor: { id: ids.admin, isAdmin: true },
    env: { DB: db, ASSET_BUCKET: await mf.getR2Bucket('ASSET_BUCKET') },
  } as unknown as AuthenticatedApp;
  for (let i = 0; i < times; i++) await seed(fake);
}
/** A shared tile and a shared basin of the first catalogue: their version and image. */
async function firstOf(category: 'tile' | 'basin') {
  return (await db
    .prepare(
      `SELECT v.id AS version, r.asset_id AS asset FROM d1_material_versions v
       JOIN d1_material_assets r ON r.version_id=v.id WHERE v.category=? ORDER BY v.created_at LIMIT 1`,
    )
    .bind(category)
    .first<{ version: string; asset: string }>())!;
}

describe.skipIf(!process.env.SJN_D1_COST)('지시 131: 운영 확인 흐름의 요청 1회 비용', () => {
  beforeAll(async () => {
    mf = await startMiniflare(
      convertV4MiniflareOptions({
        modules: true,
        script: 'export default { fetch() { return new Response("count") } }',
        compatibilityDate: '2026-09-07',
        d1Databases: { DB: 'request-count' },
        r2Buckets: { ASSET_BUCKET: 'request-count-assets' },
      }),
    );
    db = (await mf.getD1Database('DB')) as unknown as D1DatabaseLike;
    await applyD1Migrations(db, allD1Migrations);
    ready = {
      platform: 'cloudflare',
      APP_ENV: 'production',
      STORAGE_MODE: 'auto',
      DB: db,
      ASSET_BUCKET: await mf.getR2Bucket('ASSET_BUCKET'),
      BETTER_AUTH_URL: origin,
      BETTER_AUTH_SECRET: 'test-only-secret-request-count-7a3e9c1d5b2f',
    };
    runtime.value = ready;
    await signUp('member');
    await signUp('admin');
    await db.prepare('INSERT INTO admin_roles(user_id) VALUES(?)').bind(ids.admin).run();
    mkdirSync(OUT, { recursive: true });
  }, 300000);
  afterAll(async () => {
    writeFileSync(`${OUT}/cost.json`, JSON.stringify(results, null, 2));
    await mf?.dispose();
  }, 300000);

  it('역할·자산 메타·목록 이미지·서랍 한 쪽·프로젝트 자재·프로젝트 (N, 5N)', async () => {
    await catalogue(1);
    const tile = await firstOf('tile'),
      basin = await firstOf('basin');
    // The project the flow opens: a wall tile and a basin (as e2e/request-count.spec.ts), saved by the administrator.
    const now = new Date().toISOString();
    const document: ProjectDocument = normalizeProjectDocument({
      id: crypto.randomUUID(),
      ownerId: 'x',
      name: '요청 횟수',
      schemaVersion: 2,
      storageRevision: 0,
      editRevision: 0,
      createdAt: now,
      updatedAt: now,
      viewport: { zoom: 1, pan: { x: 0, y: 0 } },
      history: { past: [], future: [] },
      scene: {
        // The administrator owns the catalogue's images; one stands for the room photo.
        originalAssetId: tile.asset,
        previewAssetId: tile.asset,
        imageWidth: 16,
        imageHeight: 16,
        room: { ...DEFAULT_ROOM },
        surfaces: createRoomSurfaces(DEFAULT_ROOM),
        fixtures: [],
        protection: EMPTY_MASK(),
        color: { ...DEFAULT_COLOR },
      },
    });
    const made = await projectsRoute(post('/api/d1/projects', 'admin', { operation: 'create', document }));
    expect(made.status, await made.clone().text()).toBe(200);
    const projectId = ((await made.json()) as ProjectDocument).id;
    const costs: Record<string, Partial<Record<'N' | '5N', Cost>>> = {};
    for (const [size, times] of [
      ['N', 0],
      ['5N', 4],
    ] as const) {
      await catalogue(times);
      const run = async (name: string, call: () => Promise<Response>) =>
        ((costs[name] ??= {})[size] = keep(name, size, await metered(call)));
      for (const who of ['admin', 'member'] as const) {
        await run(`role (${who})`, () => roleRoute(request('/api/d1/role', who)));
        await run(`asset meta, shared tile (${who})`, () =>
          assetsGet(request(`/api/d1/assets?id=${tile.asset}`, who)),
        );
        await run(`asset list image, shared tile (${who})`, () =>
          assetsGet(request(`/api/d1/assets?id=${tile.asset}&raw=1&size=list`, who)),
        );
        await run(`materials page, wall tiles (${who})`, () =>
          materialsRoute(
            post('/api/d1/materials', who, {
              operation: 'page',
              query: { category: 'tile', usage: 'wall', options: true },
            }),
          ),
        );
        await run(`materials getVersions, 2 (${who})`, () =>
          materialsRoute(
            post('/api/d1/materials', who, { operation: 'getVersions', ids: [tile.version, basin.version] }),
          ),
        );
      }
      await run('materials page, fixtures (admin)', () =>
        materialsRoute(
          post('/api/d1/materials', 'admin', {
            operation: 'page',
            query: { category: 'fixtures', options: true },
          }),
        ),
      );
      await run('asset meta, shared basin (admin)', () =>
        assetsGet(request(`/api/d1/assets?id=${basin.asset}`, 'admin')),
      );
      await run('projects list (admin)', () =>
        projectsRoute(post('/api/d1/projects', 'admin', { operation: 'list' })),
      );
      await run('projects load (admin)', () =>
        projectsRoute(post('/api/d1/projects', 'admin', { operation: 'load', id: projectId })),
      );
    }
    // d1-query-budget 2절: every request answers, its query count does not grow with the data, and a
    // single read (role, an asset) stays within 1.5 × N + 20 rows and 100 rows at 5N.
    for (const [name, { N, '5N': five }] of Object.entries(costs)) {
      expect(N!.status, name).toBe(200);
      expect(five!.status, name).toBe(200);
      expect(five!.queries, name).toBe(N!.queries);
      if (/^(role|asset)/.test(name)) {
        expect(five!.rowsRead, name).toBeLessThanOrEqual(1.5 * N!.rowsRead + 20);
        expect(five!.rowsRead, name).toBeLessThanOrEqual(100);
      }
    }
  }, 600000);
});
