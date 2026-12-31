/** The moment at t of a member under compression `N` whose first-order moment is the line from `m0` to `m1`: M″ + (N/EI)·M = 0. */
export const deflectedLine = (m0: number, m1: number, N: number, L: number, ei: number) => {
  const kL = L * Math.sqrt(N / ei);
  return (t: number) => (m0 * Math.sin(kL * (1 - t)) + m1 * Math.sin(kL * t)) / Math.sin(kL);
};
