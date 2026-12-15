export type Matrix = number[][];

export function solveLinear(a: Matrix, b: number[]): number[] {
  const n = b.length;
  const m = a.map((row, i) => [...row, b[i]]);
  for (let c = 0; c < n; c++) {
    let pivot = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[pivot][c])) pivot = r;
    [m[c], m[pivot]] = [m[pivot], m[c]];
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = m[r][c] / m[c][c];
      if (f === 0) continue;
      for (let j = c; j <= n; j++) m[r][j] -= f * m[c][j];
    }
  }
  return m.map((row, i) => row[n] / row[i]);
}

/** Stationary covariance P of dx = A x dt + B dW with E[dW²] = w dt: A P + P Aᵀ + B w Bᵀ = 0. */
export function lyapunov(a: Matrix, b: number[], w: number): Matrix {
  const n = b.length;
  const rows: Matrix = [];
  const rhs: number[] = [];
  for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
    const row = new Array(n * n).fill(0);
    for (let k = 0; k < n; k++) {
      row[k * n + j] += a[i][k];
      row[i * n + k] += a[j][k];
    }
    rows.push(row);
    rhs.push(-w * b[i] * b[j]);
  }
  const p = solveLinear(rows, rhs);
  return Array.from({ length: n }, (_, i) => p.slice(i * n, i * n + n));
}

export type GroundFilter = { omegaG: number; zetaG: number };

/** One-sided Kanai–Tajimi shape: G(ω)/G0. */
export function kanaiTajimi(w: number, { omegaG, zetaG }: GroundFilter): number {
  const r = w / omegaG;
  return (1 + 4 * zetaG ** 2 * r * r) / ((1 - r * r) ** 2 + 4 * zetaG ** 2 * r * r);
}

/** Variance of the relative displacement of an oscillator (ω, ζ) under Kanai–Tajimi ground acceleration with one-sided G0 = 1. */
export function oscillatorVariance(w: number, z: number, { omegaG: wg, zetaG: zg }: GroundFilter): number {
  const a = [[0, 1, 0, 0], [-wg * wg, -2 * zg * wg, 0, 0], [0, 0, 0, 1], [wg * wg, 2 * zg * wg, -w * w, -2 * z * w]];
  return lyapunov(a, [0, -1, 0, 0], Math.PI)[2][2];
}

const GL5 = [[-0.906179845938664, 0.236926885056189], [-0.538469310105683, 0.478628670499366], [0, 0.568888888888889],
  [0.538469310105683, 0.478628670499366], [0.906179845938664, 0.236926885056189]];

export function integrate(f: (x: number) => number, from: number, to: number, panels = 4000): number {
  const h = (to - from) / panels;
  let total = 0;
  for (let q = 0; q < panels; q++) {
    const mid = from + (q + 0.5) * h;
    for (const [x, w] of GL5) total += w * 0.5 * h * f(mid + 0.5 * h * x);
  }
  return total;
}

/** Mean and standard-deviation peak factors, Der Kiureghian (1981) Eqs. (16)–(18). */
export function peakFactors(nu: number, delta: number, tau: number): { p: number; q: number } {
  const nue = delta < 0.69 ? (1.63 * delta ** 0.45 - 0.38) * nu : nu;
  const root = Math.sqrt(2 * Math.log(nue * tau));
  return { p: root + 0.5772 / root, q: 1.2 / root - 5.4 / (13 + root ** 3.2) };
}

/** Shape factor of an oscillator's response to white noise, Eq. (22). */
export function oscillatorDelta(z: number): number {
  return Math.sqrt(1 - 1 / (1 - z * z) * (1 - 2 / Math.PI * Math.atan(z / Math.sqrt(1 - z * z))) ** 2);
}

/** First-order modal correlation coefficients ρ_m,ij, Eqs. (8)–(10). */
export function rhoDK(order: 0 | 1 | 2, wi: number, wj: number, zi: number, zj: number): number {
  const sum = (wi + wj) ** 2 * (zi + zj);
  const numerator = order === 0 ? sum + (wi * wi - wj * wj) * (zi - zj)
    : order === 1 ? sum - 4 * (wi - wj) ** 2 / Math.PI
      : sum - (wi * wi - wj * wj) * (zi - zj);
  return 2 * Math.sqrt(zi * zj) * numerator / (4 * (wi - wj) ** 2 + (wi + wj) ** 2 * (zi + zj) ** 2);
}

export type SpectrumInput = GroundFilter & { tau: number; cutoffHz: number; meanPga: number; gravity: number };

/** G0 that gives the requested mean peak ground acceleration over a band-limited Kanai–Tajimi process. */
export function calibrateG0(input: SpectrumInput): { G0: number; groundPeakFactor: number } {
  const cutoff = 2 * Math.PI * input.cutoffHz;
  const [m0, m1, m2] = [0, 1, 2].map(order => integrate(w => w ** order * kanaiTajimi(w, input), 0, cutoff));
  const { p } = peakFactors(Math.sqrt(m2 / m0) / Math.PI, Math.sqrt(1 - m1 * m1 / (m0 * m2)), input.tau);
  return { G0: (input.meanPga * input.gravity / (p * Math.sqrt(m0))) ** 2, groundPeakFactor: p };
}

/** Mean displacement response spectrum S̄(ω, ζ) = p √λ0 with white-noise peak factors, Eqs. (21)–(23). */
export function meanSpectrum(w: number, z: number, input: SpectrumInput, G0: number): { sd: number; p: number } {
  const { p } = peakFactors(w / Math.PI, oscillatorDelta(z), input.tau);
  return { sd: p * Math.sqrt(G0 * oscillatorVariance(w, z, input)), p };
}

export type Combination = { eq26: number; eq28: number; eq29: number; eq31: number; eq33: number; nu: number; delta: number };

/**
 * Der Kiureghian (1981) combination of mean modal maxima R̄_i (signed by their participation):
 * Eq. (26) root mean square, Eq. (28) mean peak, Eq. (29) its standard deviation, Eq. (31) the simplified CQC and Eq. (33) SRSS.
 */
export function combine(r: number[], omega: number[], zeta: number[], modalPeak: number[], tau: number): Combination {
  const n = r.length;
  const sum = (order: 0 | 1 | 2, weight: (i: number) => number, scaled: boolean) => {
    let s = 0;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      s += rhoDK(order, omega[i], omega[j], zeta[i], zeta[j]) * weight(i) * weight(j) * r[i] * r[j] / (scaled ? modalPeak[i] * modalPeak[j] : 1);
    }
    return s;
  };
  const lam0 = sum(0, () => 1, true);
  const lam1 = sum(1, i => Math.sqrt(omega[i] * Math.sqrt(1 - 4 * zeta[i] / Math.PI)), true);
  const lam2 = sum(2, i => omega[i], true);
  const nu = Math.sqrt(lam2 / lam0) / Math.PI;
  const delta = Math.sqrt(Math.max(0, 1 - lam1 * lam1 / (lam0 * lam2)));
  const { p, q } = peakFactors(nu, delta, tau);
  return {
    eq26: Math.sqrt(lam0), eq28: p * Math.sqrt(lam0), eq29: q * Math.sqrt(lam0),
    eq31: Math.sqrt(sum(0, () => 1, false)), eq33: Math.sqrt(r.reduce((s, v) => s + v * v, 0)), nu, delta,
  };
}
