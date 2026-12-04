// The folder a trial tool reads and writes by default: the checkout it runs from (git top level of the
// working directory), never the running checkout behind a worktree. Until 2026-12-04 the three roots below
// (export-photoreal, direction-photo-methods, catalog-match) defaulted to the running checkout
// (`--git-common-dir`), so a tool started in the worktree C:\dev\SJN-dev without its root variable wrote
// into C:\dev\SJN (12-03) or tried to read from it (12-04, step 91). A root variable still overrides it.
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';

/** The git top level of `cwd` (the worktree itself inside a worktree). */
export function thisCheckout(cwd = process.cwd()) {
  return resolve(execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd, encoding: 'utf8' }).trim());
}

/** `process.env[variable]` when set, else the checkout the tool runs from. */
export function toolRoot(variable, cwd) {
  const value = process.env[variable];
  return value ? resolve(value) : thisCheckout(cwd);
}
