// Step 191 B (docs/ledge-place-20261226.md), no browser and no AI call: what must stay as it was, against the code
// before (main with the first-frame fix, 2902b83), both bundled into one node program.
//   git worktree add --detach tmp/main-a 2902b83   (removed afterwards)
//   node tests/ledge-place/check.mjs
// 1. Rooms without a ledge (nothing, shelves above, a niche): placing, copying, 기본 배치, replacing, dragging, turning
//    and resizing end in the same saved scene, letter for letter, and the same 3D place from the four sides.
// 2. A design saved with a product inside a ledge: opening it, drawing it and editing another product change nothing.
import { build } from 'esbuild';
import { mkdir, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const MODULES = [
  'room-wall-contact',
  'room-slot',
  'room-editing',
  'room-fixtures',
  'fixture-layouts',
  'room-viewer/fixtures',
];
async function load(root) {
  const contents = MODULES.map(
    (m) => `export * from ${JSON.stringify(resolve(root, 'src/lib', m + '.ts'))};`,
  ).join('\n');
  await mkdir('test-results/runners', { recursive: true });
  const outfile = resolve('test-results/runners', `ledge-place-${process.pid}-${root.length}.mjs`);
  await build({
    stdin: { contents, resolveDir: resolve('.'), loader: 'ts' },
    bundle: true,
    platform: 'node',
    format: 'esm',
    external: ['three', 'three/*', 'sharp'],
    outfile,
    logLevel: 'error',
  });
  const lib = await import(pathToFileURL(outfile).href);
  await unlink(outfile);
  return lib;
}
const { Texture, Mesh, PerspectiveCamera, Vector3 } = await import('three');
const LIBS = { before: await load('tmp/main-a'), now: await load('.') };

const photo = (direction, l, t, r, b) => ({
  direction,
  bounds: { left: l, top: t, right: r, bottom: b },
  aspect: 1,
  anchor: { x: 0.5, y: b },
});
const ALL = (l, t, r, b) => ['정면', '오른쪽', '왼쪽'].map((d) => photo(d, l, t, r, b));
const PRODUCTS = {
  변기: {
    category: 'toilet',
    w: 370,
    h: 660,
    d: 640,
    photos: [photo('정면', 0.27, 0.18, 0.69, 0.88), ...ALL(0.1, 0.07, 0.9, 0.93).slice(1)],
  },
  욕조: { category: 'bath', w: 1500, h: 560, d: 700, photos: ALL(0.05, 0.3, 0.95, 0.8) },
  '바닥 세면대': { category: 'basin', w: 500, h: 850, d: 450, photos: ALL(0.2, 0.05, 0.8, 0.95) },
  HSC606: { category: 'toilet', w: 690, h: 720, d: 380, photos: ALL(0.05, 0.03, 0.95, 0.97) },
};
const materials = Object.fromEntries(
  Object.entries(PRODUCTS).map(([id, p]) => [
    id,
    {
      id,
      materialId: id + '-catalog',
      version: 1,
      name: id,
      category: p.category,
      scope: 'shared',
      usage: 'both',
      installation: 'floor',
      widthMm: p.w,
      heightMm: p.h,
      depthMm: p.d,
      textureAssetIds: [],
      views: p.photos.map((v, i) => ({ assetId: `${id}|${i}`, direction: v.direction, anchor: v.anchor })),
    },
  ]),
);
const VIEW = { back: 0, left: 1, right: 2 };
const MASK = () => ({ polygon: [], strokes: [] });
const COLOR = { exposure: 0, contrast: 0, saturation: 0, warmth: 0 };
const ROOMS = [
  [1800, 1700],
  [2400, 2400],
  [3600, 2000],
  [1500, 3000],
].map(([widthMm, depthMm]) => ({ kind: 'parametric', version: 1, widthMm, depthMm, heightMm: 2400 }));
const UUID = Object.fromEntries(
  ['back', 'left', 'right'].map((face, i) => [face, `0000000${i}-0000-4000-8000-000000000000`]),
);
const source = { source: 'user' };
const ledge = (face, leftMm, widthMm, bottomMm, heightMm, depthMm) => ({
  version: 1,
  id: UUID[face],
  kind: 'ledge',
  face,
  leftMm,
  widthMm,
  bottomMm,
  heightMm,
  depthMm,
  ...source,
});
const FEATURES = {
  none: () => undefined,
  shelves: () => ['back', 'left', 'right'].map((face) => ledge(face, 400, 900, 1300, 40, 150)),
  niche: () =>
    ['back', 'left', 'right'].map((face) => ({
      version: 1,
      id: UUID[face],
      kind: 'closed-niche',
      face,
      leftMm: 400,
      widthMm: 600,
      topMm: 900,
      heightMm: 300,
      depthMm: 100,
      ...source,
    })),
};
let ids = 0;
function product(id, wall, placement = {}) {
  const p = PRODUCTS[id],
    view = p.photos[VIEW[wall]];
  return {
    id: 'f' + ids++,
    name: id,
    materialVersionId: id,
    viewIndex: VIEW[wall],
    position: { x: 0.5, y: 0.77 },
    width: 0.24,
    height: 0.24,
    rotation: 0,
    anchor: { ...view.anchor },
    locked: false,
    shadow: { x: 0, y: 0, opacity: 0, blur: 0, scale: 1 },
    occlusion: MASK(),
    color: { ...COLOR },
    roomPlacement: {
      face: 'floor',
      u: 0.5,
      v: 0.55,
      scale: 1,
      widthMm: p.w,
      heightMm: p.h,
      imageAspect: 1,
      contentBounds: { ...view.bounds },
      ...placement,
    },
  };
}
const emptyScene = (room, wallFeatures) => ({
  room,
  originalAssetId: 'o',
  previewAssetId: 'p',
  imageWidth: 1536,
  imageHeight: 1024,
  surfaces: [],
  fixtures: [],
  protection: MASK(),
  color: { ...COLOR },
  ...(wallFeatures ? { wallFeatures } : {}),
});
/** One edit as the store makes it. */
function change(lib, scene, edit) {
  const next = structuredClone(scene);
  edit(next);
  lib.normalizeRoomScene(scene, next, materials);
  return next;
}
/** The editor's own steps (editor.tsx, inspector.tsx, room-canvas-workspace.tsx), before and now. */
function acts(lib) {
  const now = 'attachToBack' in lib;
  const slotOf = (s, f, from) => {
    const box = lib.fixtureSlotBox(f, materials),
      obstacles = lib.slotObstacles(s, 'floor', materials, from ? [] : [f.id]);
    const back =
      !from || lib.keptAgainst?.(from.roomPlacement) || from.roomPlacement.againstWall
        ? lib.freeWallSlot(s.room, f, materials, box, obstacles, 'shown', s.wallFeatures)
        : undefined;
    const slot =
      back ??
      lib.findFreeSlot(s.room, 'floor', box, obstacles, {
        ...(from ? { defaultSlot: { u: from.roomPlacement.u, v: from.roomPlacement.v } } : {}),
        ...(now ? { blocks: lib.ledgeBlocks(s.room, box.heightMm, s.wallFeatures) } : {}),
      });
    Object.assign(f.roomPlacement, { u: slot.u, v: slot.v });
    if (now) lib.markContact(f.roomPlacement, back && (back.ledge ? 'ledge' : 'wall'));
    else if (back) f.roomPlacement.againstWall = true;
    else delete f.roomPlacement.againstWall;
  };
  return {
    place: (scene, f) =>
      change(lib, scene, (s) => {
        slotOf(s, f);
        s.fixtures.push(f);
      }),
    copy: (scene, id) =>
      change(lib, scene, (s) => {
        const from = s.fixtures.find((f) => f.id === id),
          clone = { ...structuredClone(from), id: id + '-copy' };
        slotOf(s, clone, from);
        s.fixtures.push(clone);
      }),
    drag: (scene, id, du, dv) =>
      change(lib, scene, (s) => {
        const f = s.fixtures.find((x) => x.id === id),
          p = f.roomPlacement;
        p.u = Math.max(0, Math.min(1, p.u + du / s.room.widthMm));
        p.v = Math.max(0, Math.min(1, p.v + dv / s.room.depthMm));
        if (now) {
          if (!lib.attachToBack(s.room, f, materials, s.wallFeatures, { within: 100 }))
            lib.markContact(p, undefined);
        } else {
          const distance = lib.wallDistanceMm(s.room, f, materials);
          if (distance !== undefined && distance <= 100) {
            p.againstWall = true;
            lib.applyWallContact(s.room, f, materials, 'shown');
          } else delete p.againstWall;
        }
      }),
    replace: (scene, id, f) =>
      change(lib, scene, (s) => {
        const old = s.fixtures.find((x) => x.id === id),
          { face, u, v, scale, againstWall, againstLedge } = old.roomPlacement;
        Object.assign(f.roomPlacement, {
          face,
          u,
          v,
          scale,
          ...(againstWall ? { againstWall } : {}),
          ...(againstLedge ? { againstLedge } : {}),
        });
        f.id = id;
        s.fixtures = s.fixtures.map((x) => (x.id === id ? f : x));
      }),
    turn: (scene, id, wall) =>
      change(lib, scene, (s) => {
        const f = s.fixtures.find((x) => x.id === id),
          view = PRODUCTS[f.materialVersionId].photos[VIEW[wall]];
        f.viewIndex = VIEW[wall];
        f.anchor = { ...view.anchor };
        f.roomPlacement.contentBounds = { ...view.bounds };
      }),
    scale: (scene, id, k) =>
      change(lib, scene, (s) => {
        s.fixtures.find((x) => x.id === id).roomPlacement.scale = k;
      }),
    resize: (scene, room) => {
      const next = lib.resizedRoomScene(
        scene,
        room,
        { originalAssetId: 'o2', previewAssetId: 'p2', imageWidth: 1536, imageHeight: 1024 },
        materials,
      );
      lib.normalizeRoomScene(scene, next, materials);
      return next;
    },
    open: (scene) => {
      const next = structuredClone(scene);
      lib.reprojectRoomScene(next, materials);
      return next;
    },
    layout: (scene, room, features) => {
      const { items } = lib.layoutItemsFromScene(scene, materials);
      let n = 0;
      return change(lib, emptyScene(room, features), (s) => {
        const placed = lib.placeLayout({
          room: s.room,
          aspect: 1.5,
          registeredRoom: scene.room,
          kept: [],
          materials,
          wallFeatures: s.wallFeatures,
          newId: () => 'l' + n++,
          items: items.map((item) => {
            const material = Object.values(materials).find((m) => m.materialId === item.materialId);
            const viewIndex = material.views.findIndex((v) => v.direction === item.direction);
            return {
              item,
              material,
              viewIndex,
              imageAspect: 1,
              contentBounds: PRODUCTS[material.id].photos[viewIndex].bounds,
            };
          }),
        });
        s.fixtures = placed.fixtures;
        s.notes = [placed.tooBig, placed.crowded];
      });
    },
  };
}
/** What shows of every product in the 3D room, from the four sides (each a new viewer's first picture). */
async function drawn(lib, scene) {
  const out = [];
  for (const quarter of [0, 90, 180, -90]) {
    const cache = new lib.ProductAssetCache(async () => undefined);
    cache.image = async (key) => {
      const [id, i] = key.split('|');
      return {
        texture: new Texture(),
        bounds: PRODUCTS[id].photos[i].bounds,
        aspect: 1,
        canvas: { width: 100, height: 100 },
      };
    };
    const built = await lib.buildViewerFixtures(scene, materials, async () => undefined, cache);
    const camera = new PerspectiveCamera();
    camera.quaternion.setFromAxisAngle(new Vector3(0, 1, 0), (quarter * Math.PI) / 180);
    built.updateView(camera);
    built.group.updateMatrixWorld(true);
    built.group.traverseVisible((node) => {
      if (node instanceof Mesh) out.push(node.name, ...node.matrixWorld.elements);
    });
    out.push(built.notices.map((n) => n.message).join('|'));
    built.dispose();
  }
  return JSON.stringify(out);
}

const errors = {};
const count = { same: 0, differ: 0, drawings: 0, ledgeKeys: 0 };
const compare = async (what, before, now, draw = false) => {
  const [a, b] = [JSON.stringify(before), JSON.stringify(now)];
  let same = a === b;
  if (before.error) errors[before.error] = (errors[before.error] ?? 0) + 1;
  if (same && draw) {
    count.drawings++;
    same = (await drawn(LIBS.before, before)) === (await drawn(LIBS.now, now));
  }
  if (b.includes('againstLedge')) count.ledgeKeys++;
  count[same ? 'same' : 'differ']++;
  if (!same && count.differ < 8)
    console.log(
      'DIFFERS',
      what,
      '\n',
      a.slice(a.indexOf('"fixtures"'), 900),
      '\n',
      b.slice(b.indexOf('"fixtures"'), 900),
    );
};
/** New ids are counted, not random. */
let uuid = 0;
crypto.randomUUID = () => `id-${uuid++}`;
const both = (run) => {
  const start = ids;
  return ['before', 'now'].map((side) => {
    ids = start;
    uuid = 0;
    try {
      return run(acts(LIBS[side]));
    } catch (e) {
      return { fixtures: [], error: e.message };
    }
  });
};

// 1. Without a ledge.
for (const [name, features] of Object.entries(FEATURES))
  for (const room of ROOMS)
    for (const wall of ['back', 'left', 'right'])
      for (const id of Object.keys(PRODUCTS)) {
        const what = [name, room.widthMm + 'x' + room.depthMm, wall, id].join(' ');
        const start = (a) => {
          // A shelf 1300 up stays above every product; the room must hold the features.
          const f = product(id, wall);
          return a.place(emptyScene(room, features()), f);
        };
        const steps = {
          place: start,
          'second of another kind': (a) => a.place(start(a), product('바닥 세면대', wall)),
          copy: (a) => {
            const s = start(a);
            return a.copy(s, s.fixtures[0].id);
          },
          'copy of a free one': (a) => {
            const s = start(a),
              t = a.drag(s, s.fixtures[0].id, 0, 500);
            return a.copy(t, t.fixtures[0].id);
          },
          replace: (a) => {
            const s = start(a);
            return a.replace(s, s.fixtures[0].id, product('바닥 세면대', wall));
          },
          turn: (a) => {
            const s = start(a);
            return a.turn(s, s.fixtures[0].id, wall === 'left' ? 'back' : 'left');
          },
          scale: (a) => {
            const s = start(a);
            return a.scale(s, s.fixtures[0].id, 1.3);
          },
          open: (a) => a.open(start(a)),
          resize: (a) =>
            a.resize(start(a), { ...room, widthMm: room.widthMm + 300, depthMm: room.depthMm + 250 }),
          'layout, same room': (a) =>
            a.layout(a.place(start(a), product('바닥 세면대', wall)), room, features()),
          'layout, another room': (a) =>
            a.layout(
              a.place(start(a), product('바닥 세면대', wall)),
              { ...room, widthMm: room.widthMm + 700 },
              features(),
            ),
        };
        for (const [du, dv] of [
          [60, 0],
          [-300, 0],
          [0, 60],
          [0, 300],
          [400, 90],
          [90, -400],
          [-90, 700],
          [5000, 5000],
          [-5000, -5000],
        ])
          steps[`drag ${du},${dv}`] = (a) => {
            const s = start(a);
            return a.drag(s, s.fixtures[0].id, du, dv);
          };
        for (const [step, run] of Object.entries(steps))
          await compare(
            `${what}: ${step}`,
            ...both(run),
            step === 'place' || step === 'open' || step.startsWith('layout'),
          );
      }
console.log('1', JSON.stringify(count));

// 2. Saved inside a ledge: made by the code before, in a room whose ledges it did not know.
const two = { ...count };
for (const room of ROOMS)
  for (const wall of ['back', 'left', 'right'])
    for (const id of Object.keys(PRODUCTS))
      for (const depth of [100, 300]) {
        const span = wall === 'back' ? room.widthMm : room.depthMm;
        const features = [ledge(wall, 0, span, 0, 1000, depth)];
        const a = acts(LIBS.before);
        let saved = a.place(emptyScene(room, features), product(id, wall));
        saved = a.place(saved, product('바닥 세면대', wall === 'back' ? 'left' : 'back'));
        const what = `inside ${wall} ${depth} ${room.widthMm} ${id}`;
        await compare(`${what}: open`, ...both((x) => x.open(saved)), true);
        // Any other edit: the other product scaled, and the scene's colour.
        await compare(
          `${what}: another scaled`,
          ...both((x) => {
            const s = x.scale(saved, saved.fixtures[1].id, 0.9);
            return s.fixtures[0];
          }),
        );
        await compare(
          `${what}: colour`,
          ...both(() => 0).map((_, i) =>
            change(LIBS[i ? 'now' : 'before'], saved, (s) => {
              s.color.exposure = 0.1;
            }),
          ),
          true,
        );
      }
console.log(
  '2',
  JSON.stringify({
    same: count.same - two.same,
    differ: count.differ - two.differ,
    drawings: count.drawings - two.drawings,
  }),
);
console.log('refused by both alike:', JSON.stringify(errors));
if (count.differ || count.ledgeKeys) process.exitCode = 1;
