/**
 * The export-photoreal trial's arithmetic, kept free of I/O so tests/export-photoreal.test.ts can check
 * it: neurons of a call, whether a call may go out, and the rank agreement between an automatic score
 * and the human ratings.
 */

/** 1,000 neurons cost $0.011. */
export const USD_PER_NEURON = 0.011 / 1000;
/**
 * The user's budget for this trial (2026-11-04) and the trial's share of one UTC day: 6,000 at first,
 * raised to 9,000 the same day ("뉴런은 문제 없어. 계정 2개가 이어져 있기 때문에": production uses the
 * extra account first), still under the signed-in account's free 10,000 a day.
 */
export const BUDGET = 10_000;
export const DAILY = 9_000;
/** The tool refuses before a call would pass this share of the budget. */
export const BUDGET_SHARE = 0.9;

/**
 * The price list's neurons are below what the account is billed. On the days the free 10,000 ran out
 * (429) the ledger said 5,959 (2026-11-05), 7,910 (2026-11-13) and 6,163 (2026-11-14): the account
 * counted at least 1.68, 1.25 and 1.62 times as much (item 16, step 71, 2026-12-03). The budget check
 * and the neurons shown use this factor; the ledger keeps the price-list number and, from 2026-12-04,
 * records the corrected one beside it (earlier rows are not rewritten: they are corrected when read).
 */
export const NEURON_CORRECTION = 1.7;
export const correctedNeurons = (neurons: number) => neurons * NEURON_CORRECTION;
/** "110 (보정 187)": the price-list neurons and the corrected ones, for the tools' messages. */
export const formatNeurons = (neurons: number) =>
  `${Math.round(neurons)} (보정 ${Math.round(correctedNeurons(neurons))})`;
/** A ledger row's corrected neurons: its own when it has them, else its price-list ones × the factor. */
export const rowNeurons = (row: { neurons?: number; neuronsCorrected?: number }) =>
  row.neuronsCorrected ?? correctedNeurons(row.neurons ?? 0);

/**
 * FLUX.2 klein 4B, Cloudflare's price list of 2026-10-20 in neurons: each 512 × 512 tile of an input
 * image (a reference counts as one more input) and of the output. 9B and dev are not in this trial.
 */
export const FLUX_4B = { inputTile: 5.37, outputTile: 26.05 };
const tiles = (width: number, height: number) => Math.ceil(width / 512) * Math.ceil(height / 512);
export function fluxNeurons(
  inputs: readonly { width: number; height: number }[],
  output: { width: number; height: number },
  price = FLUX_4B,
): number {
  const input = inputs.reduce((sum, image) => sum + tiles(image.width, image.height), 0);
  return input * price.inputTile + tiles(output.width, output.height) * price.outputTile;
}

export type Price = { inputPerM: number; outputPerM?: number };
/** Token models from `wrangler ai models list --json` (2026-11-04). */
export const PRICES: Record<string, Price> = {
  '@cf/google/gemma-4-26b-a4b-it': { inputPerM: 0.1, outputPerM: 0.3 },
  '@cf/cloudflare/clef-flash': { inputPerM: 0.038 },
};
export function tokenNeurons(price: Price, inputTokens: number, outputTokens = 0): number {
  return (inputTokens * price.inputPerM + outputTokens * (price.outputPerM ?? 0)) / 1e6 / USD_PER_NEURON;
}

/**
 * Image models without a known price: the list says "beta, $0 per step", which is not trusted until
 * the account's own analytics show what one call cost. Until then only one call of each goes out.
 */
export const UNPRICED = new Set([
  '@cf/stabilityai/stable-diffusion-xl-base-1.0',
  '@cf/lykon/dreamshaper-8-lcm',
  '@cf/bytedance/stable-diffusion-xl-lightning',
  '@cf/runwayml/stable-diffusion-v1-5-inpainting',
]);

