/**
 * Once (step 85): copies step 84's 14 Cloudflare rows (round basin-side) from the export-photoreal
 * ledger to item 11's own ledger and marks the originals (ledger.ts). The export-photoreal ledger is
 * copied beside itself first; no row is deleted. Running it again changes nothing.
 *
 *   EXPORT_PHOTOREAL_ROOT=C:/dev/SJN-dev node tests/run-browser-test.mjs tests/basin-side/move-ledger.ts
 */
import { appendFileSync, copyFileSync, existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { ledgerRows } from '../export-photoreal/ai';
import { BASIN_SIDE_LEDGER, LEDGER } from '../export-photoreal/paths.mjs';
import { moveRound } from './ledger';

const rows = ledgerRows(LEDGER as string);
const { kept, moved } = moveRound(rows, 'basin-side');
if (!moved.length) console.log('nothing to move');
else {
  const backup = `${LEDGER}.before-step-85`;
  if (!existsSync(backup)) copyFileSync(LEDGER as string, backup);
  mkdirSync(dirname(BASIN_SIDE_LEDGER as string), { recursive: true });
  appendFileSync(BASIN_SIDE_LEDGER as string, moved.map((row) => JSON.stringify(row) + '\n').join(''));
  writeFileSync(LEDGER as string, kept.map((row) => JSON.stringify(row) + '\n').join(''));
  console.log(`moved ${moved.length} rows; ${rows.length} rows kept in the export-photoreal ledger`);
}
