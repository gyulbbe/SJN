/**
 * The basin side-photo trial's sets and blind pairs (docs/basin-side-20261204.md 2절), fixed on
 * 2026-12-04 before any answer was made. Pure.
 *
 * - DEV: the representative products of ten basin classes, their sides (and a floor basin's back).
 *   It holds the views Cloudflare G2 got wrong on 11-07 (B11 right, B12, B17, B18 left, B19 back),
 *   the other half-pedestal and pedestal shapes (B13, B14, B19 left, B20, B22) and one plain counter
 *   basin (B1) as a check that a candidate does not break what G2 got right.
 * - HOLDOUT: the products prepare.ts calls "other" (the first member of another series, never looked
 *   at here), of every basin class that is not long, at the same views; only the last check uses it.
 * - BLIND: six of DEV's views for the free stage's blind pairs, each candidate against G2, seed 1001.
 */
import type { DirectionPhotoView } from '../../src/lib/direction-photo/contract';
import { CLASSES, type SanitaryClass } from '../sanitary-guides/classes';
import { viewsOf } from '../sanitary-guides/prompts';

export type Place = { id: string; view: DirectionPhotoView };
const place = (key: string): Place => {
  const [id, view] = key.split(':');
  return { id, view: view as DirectionPhotoView };
};

/** The app makes no side of a product at least 1.8 times as wide as deep (plan.ts isLongProduct). */
export const isLong = (c: SanitaryClass) => c.sizeMm[0] >= 1.8 * c.sizeMm[2];
/** A class's views in this trial: the app's, less the front. */
export const sideViews = (c: SanitaryClass) => viewsOf(c).filter((v) => v !== 'front');
export const BASINS = CLASSES.filter((c) => c.category === 'basin' && !isLong(c));

export const DEV: Place[] = [
  'B1:left',
  'B11:left',
  'B11:right',
  'B12:left',
  'B13:left',
  'B14:left',
  'B17:left',
  'B18:left',
  'B19:left',
  'B19:back',
  'B20:left',
  'B20:back',
  'B22:left',
  'B22:back',
].map(place);

export const BLIND: Place[] = ['B11:right', 'B12:left', 'B17:left', 'B18:left', 'B19:back', 'B20:left'].map(
  place,
);
export const CANDIDATES = ['N1', 'N2', 'N3', 'N4'] as const;
export const BLIND_SEED = 1001;

/** HOLDOUT from the prepared manifest: classes whose "other" is of another series (no otherNote). */
export function holdout(manifest: Record<string, { other?: unknown; otherNote?: string }>): Place[] {
  return BASINS.filter((c) => manifest[c.id]?.other && !manifest[c.id].otherNote).flatMap((c) =>
    sideViews(c).map((view) => ({ id: c.id, view })),
  );
}

/**
 * Answer orders for `n` sheets, each a permutation of `methods`, with every method in every position
 * equally often (needs n a multiple of methods.length): every permutation the same number of times,
 * the rest from cyclic turns, then the sheets shuffled with `rand`.
 */
export function balancedOrders<M>(n: number, methods: readonly M[], rand: () => number): M[][] {
  const k = methods.length;
  if (n % k) throw new Error(`${n} sheets cannot hold ${k} answers in balanced positions`);
  const perms: M[][] = [];
  const permute = (rest: readonly M[], head: M[]) => {
    if (!rest.length) perms.push(head);
    rest.forEach((m, i) => permute([...rest.slice(0, i), ...rest.slice(i + 1)], [...head, m]));
  };
  permute(methods, []);
  const orders: M[][] = [];
  for (let r = 0; r < Math.floor(n / perms.length); r++) orders.push(...perms);
  const base = perms[Math.floor(rand() * perms.length)];
  for (let r = 0; orders.length < n; r++) orders.push([...base.slice(r % k), ...base.slice(0, r % k)]);
  for (let i = orders.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [orders[i], orders[j]] = [orders[j], orders[i]];
  }
  return orders;
}
