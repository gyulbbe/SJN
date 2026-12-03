import { createRequire } from 'node:module';
import { createServer } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { Miniflare, convertV4MiniflareOptions } from 'miniflare';
import { FETCH_BLOCKED_PORTS, freePort, startMiniflare } from './helpers/miniflare';

// Item 20 (2026-12-04): on a PC whose dynamic port range starts at 1024 (this one: 1024–15000), the
// operating system can give Miniflare a port Node's fetch refuses, and a local D1 test file then fails
// at setup with "fetch failed" (cause "bad port"). These tests hand Miniflare such a port on purpose.

const options = () =>
  convertV4MiniflareOptions({
    modules: true,
    script: 'export default { fetch() { return new Response("port-test") } }',
    compatibilityDate: '2026-09-01',
    d1Databases: { DB: `port-test-${crypto.randomUUID()}` },
  });

function canListen(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const server = createServer();
    server.once('error', () => resolve(false));
    server.listen(port, '127.0.0.1', () => server.close(() => resolve(true)));
  });
}

/** A blocked port above 1024 that nothing on this PC is listening on. */
async function freeBlockedPort() {
  for (const port of FETCH_BLOCKED_PORTS) if (port > 1024 && (await canListen(port))) return port;
  throw new Error('no free blocked port on this PC');
}

const started: Miniflare[] = [];
afterEach(async () => {
  await Promise.all(started.splice(0).map((mf) => mf.dispose().catch(() => undefined)));
});

describe('local Miniflare ports (item 20)', () => {
  it('blocks the same ports as the fetch Node uses (undici)', () => {
    const undici = createRequire(import.meta.url)('undici/lib/web/fetch/constants.js') as {
      badPorts: string[];
    };
    expect([...FETCH_BLOCKED_PORTS].sort((a, b) => a - b)).toEqual(
      undici.badPorts.map(Number).sort((a, b) => a - b),
    );
  });

  it('on a blocked port, a D1 query fails the way the local D1 tests did', async () => {
    const port = await freeBlockedPort();
    const mf = new Miniflare({ ...options(), port });
    started.push(mf);
    expect(Number((await mf.ready).port)).toBe(port);
    const failure = await (async () => {
      const db = await mf.getD1Database('DB');
      await db.prepare('SELECT 1 AS one').first();
    })().catch((error: unknown) => error as Error & { cause?: Error });
    expect(failure).toBeInstanceOf(Error);
    expect(String(failure)).toContain('fetch failed');
    expect(String((failure as { cause?: unknown }).cause)).toContain('bad port');
  }, 30_000);

  it('skips a blocked port it is given and starts on another', async () => {
    const blocked = await freeBlockedPort();
    const picks = [blocked];
    const pick = async () => picks.shift() ?? freePort();
    const mf = await startMiniflare(options(), pick);
    started.push(mf);
    const port = Number((await mf.ready).port);
    expect(FETCH_BLOCKED_PORTS.has(port)).toBe(false);
    const db = await mf.getD1Database('DB');
    expect(await db.prepare('SELECT 1 AS one').first<{ one: number }>()).toEqual({ one: 1 });
  }, 30_000);
});
