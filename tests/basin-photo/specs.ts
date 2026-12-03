/**
 * Backlog item 7 (the AI draws a basin as another shape or thing), step 65: scenes with the two LAUCHE
 * basins registered on the local dev server from the 2026-11-06 Hwashin site photos (register.mjs,
 * 정면 only) and registered catalogue toilets, at the places of the earlier registered-product scenes
 * (tests/fixture-haze/specs.ts `reg`·`gloss`·`new`):
 * - 탑볼스탠드 Z01L on the floor by the left wall (u 0.1, v 0.5): the angled stand drawn as a round
 *   column (`r-streaks-0`, photo-shape 11-21).
 * - 위니 LL-802 hung on the left wall (u 0.4, v 0.62): drawn as a towel (`n-waves-90-777001`, 11-16) or,
 *   seen from the front, as metal (11-20, 6 of 35).
 * The streaks and waves wall tiles of those scenes are not in this checkout's catalogue caches (fetching
 * them was not asked for), so the walls are the cached registered tiles of the side-tile scenes. Toilets
 * stand at the back (u 0.72, v 0.2). Chosen with SIDE_TILE_SPECS=basin.
 */
import type { SceneSpec } from '../export-photoreal/scene-builder';
import { TILES, TOILETS } from '../side-tile-ai/needed.mjs';

/** Registered on the local dev server on 2026-12-03 (register.mjs). */
export const BASINS = {
  z01l: '01dd890b-8fd6-405f-839f-c546ab32ba84', // 시험용 탑볼스탠드 Z01L 세면대 (화신 사진), floor
  ll802: '266e3bab-431e-4f34-9172-900e28c16f9a', // 시험용 위니 LL-802 세면대 (화신 사진), wall
};
const LC3500 = 'cc37e1a1-'; // LAUCHE 플로 원피스 LC-3500 (photo-colour catalogue)
const ROOM = { widthMm: 2400, depthMm: 2400, heightMm: 2400 };
const z01l = { id: 'photo-basin', materialId: BASINS.z01l, face: 'floor' as const, u: 0.1, v: 0.5 };
const ll802 = { id: 'photo-basin', materialId: BASINS.ll802, face: 'left' as const, u: 0.4, v: 0.62 };
const DRAFTS = [
  { id: 'z-white', wall: TILES.white, floor: TILES.stoneFloor, basin: z01l, toilet: TOILETS.hsc606 },
  { id: 'z-olive', wall: TILES.olive, floor: TILES.greyFloor, basin: z01l, toilet: TOILETS.lc3100j },
  { id: 'l-white', wall: TILES.white, floor: TILES.greyFloor, basin: ll802, toilet: LC3500 },
  { id: 'l-beige', wall: TILES.beige, floor: TILES.stoneFloor, basin: ll802, toilet: TOILETS.lc2200 },
];
export const AZIMUTHS = [0, 90];

export function basinPhotoSpecs(materialIds: readonly string[]): SceneSpec[] {
  const one = (prefix: string) => {
    const found = materialIds.filter((id) => id.startsWith(prefix));
    if (found.length !== 1) throw new Error(`material ${prefix}: ${found.length} matches`);
    return found[0];
  };
  return DRAFTS.flatMap((d) =>
    AZIMUTHS.map((azimuth) => ({
      id: `${d.id}-${azimuth}`,
      label: `basin-photo ${d.id} ${azimuth}°`,
      room: ROOM,
      wall: one(d.wall),
      floor: one(d.floor),
      products: [
        { ...d.basin, materialId: one(d.basin.materialId) },
        { id: 'photo-toilet', materialId: one(d.toilet), face: 'floor' as const, u: 0.72, v: 0.2 },
      ],
      azimuth,
    })),
  );
}
