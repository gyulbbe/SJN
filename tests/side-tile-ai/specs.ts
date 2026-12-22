/**
 * The side-tile AI trial's scenes: tests/fixture-haze/specs.ts `gloss` (the registered glossy tiles of the
 * user's note "정면하고 옆면이 너무 다르게 보여") with the same room, walls, floors, toilets, places and
 * sides, but without their basins (registered only on a local dev server, not in the public catalogue).
 */
import type { SceneSpec } from '../export-photoreal/scene-builder';
import { TILES, TOILETS } from './needed.mjs';
import { basinPhotoSpecs } from '../basin-photo/specs';
import { bandSpecs } from '../basin-band/specs';
import { groutSpecs } from '../grout-colour/specs';
import {
  DRAFTS_150,
  DRAFTS_152,
  DRAFTS_155,
  DRAFTS_156,
  DRAFTS_158,
  DRAFTS_159,
  DRAFTS_160,
  DRAFTS_162,
  DRAFTS_166,
  DRAFTS_168,
  DRAFTS_170,
  DRAFTS_171,
  DRAFTS_173,
  DRAFTS_176,
  DRAFTS_177,
  DRAFTS_177B,
  DRAFTS_181,
  hoseSpecs,
} from '../hose-3d/specs';

const ROOM = { widthMm: 2400, depthMm: 2400, heightMm: 2400 };
const toilet = (prefix: string) => ({ id: 'photo-toilet', prefix, face: 'floor' as const, u: 0.72, v: 0.2 });
const DRAFTS = [
  { id: 'olive', wall: TILES.olive, floor: TILES.greyFloor, toilet: TOILETS.lc3200, azimuths: [0, 90] },
  { id: 'black', wall: TILES.black, floor: TILES.stoneFloor, toilet: TOILETS.lc2200, azimuths: [0] },
  { id: 'beige', wall: TILES.beige, floor: TILES.greyFloor, toilet: TOILETS.lc3100j, azimuths: [90] },
  { id: 'white', wall: TILES.white, floor: TILES.stoneFloor, toilet: TOILETS.hsc606, azimuths: [0] },
];

export function trialSpecs(materialIds: readonly string[]): SceneSpec[] {
  const one = (prefix: string) => {
    const found = materialIds.filter((id) => id.startsWith(prefix));
    if (found.length !== 1) throw new Error(`material ${prefix}: ${found.length} matches`);
    return found[0];
  };
  return DRAFTS.flatMap((d) =>
    d.azimuths.map((azimuth) => {
      const t = toilet(d.toilet);
      return {
        id: `${d.id}-${azimuth}`,
        label: `side-tile ${d.id} ${azimuth}°`,
        room: ROOM,
        wall: one(d.wall),
        floor: one(d.floor),
        products: [{ id: t.id, materialId: one(t.prefix), face: t.face, u: t.u, v: t.v }],
        azimuth,
      };
    }),
  );
}

/**
 * Backlog item 6 (light streaks and shadows the AI draws over big fixtures): a 3000 × 2400 room with the
 * export-photoreal `large` scene's bath (the app's standard model, 1500 × 560 × 750 mm, on the back wall)
 * and a registered toilet, under the same registered tiles. The bath is a standard model because the
 * public catalogue has no registered bath with direction photos (only "욕조 test", one top photo,
 * 2026-11-21): reference scenes, as the user ruled for standard-model scenes on 2026-11-17.
 * Chosen with SIDE_TILE_SPECS=big.
 */
const BIG_ROOM = { widthMm: 3000, depthMm: 2400, heightMm: 2400 };
const BATH = {
  id: 'bath',
  kind: 'bath',
  face: 'floor' as const,
  u: 0.27,
  v: 0.17,
  widthMm: 1500,
  heightMm: 560,
  depthMm: 750,
};
const BIG = [
  { id: 'olive', wall: TILES.olive, floor: TILES.greyFloor, toilet: TOILETS.lc3200, azimuths: [0, 90] },
  { id: 'black', wall: TILES.black, floor: TILES.stoneFloor, toilet: TOILETS.lc2200, azimuths: [0] },
  { id: 'beige', wall: TILES.beige, floor: TILES.greyFloor, toilet: TOILETS.lc3100j, azimuths: [0] },
  { id: 'white', wall: TILES.white, floor: TILES.stoneFloor, toilet: TOILETS.hsc606, azimuths: [0, 90] },
];
export function bigFixtureSpecs(materialIds: readonly string[]): SceneSpec[] {
  const one = (prefix: string) => {
    const found = materialIds.filter((id) => id.startsWith(prefix));
    if (found.length !== 1) throw new Error(`material ${prefix}: ${found.length} matches`);
    return found[0];
  };
  return BIG.flatMap((d) =>
    d.azimuths.map((azimuth) => ({
      id: `bath-${d.id}-${azimuth}`,
      label: `big fixture ${d.id} ${azimuth}°`,
      room: BIG_ROOM,
      wall: one(d.wall),
      floor: one(d.floor),
      standard: [BATH],
      products: [{ id: 'photo-toilet', materialId: one(d.toilet), face: 'floor' as const, u: 0.85, v: 0.2 }],
      azimuth,
    })),
  );
}
/**
 * Backlog item 9 (photo products that are not ceramic): the public catalogue's only one, the shower set
 * 라우치 미스틱 3037N (record: white, matte), on the back wall of the side-tile room beside a registered
 * toilet, on the white and the beige tiles; and the cat toilet (고양이 변기) whose right photo averages
 * #a19fa0, seen from the front and the right. Drawn from tests/photo-colour/catalog.mjs (SIDE_TILE_CATALOG).
 * Chosen with SIDE_TILE_SPECS=photo.
 */
