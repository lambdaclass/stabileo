/** The most bars one leg holds: its own and half of those left loose on each side; `held` are the places along the row of `n`, the first and the last always. */
export function barsPerLeg(n: number, held: readonly number[]): number {
  if (n <= 1) return n;
  const at = [...new Set([0, ...held, n - 1])].sort((p, q) => p - q);
  return Math.max(...at.map((x, i) => 1 + ((i > 0 ? x - at[i - 1]! - 1 : 0) + (i < at.length - 1 ? at[i + 1]! - x - 1 : 0)) / 2));
}

/** The places `legs` hold, evenly spread along `n` bars. */
export const spreadLegs = (n: number, legs: number): number[] => (legs < 2 || n < 2 ? [] : Array.from({ length: legs }, (_, i) => Math.round((i * (n - 1)) / (legs - 1))));
