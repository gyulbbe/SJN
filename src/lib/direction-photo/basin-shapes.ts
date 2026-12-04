/**
 * The basin guide shapes of the 2026-11-07 sanitary-ware trial (docs/sanitary-direction-photos-20261107.md)
 * that the app's four standard basin forms do not draw: vessel, wall, semi-pedestal, pedestal and column
 * basins, 23 in all. Item 11 (docs/basin-side-20261204.md) checked the side and back photos made from
 * these guides with no product photo (N1: 16 of 21 held-out places against 7 of 21); the user chose it
 * on 2026-12-04, and on step 89 the material form offers these shapes beside the four forms.
 *
 * Moved here from the trial tools (tests/direction-photo-methods/shapes.ts and
 * tests/sanitary-guides/shapes.ts, which now draw their basins with this module), unchanged: plain
 * primitives in createTemplateModel's frame (millimetres, x across and centred, y up from 0, z front +z
 * to back −z, the wall), fitted to the exact box width × height × depth. Browser or Node (three only, no
 * DOM). Only the direction-photo guide draws them; a room still draws the basin's standard model.
 */
import {
  BoxGeometry,
  BufferGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Float32BufferAttribute,
  Group,
  LatheGeometry,
  Mesh,
  MeshStandardMaterial,
  Path,
  Shape,
  SphereGeometry,
  Vector2,
} from 'three';

import {
  CLASS_SHAPES,
  TRIAL_SHAPES,
  type BasinGuideShape,
  type ClassShape,
  type TrialShape,
} from './basin-shape-names';

export { BASIN_GUIDE_SHAPES, isBasinGuideShape, type BasinGuideShape } from './basin-shape-names';

/** A basin guide shape as a group, in createTemplateModel's frame, fitted to width × height × depth. */
export function createBasinGuideShape(
  shape: BasinGuideShape,
  size: readonly [number, number, number],
): Group {
  if ((CLASS_SHAPES as readonly string[]).includes(shape)) return classShape(shape as ClassShape, size);
  if ((TRIAL_SHAPES as readonly string[]).includes(shape)) return trialShape(shape as TrialShape, size);
  throw new Error(`${shape}: no such basin guide shape`);
}

/** Every geometry and material of a shape made here (the guide draws one and lets it go). */
export function disposeBasinGuideShape(group: Group) {
  group.traverse((node) => {
    const mesh = node as Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.dispose();
  });
}

export type Outline = (inset: number) => Shape | Path;

/** A rounded rectangle in plan (x across, z front +), centred, as a three Shape (its y is −z). */
export function roundedRect(
  w: number,
  d: number,
  r: number,
  cx = 0,
  cz = 0,
  path: Shape | Path = new Shape(),
) {
  const x0 = cx - w / 2,
    x1 = cx + w / 2,
    y0 = -(cz + d / 2),
    y1 = -(cz - d / 2);
  const k = Math.max(0.01, Math.min(r, w / 2 - 0.01, d / 2 - 0.01));
  path.moveTo(x0 + k, y0);
  path.lineTo(x1 - k, y0);
  path.quadraticCurveTo(x1, y0, x1, y0 + k);
  path.lineTo(x1, y1 - k);
  path.quadraticCurveTo(x1, y1, x1 - k, y1);
  path.lineTo(x0 + k, y1);
  path.quadraticCurveTo(x0, y1, x0, y1 - k);
  path.lineTo(x0, y0 + k);
  path.quadraticCurveTo(x0, y0, x0 + k, y0);
  return path;
}
/** A D shape in plan: square at the back (the wall), a half circle at the front. */
export function dShape(w: number, d: number, inset: number, path: Shape | Path = new Shape()) {
  const r = w / 2 - inset;
  const back = -(-d / 2 + inset); // three y of the back edge (z = −d/2)
  const centre = -(d / 2 - inset - r); // the half circle's centre (z = d/2 − inset − r)
  path.moveTo(-r, back);
  path.lineTo(r, back);
  path.lineTo(r, centre);
  // Clockwise in three's plan (its y is −z): the half circle bulges to the front (+z).
  path.absarc(0, centre, r, 0, Math.PI, true);
  path.lineTo(-r, back);
  return path;
}

