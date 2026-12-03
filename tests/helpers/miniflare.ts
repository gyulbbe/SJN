import { createServer } from 'node:net';
import { Miniflare } from 'miniflare';

type MiniflareOptions = ConstructorParameters<typeof Miniflare>[0];

/**
 * The ports the Fetch standard calls "bad ports". Node's fetch (undici) refuses them with
 * "TypeError: fetch failed" (cause "bad port"), and Miniflare's D1/R2 bindings reach the runtime with
 * that fetch. Same list as undici 7.29 `badPorts` (checked by tests/miniflare-port.test.ts).
 */
export const FETCH_BLOCKED_PORTS: ReadonlySet<number> = new Set([
  1, 7, 9, 11, 13, 15, 17, 19, 20, 21, 22, 23, 25, 37, 42, 43, 53, 69, 77, 79, 87, 95, 101, 102, 103, 104,
  109, 110, 111, 113, 115, 117, 119, 123, 135, 137, 139, 143, 161, 179, 389, 427, 465, 512, 513, 514, 515,
  526, 530, 531, 532, 540, 548, 554, 556, 563, 587, 601, 636, 989, 990, 993, 995, 1719, 1720, 1723, 2049,
  3659, 4045, 4190, 5060, 5061, 6000, 6566, 6665, 6666, 6667, 6668, 6669, 6679, 6697, 10080,
]);

/** A port the operating system gives as free on 127.0.0.1 now. */
export function freePort(): Promise<number> {
  return new Promise((resolve, reject) => {
    const server = createServer();
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const address = server.address();
      server.close(() =>
        typeof address === 'object' && address ? resolve(address.port) : reject(new Error('no port')),
      );
    });
  });
}

/**
 * Starts a local Miniflare on a port Node's fetch accepts (item 20, 2026-12-04). `pick` gives
 * candidate ports (default: a free one from the operating system); blocked ones are skipped. If the
 * runtime still ends up on a blocked port or fails to start (a candidate taken in the meantime), it is
 * disposed and started again on the next candidate.
 */
export async function startMiniflare(
  options: MiniflareOptions,
  pick: () => Promise<number> = freePort,
  attempts = 5,
): Promise<Miniflare> {
  let lastError: unknown;
  for (let attempt = 0; attempt < attempts; attempt++) {
    let port = await pick();
    for (let skipped = 0; FETCH_BLOCKED_PORTS.has(port); skipped++) {
      if (skipped >= 50) throw new Error('startMiniflare: only blocked ports were offered');
      port = await pick();
    }
    const mf = new Miniflare({ ...options, port });
    try {
      const url = await mf.ready;
      if (!FETCH_BLOCKED_PORTS.has(Number(url.port))) return mf;
      lastError = new Error(`startMiniflare: the runtime took blocked port ${url.port}`);
    } catch (error) {
      lastError = error;
    }
    await mf.dispose().catch(() => undefined);
  }
  throw lastError;
}