export const SHOWER = 'f2295473-1cde-4b90-94f7-12692cce1dea';
export const CAT_TOILET = '10681306-e34b-4bf5-af3d-9ea66d08265e';
export function photoColourSpecs(materialIds: readonly string[]): SceneSpec[] {
  const one = (prefix: string) => {
    const found = materialIds.filter((id) => id.startsWith(prefix));
    if (found.length !== 1) throw new Error(`material ${prefix}: ${found.length} matches`);
    return found[0];
  };
  const shower = (wall: string, floor: string, id: string) => ({
    id: `shower-${id}-0`,
    label: `photo colour shower ${id}`,
    room: ROOM,
    wall: one(wall),
    floor: one(floor),
    products: [
      { id: 'photo-shower', materialId: one(SHOWER), face: 'back' as const, u: 0.3, v: 0.45 },
      { id: 'photo-toilet', materialId: one(TOILETS.lc3200), face: 'floor' as const, u: 0.72, v: 0.2 },
    ],
    azimuth: 0,
  });
  return [
    shower(TILES.white, TILES.stoneFloor, 'white'),
    shower(TILES.beige, TILES.greyFloor, 'beige'),
    ...[0, 90].map((azimuth) => ({
      id: `cat-white-${azimuth}`,
      label: `photo colour cat toilet ${azimuth}°`,
      room: ROOM,
      wall: one(TILES.white),
      floor: one(TILES.stoneFloor),
      products: [{ id: 'photo-toilet', materialId: one(CAT_TOILET), face: 'floor' as const, u: 0.5, v: 0.2 }],
      azimuth,
    })),
  ];
}
/**
 * Backlog item 10, step 46 (the cut-out rescue's final check): scenes not used to set CUT_RESCUE, each a
 * different layout from those that were: the big room's side view with the beige tiles and the toilet
 * (LC-3100J) moved next to the bath; a two-piece toilet's white tank (LC-2200) on the white wall, left of
 * centre; and the standard thin wall-hung basin (item 7) on the left wall nearer the front, white tiles.
 * Chosen with SIDE_TILE_SPECS=held.
 */
const THIN_BASIN = {
  id: 'basin',
  kind: 'basin',
  face: 'left' as const,
  u: 0.3,
  v: 0.62,
  widthMm: 600,
  heightMm: 150,
  depthMm: 450,
  baseHeightMm: 780,
  extra: { basinVariant: 'wall', basinShape: 'rectangular' },
};
export function heldOutSpecs(materialIds: readonly string[]): SceneSpec[] {
  const one = (prefix: string) => {
    const found = materialIds.filter((id) => id.startsWith(prefix));
    if (found.length !== 1) throw new Error(`material ${prefix}: ${found.length} matches`);
    return found[0];
  };
  return [
    {
      id: 'side-beige-90',
      label: 'held-out side toilet next to the bath, beige, 90°',
      room: BIG_ROOM,
      wall: one(TILES.beige),
      floor: one(TILES.greyFloor),
      standard: [BATH],
      products: [
        { id: 'photo-toilet', materialId: one(TOILETS.lc3100j), face: 'floor' as const, u: 0.6, v: 0.2 },
      ],
      azimuth: 90,
    },
    {
      id: 'tank-white-0',
      label: 'held-out two-piece white tank on the white wall, 0°',
      room: ROOM,
      wall: one(TILES.white),
      floor: one(TILES.stoneFloor),
      products: [
        { id: 'photo-toilet', materialId: one(TOILETS.lc2200), face: 'floor' as const, u: 0.35, v: 0.2 },
      ],
      azimuth: 0,
    },
    {
      id: 'thin-white-0',
      label: 'held-out thin wall-hung basin, white, nearer the front, 0°',
      room: ROOM,
      wall: one(TILES.white),
      floor: one(TILES.stoneFloor),
      standard: [THIN_BASIN],
      azimuth: 0,
    },
  ];
}
/**
 * Open issue 9-b, step 123 (docs/recheck-20261205.md 6절): the 11-14 dark-wall case (x-charcoal 777001,
 * a bright piece beside the tap and a thin line on the basin top) drawn again in this checkout. Its
 * charcoal matte tile is not in this checkout's catalogue cache and nothing is fetched, so the wall is the
 * cached black tile (glossy); a standard wall-hung basin on the back wall and a standard toilet, as the
 * 11-14 scenes' standard models. Chosen with SIDE_TILE_SPECS=charcoal.
 */
