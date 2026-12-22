// Step 183 (docs/grout-colour-20261223.md 1.4): the catalogue cache of the new tree's scenes: the basin-photo
// cache (copied) and the registered tiles below, whose pattern or grout differs in colour. One GET of the public
// placement route for what is missing, one per image (tests/side-tile-ai/catalog-sync.mjs).
//   node tests/grout-colour/catalog.mjs [--offline]
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT } from '../side-tile-ai/paths.mjs';
import { syncCatalog } from '../side-tile-ai/catalog-sync.mjs';
import { COLOURED } from './tiles.mjs';

const dir = join(ROOT, 'test-results', 'grout-colour', 'catalog');
const have = JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8')).placements.map((p) => p.materialId);
const offline = process.argv.includes('--offline');
const { requests, placements } = await syncCatalog({
  base: 'https://sjn.gyulbbe.workers.dev',
  dir,
  ids: [...new Set([...have, ...Object.values(COLOURED)])],
  fetchImpl: offline
    ? async (url) => {
        throw new Error(`--offline: the cache lacks something (${url})`);
      }
    : fetch,
});
console.log(`${placements.length} materials, ${requests} requests`);