export type LedgerRow = {
  at: string;
  model: string;
  /**
   * Set on a row copied to another trial's own ledger (item 11, 2026-12-04: "11번만 따로 세기"): the
   * row stays here but is counted only there, for the trial total and the day's share alike.
   */
  movedTo?: string;
  /** The price-list estimate (or the tokens' price). */
  neurons?: number;
  /** × NEURON_CORRECTION, written since 2026-12-04. */
  neuronsCorrected?: number;
  status: number | string;
};
/** UTC day of an ISO time (the free allowance resets at 00:00 UTC). */
export const utcDay = (iso: string) => iso.slice(0, 10);
/** A row that counts in this ledger: sent (not refused before sending) and not moved to another one. */
export const counted = (row: LedgerRow) => row.status !== 'refused' && !row.movedTo;

/**
 * Whether a call estimated at `cost` (price list) may go out: refused when the trial would pass 90% of
 * the budget, when this UTC day's calls would pass the daily share, or when an unpriced model already
 * made a call whose cost the account's analytics have not confirmed (`confirmed` holds those models).
 * Every amount is counted corrected (NEURON_CORRECTION): the call's cost and the ledger's rows.
 * `otherRows` are the rows of the other ledgers on the same account (paths.mjs DAY_LEDGERS): they count
 * towards the day's share only. A trial with its own ledger and no total budget passes `budget: Infinity`.
 */
export function budgetCheck(
  rows: readonly LedgerRow[],
  call: { at: string; model: string; cost: number },
  confirmed: ReadonlySet<string> = new Set(),
  limits = { budget: BUDGET, daily: DAILY },
  otherRows: readonly LedgerRow[] = [],
): { ok: true } | { ok: false; reason: string } {
  const spent = rows.filter(counted);
  const cost = correctedNeurons(call.cost);
  const total = spent.reduce((sum, row) => sum + rowNeurons(row), 0);
  if (total + cost > limits.budget * BUDGET_SHARE)
    return {
      ok: false,
      reason: `trial total ${Math.round(total + cost)} (corrected ×${NEURON_CORRECTION}) > ${BUDGET_SHARE * 100}% of ${limits.budget}`,
    };
  const today = [...spent, ...otherRows.filter(counted)]
    .filter((row) => utcDay(row.at) === utcDay(call.at))
    .reduce((sum, row) => sum + rowNeurons(row), 0);
  if (today + cost > limits.daily)
    return {
      ok: false,
      reason: `${utcDay(call.at)} ${Math.round(today + cost)} (corrected ×${NEURON_CORRECTION}) > ${limits.daily}`,
    };
  if (UNPRICED.has(call.model) && !confirmed.has(call.model) && spent.some((row) => row.model === call.model))
    return { ok: false, reason: `${call.model}: one call made, its cost not yet read from the account` };
  return { ok: true };
}

/** Ranks with ties averaged (1-based). */
function ranks(values: readonly number[]): number[] {
  const order = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value);
  const result = new Array<number>(values.length);
  for (let i = 0; i < order.length;) {
    let j = i;
    while (j + 1 < order.length && order[j + 1].value === order[i].value) j++;
    for (let k = i; k <= j; k++) result[order[k].index] = (i + j) / 2 + 1;
    i = j + 1;
  }
  return result;
}
/** Spearman's rank correlation; NaN when either side has no spread or fewer than three pairs. */
export function spearman(a: readonly number[], b: readonly number[]): number {
  if (a.length !== b.length || a.length < 3) return Number.NaN;
  const ra = ranks(a),
    rb = ranks(b);
  const mean = (ra.length + 1) / 2;
  let num = 0,
    da = 0,
    db = 0;
  for (let i = 0; i < ra.length; i++) {
    num += (ra[i] - mean) * (rb[i] - mean);
    da += (ra[i] - mean) ** 2;
    db += (rb[i] - mean) ** 2;
  }
  return da && db ? num / Math.sqrt(da * db) : Number.NaN;
}
/** An automatic score is used for choosing only when it ranks results like people do. */
export const MIN_AGREEMENT = 0.5;
