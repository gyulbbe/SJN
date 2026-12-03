// Backlog item 7, step 65: the trial's catalogue cache. Starts from this checkout's photo-colour cache
// (its registered toilets and the side-tile tiles, no new public request) and adds the two basins
// registered on the LOCAL dev server (register.mjs) through catalog-sync.mjs against
// http://127.0.0.1:3000 only (GET /api/catalog/placement and the list images of those two).
//   node tests/basin-photo/catalog.mjs
// Output: test-results/basin-photo/catalog/{catalog.json,images/,requests.jsonl}
import { cpSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { syncCatalog } from '../side-tile-ai/catalog-sync.mjs';

export const BASIN_CATALOG = join(ROOT, 'test-results', 'basin-photo', 'catalog');
const FROM = join(ROOT, 'test-results', 'photo-colour-20261126', 'catalog');
const BASINS = ['01dd890b-8fd6-405f-839f-c546ab32ba84', '266e3bab-431e-4f34-9172-900e28c16f9a'];

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!existsSync(join(BASIN_CATALOG, 'catalog.json'))) cpSync(FROM, BASIN_CATALOG, { recursive: true });
  const cached = (
    await import(pathToFileURL(join(BASIN_CATALOG, 'catalog.json')).href, { with: { type: 'json' } })
  ).default.placements.map((p) => p.materialId);
  const { requests, placements } = await syncCatalog({
    base: 'http://127.0.0.1:3000',
    dir: BASIN_CATALOG,
    ids: [...cached, ...BASINS],
    fetchImpl: fetch,
  });
  console.log(`${placements.length} records, ${requests} requests (local dev server)`);
}
