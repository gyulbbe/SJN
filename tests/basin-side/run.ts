/**
 * The basin side-photo trial's AI calls (docs/basin-side-20261204.md): local FLUX (free) or, in a
 * later stage, Cloudflare (not here yet). Reads the sanitary-ware trial's prep (prepare.ts) and writes
 * every answer to <OUT>/runs/<engine>/<class>/<who>/<method>/<view>-<seed>.png with its prompt.
 *
 *   node tests/run-browser-test.mjs tests/basin-side/run.ts local <dev|holdout> <C0G2,G2,N1,N2,N4> [seeds]
 *     seeds: default 1001,1002. N2 needs N1's answer of the same place and seed.
 *   DRY=1 counts the calls and sends nothing. ONLY=B17:left limits the places.
 *
 * At most 2 calls at a time, no retry; a finished answer is never asked again.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { sendFlux } from '../direction-photo-methods/flux-send';
import { CLASSES } from '../sanitary-guides/classes';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';
import { basinPrompt, colourWords, type Method } from './methods';
import { LEDGER, OUT, RUNS } from './paths.mjs';
import { DEV, holdout, type Place } from './sets';
import { medianColour, swatchOf } from './swatch';

const [engine, setName, methodList, seedList = '1001,1002'] = process.argv.slice(3);
if (engine !== 'local') throw new Error('this stage is local FLUX only');
if (setName !== 'dev' && setName !== 'holdout') throw new Error('set: dev or holdout');
const methods = methodList.split(',') as Exclude<Method, 'N3'>[];
for (const m of methods) if (!['C0G2', 'G2', 'N1', 'N2', 'N4'].includes(m)) throw new Error(`method ${m}?`);
const seeds = seedList.split(',').map(Number);
const DRY = !!process.env.DRY;
const ONLY = process.env.ONLY ? new Set(process.env.ONLY.split(',')) : undefined;
const manifest = JSON.parse(readFileSync(path.join(PREP, 'manifest.json'), 'utf8')) as Manifest;
const who = setName === 'dev' ? 'rep' : 'other';
const places = (setName === 'dev' ? DEV : holdout(manifest)).filter(
  (p) => !ONLY || ONLY.has(`${p.id}:${p.view}`),
);

export const answerFile = (eng: string, p: Place, w: string, method: string, seed: number) =>
  path.join(RUNS, eng, p.id, w, method, `${p.view}-${seed}.png`);

mkdirSync(OUT, { recursive: true });
let calls = 0,
  failed = false;
for (const method of methods) {
  type Job = {
    p: Place;
    seed: number;
    image0: Buffer;
    refs: Buffer[];
    prompt: string;
    out?: [number, number];
  };
  const jobs: Job[] = [];
  for (const p of places) {
    const c = CLASSES.find((k) => k.id === p.id)!;
    const product = manifest[p.id]?.[who];
    if (!product) throw new Error(`${p.id} ${who}: not prepared`);
    const colour = colourWords(await medianColour(product.cutout));
    const guide = product.guides[method === 'C0G2' ? 'C0' : 'G']?.[p.view];
    if (!guide) throw new Error(`${p.id} ${p.view}: no guide for ${method}`);
    for (const seed of seeds) {
      if (existsSync(answerFile(engine, p, who, method, seed))) continue;
      const prompt = basinPrompt(c, p.view, method, product.sizeMm, colour);
      if (method === 'N2') {
        const n1 = answerFile(engine, p, who, 'N1', seed);
        if (!existsSync(n1)) throw new Error(`${p.id} ${p.view} ${seed}: N2 needs N1's answer first`);
        const meta = await sharp(n1).metadata();
        jobs.push({
          p,
          seed,
          image0: readFileSync(n1),
          refs: [readFileSync(product.ref)],
          prompt,
          out: [meta.width!, meta.height!],
        });
      } else
        jobs.push({
          p,
          seed,
          image0: readFileSync(guide),
          refs:
            method === 'N1'
              ? []
              : method === 'N4'
                ? [await swatchOf(product.cutout)]
                : [readFileSync(product.ref)],
          prompt,
        });
    }
  }
  let next = 0;
  await Promise.all(
    Array.from({ length: 2 }, async () => {
      while (next < jobs.length && !failed) {
        const job = jobs[next++];
        calls++;
        if (DRY) continue;
        const meta = await sharp(job.image0).metadata();
        const out = answerFile(engine, job.p, who, method, job.seed);
        mkdirSync(path.dirname(out), { recursive: true });
        if (method === 'N4') writeFileSync(path.join(path.dirname(out), 'swatch.png'), job.refs[0]);
        const started = Date.now();
        let status = 0,
          error: string | undefined;
        try {
          const answer = await sendFlux(
            'local',
            {
              image0: job.image0,
              refs: job.refs,
              width: meta.width!,
              height: meta.height!,
              ...(job.out && { out: { width: job.out[0], height: job.out[1] } }),
            },
            job.prompt,
            job.seed,
            'local-klein-4b',
          );
          status = answer.status;
          error = answer.error;
          if (answer.image) await sharp(Buffer.from(answer.image, 'base64')).png().toFile(out);
          else if (!error) error = 'no image';
        } catch (e) {
          error = e instanceof Error ? e.message : String(e);
        }
        appendFileSync(
          path.join(path.dirname(out), 'prompts.jsonl'),
          JSON.stringify({ view: job.p.view, seed: job.seed, prompt: job.prompt }) + '\n',
        );
        appendFileSync(
          LEDGER,
          JSON.stringify({
            at: new Date().toISOString(),
            engine,
            model: 'local-klein-4b',
            class: job.p.id,
            who,
            view: job.p.view,
            method,
            seed: job.seed,
            refs: job.refs.length,
            status,
            ms: Date.now() - started,
            ...(error ? { error: error.slice(0, 300) } : {}),
          }) + '\n',
        );
        process.stdout.write(status === 200 ? '.' : `[${status} ${error?.slice(0, 80)}]`);
        if (status !== 200) failed = true;
      }
    }),
  );
  console.log(`\n${method}: ${jobs.length} jobs`);
  if (failed) break;
}
console.log(`${DRY ? 'would send' : 'sent'} ${calls} calls`);
if (failed) process.exit(3);