export function charcoalSpecs(materialIds: readonly string[]): SceneSpec[] {
  const one = (prefix: string) => {
    const found = materialIds.filter((id) => id.startsWith(prefix));
    if (found.length !== 1) throw new Error(`material ${prefix}: ${found.length} matches`);
    return found[0];
  };
  return [
    {
      id: 'charcoal-0',
      label: 'dark wall, standard basin and toilet, 0° (9-b)',
      room: ROOM,
      wall: one(TILES.black),
      floor: one(TILES.stoneFloor),
      standard: [
        {
          id: 'basin',
          kind: 'basin',
          face: 'back',
          u: 0.3,
          v: 0.62,
          widthMm: 520,
          heightMm: 380,
          depthMm: 420,
          baseHeightMm: 780,
          extra: { basinVariant: 'wall' },
        },
        {
          id: 'toilet',
          kind: 'toilet',
          face: 'floor',
          u: 0.72,
          v: 0.2,
          widthMm: 400,
          heightMm: 750,
          depthMm: 680,
        },
      ],
      azimuth: 0,
    },
  ];
}
/** The scene set the trial tools draw: SIDE_TILE_SPECS=hose (step 146, tests/hose-3d/specs.ts), hose2 (step 150), hose3 (step 152), hose4 (step 155), hose5 (step 156), hose6 (step 158), hose7 (step 159), hose8 (step 160), hose9 (step 162), hose11 (step 166), hose12 (step 168), hose13 (step 170), hose14 (step 171), hose15 (step 173), hose16 (step 176), hose17, hose18 (step 177), hose19 (step 181), band (step 179, tests/basin-band/specs.ts), grout (step 183, tests/grout-colour/specs.ts), big (item 6), photo (item 9), held (item 10), basin (item 7, tests/basin-photo/specs.ts), else the side-tile scenes. */
export const sceneSpecs = (materialIds: readonly string[]) =>
  process.env.SIDE_TILE_SPECS === 'grout'
    ? groutSpecs(materialIds)
    : process.env.SIDE_TILE_SPECS === 'hose'
      ? hoseSpecs(materialIds)
      : process.env.SIDE_TILE_SPECS === 'hose2'
        ? hoseSpecs(materialIds, DRAFTS_150)
        : process.env.SIDE_TILE_SPECS === 'hose3'
          ? hoseSpecs(materialIds, DRAFTS_152)
          : process.env.SIDE_TILE_SPECS === 'hose4'
            ? hoseSpecs(materialIds, DRAFTS_155)
            : process.env.SIDE_TILE_SPECS === 'hose5'
              ? hoseSpecs(materialIds, DRAFTS_156)
              : process.env.SIDE_TILE_SPECS === 'hose6'
                ? hoseSpecs(materialIds, DRAFTS_158)
                : process.env.SIDE_TILE_SPECS === 'hose7'
                  ? hoseSpecs(materialIds, DRAFTS_159)
                  : process.env.SIDE_TILE_SPECS === 'hose8'
                    ? hoseSpecs(materialIds, DRAFTS_160)
                    : process.env.SIDE_TILE_SPECS === 'hose9'
                      ? hoseSpecs(materialIds, DRAFTS_162)
                      : process.env.SIDE_TILE_SPECS === 'hose11'
                        ? hoseSpecs(materialIds, DRAFTS_166)
                        : process.env.SIDE_TILE_SPECS === 'hose12'
                          ? hoseSpecs(materialIds, DRAFTS_168)
                          : process.env.SIDE_TILE_SPECS === 'hose13'
                            ? hoseSpecs(materialIds, DRAFTS_170)
                            : process.env.SIDE_TILE_SPECS === 'hose14'
                              ? hoseSpecs(materialIds, DRAFTS_171)
                              : process.env.SIDE_TILE_SPECS === 'hose15'
                                ? hoseSpecs(materialIds, DRAFTS_173)
                                : process.env.SIDE_TILE_SPECS === 'hose16'
                                  ? hoseSpecs(materialIds, DRAFTS_176)
                                  : process.env.SIDE_TILE_SPECS === 'hose17'
                                    ? hoseSpecs(materialIds, DRAFTS_177)
                                    : process.env.SIDE_TILE_SPECS === 'hose18'
                                      ? hoseSpecs(materialIds, DRAFTS_177B)
                                      : process.env.SIDE_TILE_SPECS === 'hose19'
                                        ? hoseSpecs(materialIds, DRAFTS_181)
                                        : process.env.SIDE_TILE_SPECS === 'band'
                                          ? bandSpecs(materialIds)
                                          : process.env.SIDE_TILE_SPECS === 'charcoal'
                                            ? charcoalSpecs(materialIds)
                                            : process.env.SIDE_TILE_SPECS === 'big'
                                              ? bigFixtureSpecs(materialIds)
                                              : process.env.SIDE_TILE_SPECS === 'photo'
                                                ? photoColourSpecs(materialIds)
                                                : process.env.SIDE_TILE_SPECS === 'held'
                                                  ? heldOutSpecs(materialIds)
                                                  : process.env.SIDE_TILE_SPECS === 'basin'
                                                    ? basinPhotoSpecs(materialIds)
                                                    : trialSpecs(materialIds);
