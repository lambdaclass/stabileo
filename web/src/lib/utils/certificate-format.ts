/**
 * Certified bounds as they are read, rounded the safe way: an upper bound up, a lower bound
 * down, so the printed number is still a bound (`store/certificate.svelte.ts`).
 */

const SMALLEST_SCALED = 1e-290;

/** `x` to `sig` significant figures, rounded toward `dir`; below 1e-290 in size, out to ±1e-290 or in to 0. */
export function roundDirected(x: number, dir: 'up' | 'down', sig: number): number {
  if (!Number.isFinite(x) || x === 0) return x;
  if (Math.abs(x) < SMALLEST_SCALED) return (dir === 'up') === (x > 0) ? Math.sign(x) * SMALLEST_SCALED : 0;
  const f = 10 ** (Math.floor(Math.log10(Math.abs(x))) - (sig - 1));
  const r = (dir === 'up' ? Math.ceil : Math.floor)(x / f) * f;
  // x / f is inexact: step back one unit when that still bounds x, so 3 does not print as 2.999.
  const back = dir === 'up' ? r - f : r + f;
  return Number((dir === 'up' ? back >= x : back <= x) ? back.toPrecision(sig) : r.toPrecision(sig));
}

function finiteText(x: number, text: (v: number) => string): string {
  if (Number.isFinite(x)) return text(x);
  return x < 0 ? '−∞' : '∞';
}

/** An upper bound on an error: three significant figures rounded up, `∞` when unbounded (null). */
export function formatBound(x: number | null): string {
  if (x === null || !Number.isFinite(x)) return '∞';
  return x === 0 ? '0' : finiteText(roundDirected(x, 'up', 3), (v) => v.toExponential(2));
}

/** ` ± b` beside a value already printed as `shown`, or nothing when the bound is below the last digit printed. */
export function boundBeside(shown: string, bound: number | null): string {
  if (bound === null) return '';
  if (/\de[+-]?\d/i.test(shown)) return ` ± ${formatBound(bound)}`;
  const decimals = /[.,](\d+)(?!.*[.,]\d)/.exec(shown)?.[1]?.length ?? 0;
  return bound < 0.5 * 10 ** -decimals ? '' : ` ± ${formatBound(bound)}`;
}

/** A load factor bound: four significant figures, rounded toward `dir`; `∞` when there is none. */
export function formatLambda(x: number | null, dir: 'up' | 'down'): string {
  if (x === null || !Number.isFinite(x)) return '∞';
  return finiteText(roundDirected(x, dir, 4), String);
}

/**
 * `above` rounded down and `below` rounded up, to the fewest significant figures (at least 6)
 * that still print `above` as the larger, so a refusal for exceeding a bound never reads as equal.
 */
export function formatSeparated(above: number, below: number): [string, string] {
  for (let sig = 6; sig <= 17; sig++) {
    const a = roundDirected(above, 'down', sig);
    const b = roundDirected(below, 'up', sig);
    if (a > b) return [finiteText(a, String), finiteText(b, String)];
  }
  return [finiteText(above, String), finiteText(below, String)];
}

/** An enclosure endpoint to `sig` significant figures, rounded toward `dir`; `∞` when there is none. */
export function formatDirected(x: number | null, dir: 'up' | 'down', sig = 6): string {
  if (x === null || !Number.isFinite(x)) return dir === 'up' ? '∞' : '−∞';
  return finiteText(roundDirected(x, dir, sig), String);
}

/** `[lo, hi]`, each end rounded outward. */
export function formatEnclosure(lo: number | null, hi: number | null, sig = 6): string {
  return `[${formatDirected(lo, 'down', sig)}, ${formatDirected(hi, 'up', sig)}]`;
}