/** A prism of a plan shape from y0 to y1 (holes kept). */
export function prism(shape: Shape, y0: number, y1: number, material: MeshStandardMaterial) {
  const geometry = new ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false, curveSegments: 24 });
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, y0, 0);
  return new Mesh(geometry, material);
}
/** A body whose plan outline goes from `bottom` to `top` (same point count), closed at both ends. */
export function loft(
  bottom: [number, number][],
  top: [number, number][],
  y0: number,
  y1: number,
  material: MeshStandardMaterial,
) {
  const n = bottom.length;
  const positions: number[] = [];
  const quad = (a: number[], b: number[], c: number[], d: number[]) =>
    positions.push(...a, ...b, ...c, ...a, ...c, ...d);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    quad(
      [bottom[i][0], y0, bottom[i][1]],
      [bottom[j][0], y0, bottom[j][1]],
      [top[j][0], y1, top[j][1]],
      [top[i][0], y1, top[i][1]],
    );
  }
  const cb = bottom.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n], [0, 0]);
  const ct = top.reduce((s, p) => [s[0] + p[0] / n, s[1] + p[1] / n], [0, 0]);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    positions.push(cb[0], y0, cb[1], bottom[j][0], y0, bottom[j][1], bottom[i][0], y0, bottom[i][1]);
    positions.push(ct[0], y1, ct[1], top[i][0], y1, top[i][1], top[j][0], y1, top[j][1]);
  }
  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return new Mesh(geometry, material);
}
/** Points along a rounded rectangle in plan (x, z), counter-clockwise from above. */
export function roundedRectPoints(
  w: number,
  d: number,
  r: number,
  cz = 0,
  perCorner = 6,
): [number, number][] {
  // Each corner's arc bulges out of its corner: right side → front → left side → back (until
  // 2026-11-06 the arcs turned inward, which folded the outline and drew slivers on lofted bodies).
  const k = Math.min(r, w / 2 - 0.5, d / 2 - 0.5);
  const corners: [number, number, number][] = [
    [w / 2 - k, cz + d / 2 - k, 0],
    [-w / 2 + k, cz + d / 2 - k, Math.PI / 2],
    [-w / 2 + k, cz - d / 2 + k, Math.PI],
    [w / 2 - k, cz - d / 2 + k, (3 * Math.PI) / 2],
  ];
  const points: [number, number][] = [];
  for (const [x, z, start] of corners)
    for (let i = 0; i <= perCorner; i++) {
      const a = start + (i / perCorner) * (Math.PI / 2);
      points.push([x + k * Math.cos(a), z + k * Math.sin(a)]);
    }
  return points;
}

/**
 * An open basin: walls `wall` thick round a cavity `cavity` deep, from y0 to y1, and the solid body
 * below it. `outline(inset)` draws the plan at that inset (0 the outside).
 */
export function openBasin(
  outline: Outline,
  y0: number,
  y1: number,
  wall: number,
  cavity: number,
  material: MeshStandardMaterial,
  group: Group,
) {
  const floor = Math.max(y0, y1 - cavity);
  if (floor > y0) group.add(prism(outline(0) as Shape, y0, floor, material));
  const ring = outline(0) as Shape;
  ring.holes.push(outline(wall) as Path);
  group.add(prism(ring, floor, y1, material));
}

/** An ellipse in plan (x across, z front +), as a three Shape or Path (its y is −z). */
function ellipse(rx: number, rz: number, cx = 0, cz = 0, path: Shape | Path = new Shape()) {
  path.absellipse(cx, -cz, rx, rz, 0, Math.PI * 2, false, 0);
  return path;
}

