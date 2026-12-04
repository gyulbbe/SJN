/**
 * Item 11-2's free stage (docs/basin-default-shapes-20261205.md 4절 1단계): local FLUX klein 4B on this
 * machine (tests/direction-photo-real/local-flux/server.py, 127.0.0.1:8798 or LOCAL_FLUX_URL), never
 * Cloudflare. Reads prep.ts's inputs and writes <OUT>/runs/local/<class>-<view>/<method>-<seed>.png
 * with its text; a place whose rule picked nothing has no M2 (it is M1). A finished answer is never
 * asked again. At most 2 calls at a time, no retry.
 *
 *   node tests/run-browser-test.mjs tests/basin-default-shapes/run.ts [C0G2,M1,M2] [seed]
 */
import { appendFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { sendFlux } from '../direction-photo-methods/flux-send';
import { answerFile, METHODS, type Input, type Method } from './files';
import { LEDGER, PREP_OUT } from './paths.mjs';

const methods = (process.argv[3] ?? METHODS.join(',')).split(',') as Method[];
for (const m of methods) if (!METHODS.includes(m)) throw new Error(`method ${m}?`);
const seed = Number(process.argv[4] ?? 1001);

type Job = { place: string; method: Method; image0: Buffer; refs: Buffer[]; prompt: string };
const jobs: Job[] = [];
for (const place of readdirSync(PREP_OUT)) {
  const dir = path.join(PREP_OUT, place);
  const input = JSON.parse(readFileSync(path.join(dir, 'input.json'), 'utf8')) as Input;
  for (const method of methods) {
    const prompt = input.prompts[method];
    if (!prompt || existsSync(answerFile(place, method, seed))) continue;
    jobs.push({
      place,
      method,
      image0: readFileSync(path.join(dir, method === 'M2' ? 'm2.png' : 'standard.png')),
      refs: method === 'C0G2' ? [readFileSync(input.ref)] : [],
      prompt,
    });
  }
}
console.log(`${jobs.length} answers to make`);
let next = 0,
  failed = 0;
await Promise.all(
  Array.from({ length: 2 }, async () => {
    while (next < jobs.length) {
      const job = jobs[next++];
      const out = answerFile(job.place, job.method, seed);
      mkdirSync(path.dirname(out), { recursive: true });
      const meta = await sharp(job.image0).metadata();
      const started = Date.now();
      let status = 0,
        error: string | undefined;
      try {
        const answer = await sendFlux(
          'local',
          { image0: job.image0, refs: job.refs, width: meta.width!, height: meta.height! },
          job.prompt,
          seed,
          'local-klein-4b',
        );
        status = answer.status;
        error = answer.error;
        if (answer.image) await sharp(Buffer.from(answer.image, 'base64')).png().toFile(out);
        else if (!error) error = 'no image';
      } catch (e) {
        error = e instanceof Error ? e.message : String(e);
      }
      if (error) failed++;
      appendFileSync(
        path.join(path.dirname(out), 'prompts.jsonl'),
        JSON.stringify({ method: job.method, seed, prompt: job.prompt, images: 1 + job.refs.length }) + '\n',
      );
      appendFileSync(
        LEDGER,
        JSON.stringify({
          at: new Date().toISOString(),
          engine: 'local',
          model: 'local-klein-4b',
          place: job.place,
          method: job.method,
          seed,
          ms: Date.now() - started,
          status,
          ...(error && { error }),
        }) + '\n',
      );
      process.stdout.write(error ? 'x' : '.');
    }
  }),
);
console.log(`\ndone, ${failed} failed`);
if (failed) process.exitCode = 1;
