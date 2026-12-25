// @vitest-environment node
import { describe, expect, it } from 'vitest';
import { DEFAULT_ROOM } from '../src/lib/room-geometry';
import { wallContactPlace, type WallSide } from '../src/lib/room-wall-contact';
import {
  CONTACT_CASES,
  contactFixture,
  contactMaterial,
  contactScene,
  shownCorners,
  SWAPPED_CASES,
} from './helpers/fixture-contact';

/**
 * A floor product stands at the same place in the first picture of a view as in every later one
 * (docs/first-frame-20261226.md): the AI's picture is a new viewer's first, its mask a later one.
 */
const VIEWS = [0, 90, 180, -90];
/** The photo that puts each wall behind the product (room-wall-contact.ts). */
const FACING: [WallSide, string][] = [
  ['left', '오른쪽'],
  ['back', '정면'],
  ['right', '왼쪽'],
];

describe('the first picture of a view', () => {
  for (const c of [...CONTACT_CASES, ...SWAPPED_CASES])
    for (const [wall, direction] of FACING) {
      const index = c.photos.findIndex((photo) => photo.direction === direction);
      if (index < 0) continue;
      for (const againstWall of [true, false])
        it(`${c.name}, ${wall}, ${againstWall ? 'against the wall' : 'free'}: as the second, and after any other view`, async () => {
          const material = contactMaterial(c);
          const fixture = contactFixture(c);
          const photo = c.photos[index],
            placement = fixture.roomPlacement!;
          fixture.viewIndex = index;
          fixture.anchor = { ...photo.anchor };
          placement.contentBounds = { ...photo.bounds };
          Object.assign(placement, {
            u: wall === 'left' ? 0.1 : wall === 'right' ? 0.9 : 0.5,
            v: wall === 'back' ? 0.1 : 0.5,
          });
          if (againstWall)
            Object.assign(placement, wallContactPlace(DEFAULT_ROOM, fixture, { m: material }), {
              againstWall: true,
            });
          const draw = (views: number[]) => shownCorners(contactScene([fixture]), material, c.photos, views);
          for (const view of VIEWS) {
            const [first, second] = await draw([view, view]);
            const far = (other: typeof first) =>
              Math.max(...first.map((corner, i) => corner.distanceTo(other[i])));
            expect(far(second), `${view}: the second`).toBeLessThan(0.01);
            for (const before of VIEWS) {
              const after = (await draw([before, view]))[1];
              expect(far(after), `${view} after ${before}`).toBeLessThan(0.01);
            }
            if (!againstWall) continue;
            // What the wall's side of the picture leaves to the wall, where the view shows the depth.
            const along = wall === 'back' ? 'z' : 'x';
            const deep = first.map((corner) => corner[along]);
            if (Math.max(...deep) - Math.min(...deep) < 1) continue;
            const gap =
              wall === 'back'
                ? Math.min(...deep)
                : wall === 'left'
                  ? Math.min(...deep) + DEFAULT_ROOM.widthMm / 2
                  : DEFAULT_ROOM.widthMm / 2 - Math.max(...deep);
            expect(gap, `${view}: from the wall`).toBeCloseTo(1, 3);
          }
        });
    }
});
