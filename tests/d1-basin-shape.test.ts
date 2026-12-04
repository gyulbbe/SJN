import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import sharp from 'sharp';
import { startMiniflare } from './helpers/miniflare';
import { handleD1Request } from '../src/lib/d1';
import type { D1Bindings } from '../src/lib/d1/types';
import type { MaterialInput, MaterialVersion } from '../src/lib/types';
import { BASIN_SHAPE_CHOICES } from '../src/lib/direction-photo/basin-shape-names';
import { allD1Migrations, applyD1Migrations } from './helpers/d1-migrations';
import { meterD1 } from './helpers/d1-meter';

/**
 * A basin's guide shape saved with the material (item 11, 2026-12-04, docs/basin-side-20261204.md 6절):
 * a new optional field of the version's payload, so no migration. It goes and comes back as saved; a
 * material without it (all saved before) stays without; another kind cannot keep one; and it costs no
 * extra query or written row (d1-query-budget).
 */
let mf: Miniflare;
let env: D1Bindings;
let png: Uint8Array<ArrayBuffer>;
const admin = { id: crypto.randomUUID(), isAdmin: true };
const stamp = '2026-12-04T00:00:00.000Z';
const call = (body: unknown, db = env) =>
  handleD1Request(
    'materials',
    new Request('https://sjn.test/api/d1/materials', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
    db,
    admin,
  );
async function upload() {
  const id = crypto.randomUUID();
  const data = new FormData();
  data.set('metadata', JSON.stringify({ id, name: 'p.png', kind: 'product' }));
  data.set('file', new Blob([png], { type: 'image/png' }), 'p.png');
  const response = await handleD1Request(
    'assets',
    new Request('https://sjn.test/api/d1/assets', { method: 'POST', body: data }),
    env,
    admin,
  );
  expect(response.status).toBe(200);
  return id;
}
async function basin(extra: Partial<MaterialInput> = {}): Promise<MaterialInput> {
  return {
    name: '모양 세면대',
    brand: '',
    code: '',
    category: 'basin',
    scope: 'shared',
    description: '',
    color: '',
    finish: '',
    widthMm: 560,
    heightMm: 370,
    depthMm: 460,
    usage: 'both',
    installation: 'wall',
    textureAssetIds: [],
    views: [{ assetId: await upload(), direction: '정면', anchor: { x: 0.5, y: 0.5 } }],
    defaultGroutWidth: 2,
    defaultGroutColor: '#ffffff',
    defaultPattern: 'grid',
    catalog: { colorIds: [], compositionIds: [], finishIds: [] },
    ...extra,
  };
}
const read = async (id: string) =>
  (await (await call({ operation: 'getVersion', id })).json()) as MaterialVersion;
const stored = async (id: string) =>
  JSON.parse(
    (await env.DB.prepare('SELECT payload_json FROM d1_material_versions WHERE id=?')
      .bind(id)
      .first<{ payload_json: string }>())!.payload_json,
  ) as Record<string, unknown>;

beforeAll(async () => {
  mf = await startMiniflare(
    convertV4MiniflareOptions({
      modules: true,
      script: 'export default {fetch(){return new Response("local test")}};',
      compatibilityDate: '2026-09-07',
      d1Databases: { DB: 'basin-shape-test' },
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
    .bind(admin.id, '모양 시험 관리자', admin.id + '@example.test', 1, stamp, stamp)
    .run();
  await env.DB.prepare('INSERT INTO admin_roles(user_id) VALUES(?)').bind(admin.id).run();
  png = new Uint8Array(
    await sharp({ create: { width: 8, height: 8, channels: 3, background: '#d0d4d8' } })
      .png()
      .toBuffer(),
  );
}, 30000);
afterAll(async () => {
  await mf?.dispose();
});

describe("a basin's guide shape in D1", { timeout: 60000 }, () => {
  it('goes and comes back as saved, for each of the 27 choices, and a new version keeps or changes it', async () => {
    for (const shape of BASIN_SHAPE_CHOICES) {
      const response = await call({ operation: 'create', input: await basin({ basinShape: shape }) });
      expect(response.status).toBe(200);
      const saved = (await response.json()) as MaterialVersion;
      expect((await read(saved.id)).basinShape).toBe(shape);
    }
    const first = (await (
      await call({ operation: 'create', input: await basin({ basinShape: 'semi-skirt-round' }) })
    ).json()) as MaterialVersion;
    const { id, materialId, version, createdAt, ...input } = await read(first.id);
    void version;
    void createdAt;
    const again = (await (
      await call({ operation: 'update', id: materialId, expectedVersionId: id, input })
    ).json()) as MaterialVersion;
    expect((await read(again.id)).basinShape).toBe('semi-skirt-round');
    const changed = (await (
      await call({
        operation: 'update',
        id: materialId,
        expectedVersionId: again.id,
        input: { ...input, basinShape: 'pedestal-rectangular' },
      })
    ).json()) as MaterialVersion;
    expect((await read(changed.id)).basinShape).toBe('pedestal-rectangular');
  });

  it('leaves a material saved without one (every one before 2026-12-04) without one', async () => {
    const saved = (await (
      await call({ operation: 'create', input: await basin() })
    ).json()) as MaterialVersion;
    expect('basinShape' in (await stored(saved.id))).toBe(false);
    const { id, materialId, version, createdAt, ...input } = await read(saved.id);
    void version;
    void createdAt;
    expect('basinShape' in input).toBe(false);
    const again = (await (
      await call({ operation: 'update', id: materialId, expectedVersionId: id, input })
    ).json()) as MaterialVersion;
    const after = await stored(again.id);
    expect('basinShape' in after).toBe(false);
    expect(after.views).toEqual((await stored(saved.id)).views);
  });

  it('refuses a shape on another kind and a name it does not know', async () => {
    const toilet = await basin({ category: 'toilet', basinShape: 'vessel-rect' });
    expect((await call({ operation: 'create', input: toilet })).status).toBe(400);
    const unknown = { ...(await basin()), basinShape: 'vessel-triangle' };
    expect((await call({ operation: 'create', input: unknown })).status).toBe(400);
  });

  it('costs the same queries and written rows with or without a shape (d1-query-budget)', async () => {
    const cost = async (input: MaterialInput) => {
      const meter = meterD1(env.DB);
      const response = await call({ operation: 'create', input }, { ...env, DB: meter.db } as D1Bindings);
      expect(response.status).toBe(200);
      const save = meter.summary();
      meter.reset();
      const { id } = (await response.json()) as MaterialVersion;
      await call({ operation: 'getVersion', id }, { ...env, DB: meter.db } as D1Bindings);
      return { save, read: meter.summary() };
    };
    const without = await cost(await basin());
    const shaped = await cost(await basin({ basinShape: 'column-round' }));
    console.log(
      `basin save: queries ${shaped.save.queries}, read ${shaped.save.rowsRead}, written ${shaped.save.rowsWritten}; ` +
        `open: queries ${shaped.read.queries}, read ${shaped.read.rowsRead}`,
    );
    expect(shaped.save.queries).toBe(without.save.queries);
    expect(shaped.save.rowsWritten).toBe(without.save.rowsWritten);
    expect(shaped.read.queries).toBe(without.read.queries);
    expect(shaped.read.rowsRead).toBe(without.read.rowsRead);
  });
});
