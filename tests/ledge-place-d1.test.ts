/**
 * d1-query-budget for the ledge rule (docs/ledge-place-20261226.md): `againstLedge` is one more key in the
 * project document, so creating, saving and loading a room costs what it cost without the ledge or the key.
 */
import { afterAll, beforeAll, expect, it } from 'vitest';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { handleD1Request } from '../src/lib/d1';
import type { D1Actor, D1Bindings } from '../src/lib/d1/types';
import { normalizeProjectDocument } from '../src/lib/comparison';
import { getActiveDesign } from '../src/lib/designs';
import { DEFAULT_ROOM, createRoomSurfaces } from '../src/lib/room-geometry';
import { createPlacedFixture } from '../src/lib/room-fixtures';
import { DEFAULT_COLOR, EMPTY_MASK, type ProjectDocument, type Scene } from '../src/lib/types';
import { allD1Migrations, applyD1Migrations } from './helpers/d1-migrations';
import { meterD1 } from './helpers/d1-meter';
import { startMiniflare } from './helpers/miniflare';

let mf: Miniflare, env: D1Bindings;
const actor: D1Actor = { id: crypto.randomUUID(), isAdmin: false };
const now = '2026-12-26T00:00:00.000Z';
const photo = crypto.randomUUID(),
  material = crypto.randomUUID(),
  version = crypto.randomUUID();
beforeAll(async () => {
  mf = await startMiniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default {fetch(){return new Response("isolated")}};',
      compatibilityDate: '2026-09-07',
      d1Databases: { DB: 'ledge-place-test' },
      r2Buckets: ['ASSET_BUCKET'],
    }),
  );
  env = {
    DB: await mf.getD1Database('DB'),
    ASSET_BUCKET: await mf.getR2Bucket('ASSET_BUCKET'),
  } as unknown as D1Bindings;
  await applyD1Migrations(env.DB, allD1Migrations);
  await env.DB.prepare(
    'INSERT INTO "user"(id,name,email,emailVerified,createdAt,updatedAt) VALUES(?,?,?,?,?,?)',
  )
    .bind(actor.id, '회원', 'member@example.test', 1, now, now)
    .run();
  const meta = { id: photo, ownerId: actor.id, name: 'a.png', kind: 'photo', mime: 'image/png' };
  await env.DB.prepare(
    'INSERT INTO d1_assets(id,owner_id,object_key,metadata_json,content_hash,created_at) VALUES(?,?,?,?,?,?)',
  )
    .bind(
      photo,
      actor.id,
      'assets/a',
      JSON.stringify({ ...meta, width: 16, height: 16, size: 1, createdAt: now }),
      'hash',
      now,
    )
    .run();
  await env.DB.batch([
    env.DB.prepare(
      "INSERT INTO d1_materials(id,owner_id,scope,current_version_id,created_at,updated_at,purpose) VALUES(?,?,'shared',?,?,?,'catalog')",
    ).bind(material, actor.id, version, now, now),
    env.DB.prepare(
      'INSERT INTO d1_material_versions(id,material_id,version,payload_json,category,view_count,created_at) VALUES(?,?,1,?,?,0,?)',
    ).bind(
      version,
      material,
      JSON.stringify({ id: version, materialId: material, version: 1, category: 'toilet', views: [] }),
      'toilet',
      now,
    ),
  ]);
}, 60000);
afterAll(async () => {
  await mf?.dispose();
});

async function cost(scene: Partial<Scene>) {
  const document = normalizeProjectDocument({
    id: crypto.randomUUID(),
    ownerId: actor.id,
    name: '젠다이',
    schemaVersion: 2,
    storageRevision: 0,
    editRevision: 0,
    createdAt: now,
    updatedAt: now,
    viewport: { zoom: 1, pan: { x: 0, y: 0 } },
    history: { past: [], future: [] },
    scene: {
      originalAssetId: photo,
      previewAssetId: photo,
      imageWidth: 16,
      imageHeight: 16,
      room: { ...DEFAULT_ROOM },
      surfaces: createRoomSurfaces(DEFAULT_ROOM),
      fixtures: [],
      protection: EMPTY_MASK(),
      color: { ...DEFAULT_COLOR },
      ...scene,
    },
  } as unknown as ProjectDocument);
  const costs: Record<string, unknown> = {};
  const run = async (name: string, body: unknown) => {
    const meter = meterD1(env.DB);
    const response = await handleD1Request(
      'projects',
      new Request('https://sjn.test/api/d1/projects', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Idempotency-Key': crypto.randomUUID() },
        body: JSON.stringify(body),
      }),
      { ...env, DB: meter.db },
      actor,
    );
    expect(response.status, await response.clone().text()).toBe(200);
    costs[name] = meter.summary();
    return (await response.json()) as ProjectDocument;
  };
  const made = await run('create', { operation: 'create', document });
  await run('save', {
    operation: 'save',
    document: { ...made, name: '젠다이 2', editRevision: made.editRevision + 1 },
    expectedStorageRevision: made.storageRevision,
  });
  const loaded = await run('load', { operation: 'load', id: made.id });
  return { costs, scene: getActiveDesign(loaded)!.scene };
}

it('젠다이 앞 표시가 있어도 만들기·저장·불러오기의 쿼리와 행 수가 같다', async () => {
  const ledge = {
    id: crypto.randomUUID(),
    kind: 'ledge',
    version: 1,
    source: 'user',
    face: 'back',
    leftMm: 0,
    bottomMm: 0,
    widthMm: DEFAULT_ROOM.widthMm,
    heightMm: 1000,
    depthMm: 200,
  };
  const fixture = (against: object) =>
    createPlacedFixture({
      id: crypto.randomUUID(),
      material: { id: version, name: '변기' },
      viewIndex: 0,
      view: { anchor: { x: 0.5, y: 0.95 } },
      roomPlacement: {
        face: 'floor',
        u: 0.5,
        v: 0.3,
        scale: 1,
        widthMm: 370,
        heightMm: 660,
        imageAspect: 1,
        contentBounds: { left: 0, top: 0, right: 1, bottom: 1 },
        ...against,
      },
    });
  const make = (against: object, wallFeatures: unknown[]) =>
    cost({ wallFeatures, fixtures: [fixture(against)] } as unknown as Partial<Scene>);
  const plain = await make({}, []);
  const marked = await make({ againstLedge: true }, [ledge]);
  expect(marked.scene.fixtures[0].roomPlacement!.againstLedge).toBe(true);
  expect(marked.scene.wallFeatures).toHaveLength(1);
  expect(marked.costs).toEqual(plain.costs);
  console.log(JSON.stringify(marked.costs));
}, 60000);
