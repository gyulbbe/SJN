import sharp from 'sharp';
import type { AuthenticatedApp } from './authenticated-app';
import type { LocalProductPhoto } from './local-product-photo';

/**
 * Registers a product with one photo in the e2e app's own store (never the development or remote
 * store): a shared catalog material, its asset and the photo in the test bucket.
 */
export async function seedProduct(
  app: AuthenticatedApp,
  product: LocalProductPhoto & { name: string; category: string; direction: string },
) {
  const png = await sharp(product.png).png().toBuffer();
  const size = await sharp(png).metadata();
  const owner = app.actor.id;
  const assetId = crypto.randomUUID(),
    materialId = crypto.randomUUID(),
    versionId = crypto.randomUUID();
  const key = `assets/${owner}/${assetId}/1`;
  const created = '2026-12-01T00:00:00.000Z';
  await app.env.ASSET_BUCKET.put(key, png, { httpMetadata: { contentType: 'image/png' } });
  await app.env.DB.batch([
    app.env.DB.prepare(
      'INSERT INTO d1_assets(id,owner_id,object_key,metadata_json,content_hash,created_at) VALUES(?,?,?,?,?,?)',
    ).bind(
      assetId,
      owner,
      key,
      JSON.stringify({
        id: assetId,
        ownerId: owner,
        name: 'product.png',
        kind: 'product',
        mime: 'image/png',
        width: size.width,
        height: size.height,
        size: png.length,
        createdAt: created,
      }),
      'hash-' + assetId,
      created,
    ),
    app.env.DB.prepare(
      "INSERT INTO d1_materials(id,owner_id,scope,current_version_id,created_at,updated_at,purpose) VALUES(?,?,'shared',?,?,?,'catalog')",
    ).bind(materialId, owner, versionId, created, created),
    app.env.DB.prepare(
      'INSERT INTO d1_material_versions(id,material_id,version,payload_json,category,view_count,created_at) VALUES(?,?,1,?,?,?,?)',
    ).bind(
      versionId,
      materialId,
      JSON.stringify({
        id: versionId,
        materialId,
        version: 1,
        name: product.name,
        brand: '',
        code: '',
        category: product.category,
        scope: 'shared',
        description: '',
        color: '',
        finish: '',
        widthMm: product.widthMm,
        heightMm: product.heightMm,
        depthMm: product.depthMm,
        usage: 'both',
        installation: 'floor',
        textureAssetIds: [],
        views: [{ assetId, direction: product.direction, anchor: product.anchor }],
        defaultGroutWidth: 2,
        defaultGroutColor: '#d5d1c9',
        defaultPattern: 'grid',
        createdAt: created,
      }),
      product.category,
      1,
      created,
    ),
    app.env.DB.prepare('INSERT INTO d1_material_assets(version_id,asset_id) VALUES(?,?)').bind(
      versionId,
      assetId,
    ),
  ]);
}
