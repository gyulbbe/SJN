import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterAll, afterEach, describe, expect, it, vi } from 'vitest';
import { thisCheckout, toolRoot } from './checkout-root.mjs';

// The trial tools' default folder is the checkout they run from, never the main checkout behind a
// worktree (2026-12-04: a tool in C:\dev\SJN-dev without its root variable reached C:\dev\SJN).
const git = (cwd: string, ...args: string[]) =>
  execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
const scratch = realpathSync(mkdtempSync(path.join(tmpdir(), 'checkout-root-')));
const main = path.join(scratch, 'main'),
  worktree = path.join(scratch, 'worktree');
mkdirSync(main);
git(main, 'init', '-q');
writeFileSync(path.join(main, 'a.txt'), 'a');
git(main, 'add', 'a.txt');
git(main, '-c', 'user.name=t', '-c', 'user.email=t@t', 'commit', '-q', '-m', 'a');
git(main, 'worktree', 'add', '-q', worktree);
const same = (a: string, b: string) =>
  expect(path.resolve(a).toLowerCase()).toBe(path.resolve(b).toLowerCase());

afterEach(() => vi.unstubAllEnvs());
afterAll(() => rmSync(scratch, { recursive: true, force: true }));

describe('trial tool roots', () => {
  it('a worktree is its own root, not the main checkout behind it', () => {
    same(path.dirname(git(worktree, 'rev-parse', '--path-format=absolute', '--git-common-dir').trim()), main);
    same(thisCheckout(worktree), worktree);
    same(thisCheckout(main), main);
    vi.stubEnv('SOME_TRIAL_ROOT', '');
    same(toolRoot('SOME_TRIAL_ROOT', worktree), worktree);
    vi.stubEnv('SOME_TRIAL_ROOT', main);
    same(toolRoot('SOME_TRIAL_ROOT', worktree), main);
  });

  it('the three trial roots default to the running checkout', async () => {
    for (const name of ['EXPORT_PHOTOREAL_ROOT', 'DIRECTION_METHODS_ROOT', 'CATALOG_MATCH_ROOT'])
      vi.stubEnv(name, '');
    vi.resetModules();
    const here = thisCheckout();
    same(here, process.cwd());
    for (const file of [
      './export-photoreal/paths.mjs',
      './direction-photo-methods/paths.mjs',
      './catalog-match/paths.mjs',
      './basin-side/paths.mjs',
      './sanitary-guides/paths.mjs',
    ]) {
      const paths = (await import(file)) as { ROOT?: string; INPUTS?: string; OUT: string };
      if (paths.ROOT) same(paths.ROOT, here);
      expect(
        path
          .resolve(paths.OUT)
          .toLowerCase()
          .startsWith(here.toLowerCase() + path.sep),
      ).toBe(true);
    }
  });
});
