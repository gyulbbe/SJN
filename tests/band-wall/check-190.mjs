// Step 190 (RELEASE, docs/band-wall-20261224.md 10절), no AI call: the app with farFaces (R2) and movedProducts (M1s)
// on, against 115b651's own code on the same saved answers, both bundled into one node program.
//   git worktree add --detach tmp/main-115 115b651   (removed afterwards)
//   node tests/band-wall/check-190.mjs <list.json> <out.json> [--shard k/n] [--again] [--time]
//     off = both switches false, byte for byte 115b651's; now = the new default, and step 189's own picture of R2 + M1s
//     where there is one (REFERENCES), otherwise 115b651's; --again: the default twice more; --time: only old and now,
//     in turn, three times each (one process, nothing else running)
//   node tests/band-wall/check-190.mjs --sentences   every saved request: today's to the letter without the side
import { build } from 'esbuild';
import { existsSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { mkdir, unlink } from 'node:fs/promises';
import sharp from 'sharp';

const OLD = resolve('tmp/main-115/src/lib/ai-export'),
  NEW = resolve('src/lib/ai-export');
const contents = `
export { refineCurrentResult as oldRefine } from ${JSON.stringify(join(OLD, 'current-refine.ts'))};
export { refineCurrentResult as newRefine } from ${JSON.stringify(join(NEW, 'current-refine.ts'))};
export { buildFluxPrompt as oldPrompt } from ${JSON.stringify(join(OLD, 'prompt.ts'))};
export { buildFluxPrompt as newPrompt, hasMixedWalls } from ${JSON.stringify(join(NEW, 'prompt.ts'))};
export { savedInput } from ${JSON.stringify(resolve('tests/band-wall/input.ts'))};
`;
await mkdir('test-results/runners', { recursive: true });
const outfile = resolve('test-results/runners', `check-190-${process.pid}.mjs`);
await build({
  stdin: { contents, resolveDir: resolve('.'), loader: 'ts' },
  bundle: true,
  platform: 'node',
  format: 'esm',
  packages: 'external',
  outfile,
  logLevel: 'warning',
});
const lib = await import(pathToFileURL(outfile).href);
await unlink(outfile).catch(() => {});

const args = process.argv.slice(2);
const flag = (name) => args.includes(`--${name}`);
const bytes = (image) => Buffer.from(image.data.buffer, image.data.byteOffset, image.data.length);

if (flag('sentences')) {
  const count = { requests: 0, mixed: 0, before: 0, plain: 0, changed: 0, differ: [] };
  const walk = (dir) => {
    for (const name of readdirSync(dir)) {
      const path = join(dir, name);
      if (name === 'grounding.json') look(path);
      else if (!/\.\w+$/.test(name) && statSync(path).isDirectory()) walk(path);
    }
  };
  const look = (file) => {
    const { scene } = JSON.parse(readFileSync(file, 'utf8'));
    if (!scene?.surfaces) return;
    count.requests++;
    const { azimuth: _a, ...rest } = scene;
    const old = { ...rest, surfaces: scene.surfaces.map(({ shape: _s, ...s }) => s) };
    const text = lib.oldPrompt(old);
    if (lib.newPrompt(old) === text) count.before++;
    else count.differ.push(file);
    const sided = [0, 90, 180, -90].map((azimuth) => lib.newPrompt({ ...old, azimuth }));
    if (lib.hasMixedWalls(old)) {
      count.mixed++;
      if (sided.every((s) => s !== text)) count.changed++;
    } else if (sided.every((s) => s === text)) count.plain++;
    else count.differ.push(file);
  };
  walk('test-results');
  console.log(JSON.stringify(count));
} else {
  const [listFile, out] = args;
  const at = args.indexOf('--shard');
  const [k, n] = (at >= 0 ? args[at + 1] : '0/1').split('/').map(Number);
  const list = JSON.parse(readFileSync(listFile, 'utf8')).filter((_, i) => i % n === k);
  const rgba = async (file) => sharp(file).ensureAlpha().raw().toBuffer();
  const reference = (root, id) =>
    [
      join(root, 'final-R2+M1s', `${id}.png`),
      ...['m80b', 'magain'].map((m) =>
        join(
          'test-results/band-wall',
          m,
          root.replace('test-results/', '').replaceAll('/', '~'),
          id,
          'M1s.png',
        ),
      ),
    ].find((f) => existsSync(f));
  const rows = [];
  for (const [root, id] of list) {
    const { input, keys } = await lib.savedInput(root, id);
    const { mixedWalls: _m, ...before } = input;
    const run = (refine, given) => {
      const started = performance.now();
      const refined = refine(given);
      return { ms: performance.now() - started, refined, shown: bytes(refined.shown ?? given.raw) };
    };
    const old = () => run(lib.oldRefine, before),
      now = () => run(lib.newRefine, input);
    if (flag('time')) {
      const ms = { old: [], now: [] };
      for (let i = 0; i < 3; i++)
        for (const side of i % 2 ? ['now', 'old'] : ['old', 'now'])
          ms[side].push((side === 'old' ? old() : now()).ms);
      const middle = (v) => v.sort((a, b) => a - b)[1];
      rows.push({ root, id, old: middle(ms.old), now: middle(ms.now) });
      continue;
    }
    const a = old(),
      b = now(),
      off = run(lib.newRefine, { ...input, tuning: { farFaces: false, movedProducts: false } });
    const row = {
      root,
      id,
      moved: b.refined.moved?.length ?? 0,
      mixed: keys.length > 0,
      off: off.shown.equals(a.shown),
      same: b.shown.equals(a.shown),
    };
    const file = reference(root, id);
    if (file) row.reference = b.shown.equals(await rgba(file));
    if (flag('again')) row.again = [now(), now()].every((r) => r.shown.equals(b.shown));
    rows.push(row);
    if (!row.off || row.reference === false || row.again === false)
      console.log('DIFFERS', JSON.stringify(row));
  }
  writeFileSync(out, JSON.stringify(rows));
  console.log(rows.length, 'done');
}
