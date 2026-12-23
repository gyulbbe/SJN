/**
 * Puts a scene's registered products and tiles into the e2e app's own empty store (never the development
 * or remote one): from the catalogue copies under test-results and from the local development store
 * (read only, from copies of its files). Nothing is downloaded.
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import type { AuthenticatedApp } from '../../e2e/helpers/authenticated-app';
import type { MaterialVersion } from '../../src/lib/types';
import { PRODUCTS, TILES, type ProductKey, type TileKey } from './scenes';

type Record_ = Omit<MaterialVersion, 'id' | 'scope' | 'createdAt'>;
export type Registered = { record: Record_; images: Record<string, Buffer> };
const CATALOGS = ['grout-colour', 'basin-photo'].map((d) => join('test-results', d, 'catalog'));

function fromCatalog(id: string): Registered {
  for (const dir of CATALOGS) {
    const all = JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8')).placements as (Record_ & {
      materialId: string;
    })[];
    const record = all.find((m) => m.materialId.startsWith(id));
    if (!record) continue;
    const files = readdirSync(join(dir, 'images'));
    const ids = [...record.textureAssetIds, ...record.views.map((v) => v.assetId)];
    return {
      record,
      images: Object.fromEntries(
        ids.map((a) => [
          a,
          readFileSync(
            join(
              dir,
              'images',
              files.find((f) => f.startsWith(a))!,
            ),
          ),
        ]),
      ),
    };
  }
  throw new Error(`no catalogue copy of ${id}`);
}

const STORE = '.wrangler/development/v3';
async function fromLocal(name: string): Promise<Registered> {
  const copies = `test-results/real-scenes/store-${process.pid}`;
  mkdirSync(copies, { recursive: true });
  const open = async (dir: string, as: string) => {
    const file = readdirSync(dir).find((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite')!;
    for (const end of ['', '-wal', '-shm'])
      if (existsSync(join(dir, file + end))) copyFileSync(join(dir, file + end), join(copies, as + end));
    const { DatabaseSync } = await import('node:sqlite');
    return new DatabaseSync(join(copies, as));
  };
  const d1 = await open(join(STORE, 'd1', 'miniflare-D1DatabaseObject'), 'd1.sqlite');
  const r2 = await open(join(STORE, 'r2', 'miniflare-R2BucketObject'), 'r2.sqlite');
  try {
    const rows = d1
      .prepare(
        'SELECT v.payload_json AS p FROM d1_materials m JOIN d1_material_versions v ON v.id = m.current_version_id',
      )
      .all() as { p: string }[];
    // Several share a name: the one with the most direction photos.
    const record = rows
      .map((r) => JSON.parse(r.p) as Record_)
      .filter((m) => m.name === name)
      .sort((a, b) => b.views.length - a.views.length)[0];
    if (!record) throw new Error(`no local product ${name}`);
    const images: Record<string, Buffer> = {};
    for (const { assetId } of record.views) {
      const asset = d1.prepare('SELECT object_key FROM d1_assets WHERE id = ?').get(assetId) as {
        object_key: string;
      };
      const object = r2.prepare('SELECT blob_id FROM _mf_objects WHERE key = ?').get(asset.object_key) as {
        blob_id: string;
      };
      images[assetId] = readFileSync(join(STORE, 'r2', 'sjn-development-assets', 'blobs', object.blob_id));
    }
    return { record, images };
  } finally {
    d1.close();
    r2.close();
  }
}
export function product(key: ProductKey): Promise<Registered> {
  const p = PRODUCTS[key];
  return 'catalog' in p ? Promise.resolve(fromCatalog(p.catalog)) : fromLocal(p.local);
}
export const tile = (key: TileKey) => fromCatalog(TILES[key]);

/** One shared catalogue material, as an administrator's registration leaves it. */
export async function register(app: AuthenticatedApp, { record, images }: Registered) {
  const created = new Date().toISOString();
  const owner = app.actor.id,
    materialId = record.materialId,
    versionId = crypto.randomUUID();
  const { DB, ASSET_BUCKET } = app.env;
  const isTile = record.category === 'tile';
  const statements = [];
  for (const [id, bytes] of Object.entries(images)) {
    const { width, height, format } = await sharp(bytes).metadata();
    const mime = `image/${format}`;
    const key = `assets/${owner}/${id}/1`;
    await ASSET_BUCKET.put(key, bytes, { httpMetadata: { contentType: mime } });
    statements.push(
      DB.prepare(
        'INSERT INTO d1_assets(id,owner_id,object_key,metadata_json,content_hash,created_at) VALUES(?,?,?,?,?,?)',
      ).bind(
        id,
        owner,
        key,
        JSON.stringify({
          id,
          ownerId: owner,
          name: `${id}.${format}`,
          kind: isTile ? 'texture' : 'product',
          mime,
          width,
          height,
          size: bytes.length,
          createdAt: created,
        }),
        'hash-' + id,
        created,
      ),
    );
  }
  const payload: Record<string, unknown> = { ...record, id: versionId, scope: 'shared', createdAt: created };
  for (const extra of ['versionId', 'images', 'coverAssetId', 'imageAssetIds', 'catalog'])
    delete payload[extra];
  payload.version = 1;
  statements.push(
    DB.prepare(
      "INSERT INTO d1_materials(id,owner_id,scope,current_version_id,created_at,updated_at,purpose) VALUES(?,?,'shared',?,?,?,'catalog')",
    ).bind(materialId, owner, versionId, created, created),
    DB.prepare(
      'INSERT INTO d1_material_versions(id,material_id,version,payload_json,category,view_count,created_at) VALUES(?,?,1,?,?,?,?)',
    ).bind(versionId, materialId, JSON.stringify(payload), record.category, record.views.length, created),
    ...Object.keys(images).map((id) =>
      DB.prepare('INSERT INTO d1_material_assets(version_id,asset_id) VALUES(?,?)').bind(versionId, id),
    ),
  );
  await DB.batch(statements);
  return record.name;
}
