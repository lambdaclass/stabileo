/**
 * Peak floor acceleration by CQC with the rigid contribution of truncated modes, Pozzi and
 * Der Kiureghian (2015), Eqs. (9), (16)–(18) and (20), with a PSD made compatible with the
 * pseudo-acceleration spectrum by the iteration of Der Kiureghian and Neuenhofer (1992).
 */

export type FloorSpectrum = {
  pga: number; rigidToPeriod: number; plateauFromPeriod: number; plateauToPeriod: number;
  amplification: number; xi: number; tau: number; iterations: number;
};

export const GRID = Array.from({ length: 800 }, (_, k) => Math.exp(Math.log(0.05) + (Math.log(600) - Math.log(0.05)) * k / 799));
const STEP = (Math.log(600) - Math.log(0.05)) / 799;

export function pseudoAcceleration(w: number, sp: FloorSpectrum): number {
  const period = 2 * Math.PI / w;
  if (period <= sp.rigidToPeriod) return sp.pga;
  if (period < sp.plateauFromPeriod) {
    const t = Math.log(period / sp.rigidToPeriod) / Math.log(sp.plateauFromPeriod / sp.rigidToPeriod);
    return sp.pga * sp.amplification ** t;
  }
  if (period <= sp.plateauToPeriod) return sp.amplification * sp.pga;
  return sp.amplification * sp.pga * sp.plateauToPeriod / period;
}

/** Sadek et al.'s correction γ(ω, ζ) from pseudo- to total acceleration, as quoted in Eq. (20)'s discussion. */
export function sadek(w: number, xi: number): number {
  const alpha = -0.628 - 0.205 * xi;
  return 2.54 * xi * xi * (2 * Math.PI) ** -alpha * w ** alpha;
}

function whiteNoisePeak(w: number, xi: number, tau: number): number {
  const delta = Math.sqrt(1 - 1 / (1 - xi * xi) * (1 - 2 / Math.PI * Math.atan(xi / Math.sqrt(1 - xi * xi))) ** 2);
  const nue = delta < 0.69 ? (1.63 * delta ** 0.45 - 0.38) * w / Math.PI : w / Math.PI;
  const root = Math.sqrt(2 * Math.log(Math.max(nue * tau, 1 + 1e-12)));
  return root + 0.5772 / root;
}

/** Trapezoid in ln ω over GRID. */
export function integral(values: ArrayLike<number>): number {
  let total = 0;
  for (let k = 0; k < GRID.length - 1; k++) total += 0.5 * STEP * (values[k] * GRID[k] + values[k + 1] * GRID[k + 1]);
  return total;
}

export function compatiblePsd(sp: FloorSpectrum): number[] {
  let G = GRID.map(() => 1);
  const target = GRID.map(w => pseudoAcceleration(w, sp));
  for (let r = 0; r < sp.iterations; r++) {
    G = GRID.map((wm, m) => {
      const lam0 = integral(GRID.map((w, k) => G[k] / ((wm * wm - w * w) ** 2 + (2 * sp.xi * wm * w) ** 2)));
      const achieved = wm * wm * whiteNoisePeak(wm, sp.xi, sp.tau) * Math.sqrt(lam0);
      return G[m] * (target[m] / achieved) ** 2;
    });
  }
  return G;
}

/** Eq. (17) on GRID: [real, imaginary] of the total-acceleration FRF of each mode. */
function frf(wi: number, xi: number): [Float64Array, Float64Array] {
  const re = new Float64Array(GRID.length);
  const im = new Float64Array(GRID.length);
  GRID.forEach((w, k) => {
    const [a, b] = [wi * wi, 2 * xi * wi * w];
    const [c, d] = [wi * wi - w * w, 2 * xi * wi * w];
    const den = c * c + d * d;
    re[k] = (a * c + b * d) / den;
    im[k] = (b * c - a * d) / den;
  });
  return [re, im];
}

export type Correlations = { rho: number[][]; rhoG: number[] };

/** Eq. (16), m = 0: ρ_ij between modal total accelerations and ρ_ig with the ground (H_g = 1). */
export function floorCorrelations(omega: number[], G: number[], xi: number): Correlations {
  const H = omega.map(w => frf(w, xi));
  const lam = H.map(([re, im]) => integral(GRID.map((_, k) => (re[k] ** 2 + im[k] ** 2) * G[k])));
  const lamG = integral(G);
  const rho = H.map(([ri, ii], i) => H.map(([rj, ij], j) => integral(GRID.map((_, k) => (ri[k] * rj[k] + ii[k] * ij[k]) * G[k])) / Math.sqrt(lam[i] * lam[j])));
  const rhoG = H.map(([re], i) => integral(GRID.map((_, k) => re[k] * G[k])) / Math.sqrt(lam[i] * lamG));
  return { rho, rhoG };
}

/**
 * Eq. (18) at one station: a_i = φ_i Γ_i of the first n modes, rigid residual r = 1 − Σ a_i (Eq. 9).
 * `correlated` false gives SRSS (ρ_ij = δ_ij, ρ_ig = 0); `rigid` false drops the residual.
 */
export function peakFloorAcceleration(a: number[], total: number[], corr: Correlations, pga: number, n: number, correlated: boolean, rigid: boolean): number {
  const r = rigid ? 1 - a.slice(0, n).reduce((s, v) => s + v, 0) : 0;
  let s = r * r * pga * pga;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) if (correlated || i === j) s += a[i] * a[j] * (correlated ? corr.rho[i][j] : 1) * total[i] * total[j];
    if (correlated) s += 2 * a[i] * r * corr.rhoG[i] * total[i] * pga;
  }
  return Math.sqrt(s);
}
