/**
 * Multi-support response spectrum method of Der Kiureghian and Neuenhofer (1992): response-
 * spectrum-consistent PSD (Eq. 30), coherency (Eq. 19), the cross-correlation coefficients of
 * Eqs. (13)–(16) and the mean peak rule of Eq. (25).
 */

export type MsrsInput = {
  xi: number; tau: number; pga: number; gravity: number; peakGroundDisplacement: number;
  plateauToPeriod: number; rampToPeriod: number; longPeriodHz: number; longPeriodQuadratic: number;
  psdExponent: number; omegaF: number; constantPeakFactor: boolean; supportX: number[];
};
export type CoherencyCase = { coherent?: boolean; independent?: boolean; alphaOverVs?: number; vApp?: number | null };
export type Correlations = { uu: number[][]; us: number[][][]; ss: number[][][][] };
export type Peak = { total: number; ss: number; sd: number; dd: number };

const GL5 = [[-0.906179845938664, 0.236926885056189], [-0.538469310105683, 0.478628670499366], [0, 0.568888888888889],
  [0.538469310105683, 0.478628670499366], [0.906179845938664, 0.236926885056189]];

/** ∫ f(ω) dω over [lo, hi] on panels uniform in ln ω, five Gauss points each. */
export function logIntegral(f: (w: number) => number, lo = 1e-3, hi = 3000, panels = 3000): number {
  const a = Math.log(lo);
  const h = (Math.log(hi) - a) / panels;
  let total = 0;
  for (let q = 0; q < panels; q++) {
    const mid = a + (q + 0.5) * h;
    for (const [x, wt] of GL5) {
      const w = Math.exp(mid + 0.5 * h * x);
      total += wt * 0.5 * h * f(w) * w;
    }
  }
  return total;
}

export function displacementSpectrum(w: number, inp: MsrsInput): number {
  if (w / (2 * Math.PI) <= inp.longPeriodHz) return inp.peakGroundDisplacement * (1 + inp.longPeriodQuadratic * w * w);
  const period = 2 * Math.PI / w;
  const sa = period < inp.rampToPeriod ? 1 + 1.5 * period / inp.rampToPeriod : Math.min(2.5, 2.5 * inp.plateauToPeriod / period);
  return sa * inp.pga * inp.gravity / (w * w);
}

export function whiteNoisePeak(w: number, inp: MsrsInput): number {
  if (inp.constantPeakFactor) return 1;
  const xi = inp.xi;
  const delta = Math.sqrt(1 - 1 / (1 - xi * xi) * (1 - 2 / Math.PI * Math.atan(xi / Math.sqrt(1 - xi * xi))) ** 2);
  const nue = delta < 0.69 ? (1.63 * delta ** 0.45 - 0.38) * w / Math.PI : w / Math.PI;
  const root = Math.sqrt(2 * Math.log(Math.max(nue * inp.tau, 1 + 1e-12)));
  return root + 0.5772 / root;
}

/** Eq. (30): the adjusted first-order PSD of ground acceleration consistent with the spectrum. */
export function psd(w: number, inp: MsrsInput, p = inp.psdExponent, wf = inp.omegaF): number {
  return w ** (p + 2) / (w ** p + wf ** p) * (2 * inp.xi * w / Math.PI + 4 / (Math.PI * inp.tau)) * (displacementSpectrum(w, inp) / whiteNoisePeak(w, inp)) ** 2;
}

export function displacementVariance(inp: MsrsInput, p = inp.psdExponent, wf = inp.omegaF): number {
  return 2 * logIntegral(w => psd(w, inp, p, wf) / w ** 4);
}

/** ω_f that gives the same ground-displacement variance as the paper's p and ω_f (Eq. 29), for another exponent p. */
export function omegaFor(p: number, inp: MsrsInput): number {
  const target = displacementVariance(inp);
  let lo = 1e-3;
  let hi = 10;
  for (let i = 0; i < 80; i++) {
    const mid = Math.sqrt(lo * hi);
    if (displacementVariance(inp, p, mid) > target) lo = mid;
    else hi = mid;
  }
  return Math.sqrt(lo * hi);
}

type Complex = [number, number];
const transfer = (w: number, wi: number, xi: number): Complex => {
  const re = wi * wi - w * w;
  const im = 2 * xi * wi * w;
  const d = re * re + im * im;
  return [re / d, -im / d];
};

/** Eq. (19); d^L_kl = x_l − x_k, so waves travel from support 1 towards support 3. */
export function coherency(w: number, k: number, l: number, spec: CoherencyCase, inp: MsrsInput): Complex {
  if (spec.coherent || k === l) return [1, 0];
  if (spec.independent) return [0, 0];
  const dl = inp.supportX[l] - inp.supportX[k];
  const magnitude = Math.exp(-(((spec.alphaOverVs ?? 0) * w * Math.abs(dl)) ** 2));
  const phase = spec.vApp ? w * dl / spec.vApp : 0;
  return [magnitude * Math.cos(phase), magnitude * Math.sin(phase)];
}

