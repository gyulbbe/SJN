/** Step 188: rooms without a region or walls of different tiles keep their request to the letter. Usage: … same-requests.ts <answers.json> */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { buildFluxPrompt, hasMixedWalls } from '../../src/lib/ai-export/prompt';
let same = 0,
  mixed = 0,
  other = 0;
const roots = [
  ...new Set(
    (JSON.parse(readFileSync(process.argv[3], 'utf8')) as [string, string][]).map(([t, id]) =>
      join(t, 'scenes', id.replace(/-\d+$/, '')),
    ),
  ),
];
for (const d of roots) {
  const f = join(d, 'grounding.json');
  if (!existsSync(f)) continue;
  const g = JSON.parse(readFileSync(f, 'utf8'));
  if (hasMixedWalls(g.scene)) {
    mixed++;
    continue;
  }
  for (const regionText of ['P1', 'P3'] as const)
    for (const azimuth of [0, 90, -90, 180])
      if (buildFluxPrompt(g.scene, { regionText, azimuth }) === buildFluxPrompt(g.scene)) same++;
      else other++;
}
console.log({ scenes: roots.length, same, other, mixed });
