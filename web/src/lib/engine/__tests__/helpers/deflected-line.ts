/** The moment at t of a member under compression `N` whose first-order moment is the line from `m0` to `m1`: M″ + (N/EI)·M = 0. */
export const deflectedLine = (m0: number, m1: number, N: number, L: number, ei: number) => {
  const kL = L * Math.sqrt(N / ei);
  return (t: number) => (m0 * Math.sin(kL * (1 - t)) + m1 * Math.sin(kL * t)) / Math.sin(kL);
};

/** The first-order moment `m1` (powers of x) plus what a compression of k²·EI adds on the deflection it causes: δ″ = −k²·(m1 + δ), zero at both ends. */
export function onTheBentMember(m1: readonly number[], k2: number, L: number): (x: number) => number {
  const at = (p: readonly number[], x: number) => p.reduceRight((sum, c) => sum * x + c, 0);
  let bent: number[] = [];
  for (let i = 0; i < 40; i++) {
    const load = Array.from({ length: Math.max(m1.length, bent.length) }, (_, n) => (m1[n] ?? 0) + (bent[n] ?? 0));
    bent = [0, 0, ...load.map((c, n) => (-k2 * c) / ((n + 1) * (n + 2)))];
    bent[1] = -at(bent, L) / L;
    if (bent.length > 40) break;
  }
  return (x) => at(m1, x) + at(bent, x);
}

/** Cb (F1-1) of a member under a uniform load, on the moment its compression leaves it with; `ei` in kN·m², 0 for the straight member. */
export function cbUnderUniformLoad(f: { length: number; myStart: number; myEnd: number; vzStart: number; nStart: number; qZI: number }, ei: number): number {
  const L = f.length, m = onTheBentMember([f.myStart, f.vzStart, f.qZI / 2], ei ? Math.max(0, -f.nStart) / ei : 0, L), at = (x: number) => Math.abs(m(x));
  const root = f.qZI ? -f.vzStart / f.qZI : -1, max = Math.max(at(0), root > 0 && root < L ? at(root) : 0, at(L));
  return (12.5 * max) / (2.5 * max + 3 * at(L / 4) + 4 * at(L / 2) + 3 * at((3 * L) / 4));
}