/** The nodes and weights of logIntegral (weight includes dω = ω d ln ω), so integrands can be tabulated once. */
function logGrid(lo = 1e-3, hi = 3000, panels = 3000) {
  const a = Math.log(lo);
  const h = (Math.log(hi) - a) / panels;
  const w = new Float64Array(panels * GL5.length);
  const weight = new Float64Array(panels * GL5.length);
  for (let q = 0; q < panels; q++) {
    const mid = a + (q + 0.5) * h;
    GL5.forEach(([x, wt], g) => {
      const at = q * GL5.length + g;
      w[at] = Math.exp(mid + 0.5 * h * x);
      weight[at] = wt * 0.5 * h * w[at];
    });
  }
  return { w, weight };
}

let grid: ReturnType<typeof logGrid> | null = null;
const psdTables = new WeakMap<MsrsInput, Float64Array>();

/** Eqs. (13)–(16) with the cross PSDs of Eqs. (20)–(22), integrated over ω ≥ 0 (twice the real part). */
export function correlations(omega: number[], spec: CoherencyCase, inp: MsrsInput): Correlations {
  grid ??= logGrid();
  const { w, weight } = grid;
  const N = w.length;
  let G = psdTables.get(inp);
  if (!G) { G = Float64Array.from(w, v => psd(v, inp)); psdTables.set(inp, G); }
  const n = omega.length;
  const supports = inp.supportX.length;
  const range = (m: number) => Array.from({ length: m }, (_, i) => i);
  const H = omega.map(wi => {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let q = 0; q < N; q++) { const h = transfer(w[q], wi, inp.xi); re[q] = h[0]; im[q] = h[1]; }
    return { re, im };
  });
  const C = range(supports).map(k => range(supports).map(l => {
    const re = new Float64Array(N), im = new Float64Array(N);
    for (let q = 0; q < N; q++) { const c = coherency(w[q], k, l, spec, inp); re[q] = c[0]; im[q] = c[1]; }
    return { re, im };
  }));
  const sum = (f: (q: number) => number) => { let t = 0; for (let q = 0; q < N; q++) t += weight[q] * f(q); return t; };
  const su = Math.sqrt(displacementVariance(inp));
  const ss = H.map(({ re, im }) => Math.sqrt(2 * sum(q => (re[q] ** 2 + im[q] ** 2) * G[q])));
  const uu = range(supports).map(k => range(supports).map(l => 2 * sum(q => C[k][l].re[q] * G[q] / w[q] ** 4) / su ** 2));
  const us = range(supports).map(k => range(supports).map(l => range(n).map(j => {
    const { re, im } = H[j], c = C[k][l];
    return 2 * sum(q => -(re[q] * c.re[q] + im[q] * c.im[q]) * G[q] / (w[q] * w[q])) / (su * ss[j]);
  })));
  // Swapping (k, i) with (l, j) conjugates the integrand, so the real part, and the coefficient, is the same.
  const sss = range(supports).map(() => range(supports).map(() => range(n).map(() => new Array<number>(n).fill(0))));
  for (let k = 0; k < supports; k++) for (let i = 0; i < n; i++) for (let l = 0; l < supports; l++) for (let j = 0; j < n; j++) {
    if (l * n + j < k * n + i) continue;
    const ar = H[i].re, ai = H[i].im, br = H[j].re, bi = H[j].im, cr = C[k][l].re, ci = C[k][l].im;
    let t = 0;
    for (let q = 0; q < N; q++) {
      const pr = ar[q] * br[q] + ai[q] * bi[q];
      const pi = ai[q] * br[q] - ar[q] * bi[q];
      t += weight[q] * ((pr * cr[q] - pi * ci[q]) * G[q]);
    }
    sss[k][l][i][j] = sss[l][k][j][i] = 2 * t / (ss[i] * ss[j]);
  }
  return { uu, us, ss: sss };
}

/**
 * Eq. (25) for each response q: a[k][q] effective influence factors, b[q][k][i] effective participation
 * factors. `crossSign` is +1 for the cross term as Eqs. (15) and (21) give it, −1 for the sign that
 * reproduces the paper's Tables VI, VIII and IX.
 */
export function peaks(a: number[][], b: number[][][], omega: number[], corr: Correlations, inp: MsrsInput, crossSign = -1): Peak[] {
  const umax = inp.peakGroundDisplacement;
  const D = omega.map(w => displacementSpectrum(w, inp));
  const supports = a.length;
  const n = omega.length;
  return b.map((bq, q) => {
    let s1 = 0;
    let s2 = 0;
    let s3 = 0;
    for (let k = 0; k < supports; k++) for (let l = 0; l < supports; l++) {
      s1 += a[k][q] * a[l][q] * corr.uu[k][l] * umax * umax;
      for (let j = 0; j < n; j++) s2 += 2 * crossSign * a[k][q] * bq[l][j] * corr.us[k][l][j] * umax * D[j];
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s3 += bq[k][i] * bq[l][j] * corr.ss[k][l][i][j] * D[i] * D[j];
    }
    const total = s1 + s2 + s3;
    return { total: Math.sqrt(total), ss: s1 / total, sd: s2 / total, dd: s3 / total };
  });
}