/** The 2026-11-05 trial's shapes (tests/direction-photo-methods createTrialShape until 2026-12-04). */
function trialShape(shape: TrialShape, [w, h, d]: readonly [number, number, number]): Group {
  const group = new Group();
  const ceramic = new MeshStandardMaterial({ color: '#d6d6d6', roughness: 0.4, metalness: 0 });
  const add = (mesh: Mesh) => group.add(mesh);
  switch (shape) {
    case 'vessel-rect':
    case 'vessel-soft': {
      const soft = shape === 'vessel-soft';
      const r = soft ? Math.min(w, d) * 0.22 : Math.min(w, d) * 0.04;
      const wall = soft ? Math.min(w, d) * 0.03 : Math.min(w, d) * 0.035;
      const outline: Outline = (inset) =>
        roundedRect(
          w - 2 * inset,
          d - 2 * inset,
          Math.max(2, r - inset),
          0,
          0,
          inset ? new Path() : new Shape(),
        );
      openBasin(outline, 0, h, wall, h * 0.82, ceramic, group);
      break;
    }
    case 'counter-shelf-right':
    case 'counter-shelf-left': {
      // A long slab: a basin over 62% of the width, an open shelf under a deck over the rest.
      const sign = shape === 'counter-shelf-right' ? 1 : -1;
      const basinW = w * 0.62,
        shelfW = w - basinW;
      const bx = -sign * (w / 2 - basinW / 2),
        sx = sign * (w / 2 - shelfW / 2);
      const wall = Math.min(d, h) * 0.08;
      const basinOutline: Outline = (inset) =>
        roundedRect(
          basinW - 2 * inset,
          d - 2 * inset,
          Math.max(2, 6 - inset),
          bx,
          0,
          inset ? new Path() : new Shape(),
        );
      openBasin(basinOutline, 0, h, wall * 1.4, h * 0.7, ceramic, group);
      const t = Math.min(h * 0.12, 22);
      const box = (x: number, y: number, z: number, sx2: number, sy: number, sz: number) => {
        const mesh = new Mesh(new BoxGeometry(sx2, sy, sz), ceramic);
        mesh.position.set(x, y, z);
        add(mesh);
      };
      box(sx, h - t / 2, 0, shelfW, t, d); // the deck
      box(sx, t / 2, 0, shelfW, t, d); // the shelf's floor
      box(sx + sign * (shelfW / 2 - t / 2), h / 2, 0, t, h, d); // the end wall
      box(sx, h / 2, -d / 2 + t / 2, shelfW, h, t); // the back
      break;
    }
    case 'column-rect': {
      const outline: Outline = (inset) =>
        roundedRect(
          w - 2 * inset,
          d - 2 * inset,
          Math.max(2, Math.min(w, d) * 0.06 - inset),
          0,
          0,
          inset ? new Path() : new Shape(),
        );
      openBasin(outline, 0, h, Math.min(w, d) * 0.06, h * 0.13, ceramic, group);
      break;
    }
    case 'column-round': {
      const outline: Outline = (inset) => {
        const path = inset ? new Path() : new Shape();
        path.absellipse(0, 0, w / 2 - inset, d / 2 - inset, 0, Math.PI * 2, false, 0);
        return path;
      };
      openBasin(outline, 0, h, Math.min(w, d) * 0.06, h * 0.12, ceramic, group);
      break;
    }
    case 'stand-bowl': {
      // A post on the floor, a deck from it to the far end, the end turned down; a round bowl on top.
      const postW = w * 0.42,
        deckY = h * 0.8,
        t = h * 0.05;
      const box = (x: number, y: number, z: number, sx2: number, sy: number, sz: number) => {
        const mesh = new Mesh(new BoxGeometry(sx2, sy, sz), ceramic);
        mesh.position.set(x, y, z);
        add(mesh);
      };
      box(-w / 2 + postW / 2, deckY / 2, 0, postW, deckY, d * 0.7);
      box(0, deckY + t / 2, 0, w, t, d * 0.7);
      box(w / 2 - w * 0.04, deckY - h * 0.12 + t / 2, 0, w * 0.08, h * 0.24, d * 0.7);
      const bowl = new Mesh(new SphereGeometry(1, 40, 20, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), ceramic);
      // The lower half sphere: its open rim at the top (y = h), its round bottom on the deck.
      bowl.scale.set(postW * 0.62, h - deckY - t, d * 0.42);
      bowl.position.set(-w / 2 + postW / 2, h, 0);
      add(bowl);
      break;
    }
    case 'semi-round': {
      const outline: Outline = (inset) => dShape(w, d, inset, inset ? new Path() : new Shape());
      openBasin(outline, h * 0.0, h, Math.min(w, d) * 0.05, h * 0.3, ceramic, group);
      break;
    }
    case 'semi-taper': {
      // A rectangular top over a body whose front slopes back to a smaller foot against the wall.
      const topY = h * 0.72;
      const wall = Math.min(w, d) * 0.05;
      const outline: Outline = (inset) =>
        roundedRect(
          w - 2 * inset,
          d - 2 * inset,
          Math.max(2, Math.min(w, d) * 0.1 - inset),
          0,
          0,
          inset ? new Path() : new Shape(),
        );
      openBasin(outline, topY, h, wall, h - topY, ceramic, group);
      const footD = d * 0.45;
      add(
        loft(
          roundedRectPoints(w * 0.72, footD, 20, -d / 2 + footD / 2),
          roundedRectPoints(w, d, Math.min(w, d) * 0.1),
          0,
          topY,
          ceramic,
        ),
      );
      break;
    }
    case 'cube': {
      const outline: Outline = (inset) =>
        roundedRect(
          w - 2 * inset,
          d - 2 * inset,
          Math.max(2, 8 - inset),
          0,
          0,
          inset ? new Path() : new Shape(),
        );
      openBasin(outline, 0, h, Math.min(w, d) * 0.05, h * 0.35, ceramic, group);
      break;
    }
  }
  return fitToBox(group, [w, h, d]);
}

