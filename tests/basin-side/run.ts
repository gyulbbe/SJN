/**
 * The basin side-photo trial's AI calls (docs/basin-side-20261204.md): local FLUX (free) or Cloudflare
 * (billed) through the export-photoreal trial's caller (tests/export-photoreal/ai.ts) into item 11's
 * own ledger (BASIN_SIDE_LEDGER: no trial total, the day's share summed with the export-photoreal
 * ledger), the local temporary Worker of the signed-in account; a 429 or the daily limit stops the run,
 * nothing is retried. Reads the sanitary-ware trial's prep (prepare.ts) and writes
 * every answer to <OUT>/runs/<engine>/<class>/<who>/<method>/<view>-<seed>.png with its prompt.
 *
 *   node tests/run-browser-test.mjs tests/basin-side/run.ts <local|cf> <dev|holdout> <C0G2,G2,N1,N2,N4,N1R,N1C1,N1C2> [seeds] [--max N]
 *     N1R, N1C1 and N1C2 (item 7-a) are written to item 7-a's ledger (BASIN_HOLE_LEDGER).
 *     seeds: default 1001,1002. N2 needs N1's answer of the same place and seed.
 *     cf: EXPORT_PHOTOREAL_ROOT must be this checkout, EXPORT_PHOTOREAL_AI_URL the temporary Worker.
 *   DRY=1 counts the calls and sends nothing. ONLY=B17:left limits the places.
 *
 * At most 2 calls at a time, no retry; a finished answer is never asked again.
 */
import { appendFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { resolve } from 'node:path';
import { FLUX_MODEL } from '../../src/lib/ai-export/contract';
import { sendFlux } from '../direction-photo-methods/flux-send';
import { fluxCall, StopRun } from '../export-photoreal/ai';
import { fluxNeurons } from '../export-photoreal/budget';
import { BASIN_HOLE_LEDGER, BASIN_SIDE_LEDGER, ROOT as CF_ROOT } from '../export-photoreal/paths.mjs';
import { CLASSES } from '../sanitary-guides/classes';
import { PREP } from '../sanitary-guides/paths.mjs';
import type { Manifest } from '../sanitary-guides/prepare';
import { basinPrompt, colourWords, type Method } from './methods';
import { LEDGER, OUT, RUNS } from './paths.mjs';
import { DEV, holdout, type Place } from './sets';
import { medianColour, swatchOf } from './swatch';

const args = process.argv.slice(3).filter((a, i, all) => a !== '--max' && all[i - 1] !== '--max');
const maxAt = process.argv.indexOf('--max');
const MAX = maxAt > 0 ? Number(process.argv[maxAt + 1]) : Infinity;
const [engine, setName, methodList, seedList = '1001,1002'] = args;
if (engine !== 'local' && engine !== 'cf') throw new Error('engine: local or cf');
if (engine === 'cf') {
  const here = (p: string) => resolve(p).toLowerCase().replace(/\\/g, '/');
  if (!process.env.EXPORT_PHOTOREAL_ROOT || here(process.env.EXPORT_PHOTOREAL_ROOT) !== here(process.cwd()))
    throw new Error('EXPORT_PHOTOREAL_ROOT must be this checkout (the ledger must stay here)');
  for (const ledger of [BASIN_SIDE_LEDGER, BASIN_HOLE_LEDGER])
    if (!here(ledger as string).startsWith(here(CF_ROOT as string))) throw new Error('ledger outside');
}
if (setName !== 'dev' && setName !== 'holdout') throw new Error('set: dev or holdout');
const methods = methodList.split(',') as Exclude<Method, 'N3'>[];
for (const m of methods)
  if (!['C0G2', 'G2', 'N1', 'N2', 'N4', 'N1R', 'N1C1', 'N1C2'].includes(m)) throw new Error(`method ${m}?`);
/** Item 7-a's methods: no photo, as N1, and their own ledger. */
const HOLE = new Set(['N1R', 'N1C1', 'N1C2']);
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
            method === 'N1' || HOLE.has(method)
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
    Array.from({ length: engine === 'cf' ? 1 : 2 }, async () => {
      while (next < jobs.length && !failed && calls < MAX) {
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
        if (engine === 'cf') {
          const output = { width: meta.width! * 2, height: meta.height! * 2 };
          if (job.out) [output.width, output.height] = job.out;
          const inputs = [job.image0, ...job.refs];
          const sizes = await Promise.all(
            inputs.map(async (b) => {
              const m = await sharp(b).metadata();
              return { width: m.width!, height: m.height! };
            }),
          );
          try {
            const { image, ms } = await fluxCall(
              {
                round: HOLE.has(method) ? 'basin-hole' : 'basin-side',
                method: method,
                scene: `${job.p.id}-${who}-${job.p.view}`,
                seed: job.seed,
                model: FLUX_MODEL,
                estimate: fluxNeurons(sizes, output),
                sizes: { inputs: inputs.length, output: [output.width, output.height] },
                ledger: (HOLE.has(method) ? BASIN_HOLE_LEDGER : BASIN_SIDE_LEDGER) as string,
              },
              {
                images: inputs,
                prompt: job.prompt,
                width: output.width,
                height: output.height,
                seed: job.seed,
              },
            );
            await sharp(image).png().toFile(out);
            appendFileSync(
              path.join(path.dirname(out), 'prompts.jsonl'),
              JSON.stringify({ view: job.p.view, seed: job.seed, prompt: job.prompt, ms }) + '\n',
            );
            process.stdout.write('.');
          } catch (e) {
            console.error(`\n${job.p.id} ${job.p.view} ${method}:`, e instanceof Error ? e.message : e);
            failed = true;
            if (!(e instanceof StopRun)) throw e;
          }
          continue;
        }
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
