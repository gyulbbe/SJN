/** Item 11-2's methods and answer files, shared by run.ts and sheet.ts (no top-level work). */
import path from 'node:path';
import { RUNS } from './paths.mjs';

export const METHODS = ['C0G2', 'M1', 'M2'] as const;
export type Method = (typeof METHODS)[number];
/** prep.ts's input.json. */
export type Input = {
  id: string;
  view: string;
  product: number;
  ref: string;
  classGuide: string;
  shape: string | null;
  prompts: Partial<Record<Method, string>>;
};
export const answerFile = (place: string, method: Method, seed: number) =>
  path.join(RUNS, 'local', place, `${method}-${seed}.png`);