/** The 2026-11-07 trial's basin shapes (tests/sanitary-guides createSanitaryShape until 2026-12-04). */
function classShape(shape: ClassShape, [w, h, d]: readonly [number, number, number]): Group {
  const group = new Group();
  const ceramic = new MeshStandardMaterial({ color: '#d6d6d6', roughness: 0.4, metalness: 0 });
  const metal = new MeshStandardMaterial({ color: '#cccccc', roughness: 0.3, metalness: 0.8 });
  const add = <T extends Mesh>(mesh: T) => (group.add(mesh), mesh);
  const box = (x: number, y: number, z: number, sx: number, sy: number, sz: number, m = ceramic) => {
    const mesh = add(new Mesh(new BoxGeometry(sx, sy, sz), m));
    mesh.position.set(x, y, z);
    return mesh;
  };
  const slab = (outline: Shape | Path, y0: number, y1: number, m = ceramic, z = 0) => {
    const mesh = add(prism(outline as Shape, y0, y1, m));
    mesh.position.z = z;
    return mesh;
  };
  /** A turned body: `profile` [radius 0–0.5, height 0–1] around y, scaled to sx × (y1 − y0) × sz. */
  const lathe = (
    profile: [number, number][],
    y0: number,
    y1: number,
    sx: number,
    sz: number,
    z = 0,
    m = ceramic,
  ) => {
    const mesh = add(
      new Mesh(
        new LatheGeometry(
          profile.map(([r, y]) => new Vector2(r, y)),
          72,
        ),
        m,
      ),
    );
    mesh.scale.set(sx, y1 - y0, sz);
    mesh.position.set(0, y0, z);
    mesh.rotation.y = Math.PI; // the lathe's seam (at +z) to the back, out of the front and side views
    return mesh;
  };
  const rod = (x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, r: number) => {
    const length = Math.hypot(x1 - x0, y1 - y0, z1 - z0);
    const mesh = add(new Mesh(new CylinderGeometry(r, r, length, 16), metal));
    mesh.position.set((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
    if (Math.abs(x1 - x0) > 1e-6) mesh.rotation.z = Math.PI / 2;
    else if (Math.abs(z1 - z0) > 1e-6) mesh.rotation.x = Math.PI / 2;
    return mesh;
  };
  const rect =
    (rw: number, rd: number, r: number, cx = 0, cz = 0): Outline =>
    (inset) =>
      roundedRect(
        rw - 2 * inset,
        rd - 2 * inset,
        Math.max(2, r - inset),
        cx,
        cz,
        inset ? new Path() : new Shape(),
      );
  const oval =
    (rw: number, rd: number, cx = 0, cz = 0): Outline =>
    (inset) =>
      ellipse(rw / 2 - inset, rd / 2 - inset, cx, cz, inset ? new Path() : new Shape());
  /** A bowl's turned shell: outside from a foot up to the rim, inside back down to a floor. */
  const BOWL: [number, number][] = [
    [0, 0],
    [0.27, 0],
    [0.3, 0.05],
    [0.41, 0.35],
    [0.48, 0.75],
    [0.5, 1],
    [0.47, 1],
    [0.44, 0.75],
    [0.36, 0.38],
    [0.22, 0.18],
    [0, 0.16],
  ];

  switch (shape) {
    case 'vessel-round':
      openBasin(oval(w, d), 0, h, Math.min(w, d) * 0.03, h * 0.82, ceramic, group);
      break;
    case 'vessel-bowl':
      lathe(BOWL, 0, h, w, d);
      break;
    case 'vessel-oval':
      lathe(
        [
          [0, 0],
          [0.3, 0],
          [0.33, 0.04],
          [0.44, 0.32],
          [0.5, 0.85],
          [0.5, 1],
          [0.47, 1],
          [0.43, 0.7],
          [0.3, 0.3],
          [0, 0.24],
        ],
        0,
        h,
        w,
        d,
      );
      break;
    case 'wall-towelbar': {
      // A rectangular basin with a towel rail round its front and sides, under the rim.
      openBasin(
        rect(w * 0.92, d * 0.94, Math.min(w, d) * 0.06, 0, -d * 0.03),
        h * 0.3,
        h,
        w * 0.03,
        h * 0.5,
        ceramic,
        group,
      );
      const y = h * 0.03,
        r = Math.max(4, h * 0.03),
        x = w / 2 - r,
        z = d / 2 - r;
      rod(-x, y, z, x, y, z, r);
      for (const side of [-1, 1]) {
        rod(side * x, y, -d / 2, side * x, y, z, r);
        rod(side * x, y, -d * 0.2, side * x, h * 0.32, -d * 0.2, r);
      }
      break;
    }
    case 'wall-box-under': {
      // A basin slab over an open box of the same width.
      const t = Math.min(h * 0.07, 20);
      openBasin(rect(w, d, 8), h * 0.55, h, w * 0.04, h * 0.3, ceramic, group);
      box(0, t / 2, 0, w, t, d);
      for (const side of [-1, 1]) box(side * (w / 2 - t / 2), h * 0.275, 0, t, h * 0.55, d);
      box(0, h * 0.275, -d / 2 + t / 2, w, h * 0.55, t);
      break;
    }
    case 'counter-deck-right': {
      // A thick slab, its basin sunk into the left part and a flat deck on the right, a low upstand behind.
      const top = h * 0.72;
      slab(roundedRect(w, d * 0.94, 6, 0, d * 0.03), 0, top * 0.3);
      const upper = roundedRect(w, d * 0.94, 6, 0, d * 0.03) as Shape;
      upper.holes.push(roundedRect(w * 0.42, d * 0.62, 30, -w * 0.22, d * 0.06, new Path()));
      slab(upper, top * 0.3, top);
      box(0, h / 2, -d * 0.47, w, h, d * 0.06);
      break;
    }
    // ---------- semi-pedestal, pedestal ----------
    case 'semi-square': {
      // A rounded box against the wall, slightly narrower at the foot, the bowl in its top.
      const r = Math.min(w, d) * 0.14;
      add(
        loft(
          roundedRectPoints(w * 0.9, d * 0.86, r, -d * 0.07),
          roundedRectPoints(w, d, r),
          0,
          h * 0.6,
          ceramic,
        ),
      );
      openBasin(rect(w, d, r), h * 0.6, h, Math.min(w, d) * 0.05, h * 0.36, ceramic, group);
      break;
    }
    case 'semi-skirt-round':
    case 'semi-skirt-rect': {
      // A wide basin over a narrower half pedestal (a skirt that hides the trap) against the wall.
      const round = shape === 'semi-skirt-round';
      const top = h * 0.62;
      if (round) {
        // A D-shaped basin flat against the wall, on a narrower D-shaped skirt also against the wall.
        const basinOutline: Outline = (inset) => dShape(w, d, inset, inset ? new Path() : new Shape());
        openBasin(basinOutline, top, h, Math.min(w, d) * 0.05, (h - top) * 0.75, ceramic, group);
        const skirt = slab(dShape(w * 0.56, d * 0.72, 0), 0, top + 1);
        skirt.position.z = -d * 0.14;
      } else {
        openBasin(rect(w, d, Math.min(w, d) * 0.08), top, h, w * 0.04, (h - top) * 0.7, ceramic, group);
        add(
          loft(
            roundedRectPoints(w * 0.66, d * 0.6, 10, -d * 0.2),
            roundedRectPoints(w * 0.7, d * 0.66, 10, -d * 0.17),
            0,
            top,
            ceramic,
          ),
        );
      }
      break;
    }
    case 'pedestal-oval':
    case 'pedestal-rect': {
      // A basin on a full pedestal, no tap (the products are sold without one).
      const top = h * 0.74;
      if (shape === 'pedestal-oval') {
        lathe(
          [
            [0, 0],
            [0.3, 0],
            [0.42, 0.3],
            [0.5, 0.85],
            [0.5, 1],
            [0.46, 1],
            [0.42, 0.6],
            [0, 0.45],
          ],
          top,
          h,
          w,
          d,
          d * 0.03,
        );
        box(0, h * 0.975, -d * 0.34, w * 0.5, h * 0.05, d * 0.14); // the tap deck at the back
      } else {
        add(
          loft(
            roundedRectPoints(w * 0.66, d * 0.62, 20, -d * 0.04),
            roundedRectPoints(w, d, 24),
            top,
            h * 0.82,
            ceramic,
          ),
        );
        openBasin(rect(w, d, 24), h * 0.82, h, w * 0.05, h * 0.13, ceramic, group);
      }
      add(
        loft(
          roundedRectPoints(w * 0.36, d * 0.44, w * 0.12, -d * 0.12, 8),
          roundedRectPoints(w * 0.28, d * 0.36, w * 0.1, -d * 0.12, 8),
          0,
          top + h * 0.02,
          ceramic,
        ),
      );
      break;
    }
    case 'undermount':
      // A bowl hung under a counter: its flat flange at the top, the bowl below it.
      lathe(
        [
          [0, 0],
          [0.26, 0],
          [0.38, 0.32],
          [0.42, 0.9],
          [0.5, 0.9],
          [0.5, 1],
          [0.4, 1],
          [0.37, 0.4],
          [0.24, 0.12],
          [0, 0.1],
        ],
        0,
        h,
        w,
        d,
      );
      break;
    case 'utility-sink': {
      // A deep wall sink with a high splashback, its trap below.
      const z = d * 0.07;
      openBasin(rect(w, d * 0.86, 20, 0, z), h * 0.3, h * 0.72, w * 0.05, h * 0.36, ceramic, group);
      box(0, h * 0.84, -d / 2 + d * 0.07, w, h * 0.32, d * 0.14);
      const trap = add(new Mesh(new CylinderGeometry(w * 0.05, w * 0.05, h * 0.3, 24), ceramic));
      trap.position.set(0, h * 0.15, z - d * 0.05);
      break;
    }
  }
  return fitToBox(group, [w, h, d]);
}

/**
 * A group fitted to the exact box w × h × d, as createTemplateModel does (centred in x and z, standing
 * on y = 0), with each mesh's transform baked into its geometry. Its meshes must be direct children.
 */
export function fitToBox(group: Group, [w, h, d]: readonly [number, number, number]): Group {
  const { min, max } = shapeExtent(group);
  const scale = [w / (max[0] - min[0]), h / (max[1] - min[1]), d / (max[2] - min[2])];
  for (const node of group.children) {
    const mesh = node as Mesh;
    mesh.updateMatrixWorld(true);
    mesh.geometry.applyMatrix4(mesh.matrixWorld);
    mesh.position.set(0, 0, 0);
    mesh.rotation.set(0, 0, 0);
    mesh.scale.set(1, 1, 1);
    mesh.updateMatrix();
    mesh.geometry.translate(-(min[0] + max[0]) / 2, -min[1], -(min[2] + max[2]) / 2);
    mesh.geometry.scale(scale[0], scale[1], scale[2]);
    mesh.geometry.computeVertexNormals();
  }
  group.updateMatrixWorld(true);
  return group;
}

/** A check that a shape fills its box (tests): the extent of every vertex. */
export function shapeExtent(group: Group) {
  const min = [Infinity, Infinity, Infinity],
    max = [-Infinity, -Infinity, -Infinity];
  group.updateMatrixWorld(true);
  group.traverse((node) => {
    const mesh = node as Mesh;
    const positions = mesh.isMesh ? mesh.geometry.getAttribute('position') : undefined;
    if (!positions) return;
    const e = mesh.matrixWorld.elements;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i),
        y = positions.getY(i),
        z = positions.getZ(i);
      const p = [
        e[0] * x + e[4] * y + e[8] * z + e[12],
        e[1] * x + e[5] * y + e[9] * z + e[13],
        e[2] * x + e[6] * y + e[10] * z + e[14],
      ];
      for (let k = 0; k < 3; k++) {
        min[k] = Math.min(min[k], p[k]);
        max[k] = Math.max(max[k], p[k]);
      }
    }
  });
  return { min, max };
}
