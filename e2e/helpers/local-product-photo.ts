import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * A product photo registered in the local development catalog (`npm run dev`, the store under
 * .wrangler/development), for e2e cases that should use a real registered picture rather than a drawn
 * one (user rule: test with registered material photos). Read only: the store's sqlite files are
 * copied to test-results first and the copies are read. Undefined when this machine has no such
 * product (the case is then skipped).
 */
export type LocalProductPhoto = {
  png: Buffer;
  widthMm: number;
  heightMm: number;
  depthMm: number;
  anchor: { x: number; y: number };
};
const STORE = '.wrangler/development/v3';

function copyStore(file: string, to: string) {
  copyFileSync(file, to);
  for (const end of ['-wal', '-shm']) if (existsSync(file + end)) copyFileSync(file + end, to + end);
}
function only(dir: string) {
  const files = readdirSync(dir).filter((f) => f.endsWith('.sqlite') && f !== 'metadata.sqlite');
  return files.length === 1 ? join(dir, files[0]) : undefined;
}

export async function localProductPhoto(
  name: string,
  direction: string,
): Promise<LocalProductPhoto | undefined> {
  const d1Dir = join(STORE, 'd1', 'miniflare-D1DatabaseObject'),
    r2Dir = join(STORE, 'r2', 'miniflare-R2BucketObject'),
    blobs = join(STORE, 'r2', 'sjn-development-assets', 'blobs');
  if (![d1Dir, r2Dir, blobs].every(existsSync)) return undefined;
  const d1File = only(d1Dir),
    r2File = only(r2Dir);
  if (!d1File || !r2File) return undefined;
  const copies = 'test-results/local-product-photo';
  mkdirSync(copies, { recursive: true });
  copyStore(d1File, join(copies, 'd1.sqlite'));
  copyStore(r2File, join(copies, 'r2.sqlite'));
  const { DatabaseSync } = await import('node:sqlite');
  const d1 = new DatabaseSync(join(copies, 'd1.sqlite'));
  const r2 = new DatabaseSync(join(copies, 'r2.sqlite'));
  try {
    const rows = d1
      .prepare(
        'SELECT v.payload_json AS p FROM d1_materials m JOIN d1_material_versions v ON v.id = m.current_version_id',
      )
      .all() as { p: string }[];
    for (const { p } of rows) {
      const material = JSON.parse(p);
      if (material.name !== name) continue;
      const view = material.views?.find((v: { direction: string }) => v.direction === direction);
      if (!view) continue;
      const asset = d1.prepare('SELECT object_key FROM d1_assets WHERE id = ?').get(view.assetId) as
        { object_key: string } | undefined;
      const object =
        asset &&
        (r2.prepare('SELECT blob_id FROM _mf_objects WHERE key = ?').get(asset.object_key) as
          { blob_id: string } | undefined);
      const file = object && join(blobs, object.blob_id);
      if (!file || !existsSync(file)) continue;
      return {
        png: readFileSync(file),
        widthMm: material.widthMm,
        heightMm: material.heightMm,
        depthMm: material.depthMm,
        anchor: view.anchor,
      };
    }
    return undefined;
  } finally {
    d1.close();
    r2.close();
  }
}
