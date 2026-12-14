/**
 * Floor response spectra with oscillator–structure interaction (Igusa and Der Kiureghian 1985):
 * the perturbation formulas for the composite modal properties, Eqs. (1), (3) and (4), checked
 * against the exact eigenvalues of the tuned pair, and the mean peak oscillator acceleration from the
 * exact composite frequency response under a Kanai–Tajimi input with the peak factors of Eqs. (22)–(23).
 */

export type PrimaryMode = { omega: number; zeta: number; mass: number; phi: number; gamma: number };
export type Oscillator = { omega: number; zeta: number; mass: number };
type C = [number, number];
const add = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];
const sub = (a: C, b: C): C => [a[0] - b[0], a[1] - b[1]];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a: C, b: C): C => { const d = b[0] * b[0] + b[1] * b[1]; return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d]; };
const csqrt = ([x, y]: C): C => { const r = Math.hypot(x, y); const re = Math.sqrt((r + x) / 2); const im = Math.sign(y || 1) * Math.sqrt((r - x) / 2); return [re, im]; };
const sgn = (v: number) => (v < 0 ? -1 : 1);

/** Eqs. (1a)–(1c), (3), (4): composite frequencies and damping of structure mode i and the oscillator. */
export function perturbation(mode: PrimaryMode, osc: Oscillator) {
  const wa = (mode.omega + osc.omega) / 2;
  const beta = (mode.omega - osc.omega) / wa;
  const gamma = mode.phi ** 2 * osc.mass / mode.mass;
  const inner: C = [beta, mode.omega / wa * mode.zeta - osc.omega / wa * osc.zeta];
  const z = csqrt(add([gamma, 0], mul(inner, inner)));
  const s = sgn(beta);
  const wi = wa * (1 + 0.5 * s * z[0]);
  const we = wa * (1 - 0.5 * s * z[0]);
  const base = mode.omega / wa * mode.zeta + osc.omega / wa * osc.zeta;
  return { beta, gamma, structure: { omega: wi, zeta: wa / (2 * wi) * (base + s * z[1]) }, oscillator: { omega: we, zeta: wa / (2 * we) * (base - s * z[1]) } };
}

/** Roots of a polynomial with real coefficients (highest first) by Durand–Kerner iteration. */
export function roots(coefficients: number[]): C[] {
  const n = coefficients.length - 1;
  const c = coefficients.map(v => v / coefficients[0]);
  let z: C[] = Array.from({ length: n }, (_, k) => { const r = 0.4 + 0.9 * k; return [r * Math.cos(0.4 + 1.7 * k), r * Math.sin(0.4 + 1.7 * k)] as C; });
  const scale = Math.max(...c.slice(1).map((v, k) => Math.abs(v) ** (1 / (k + 1))));
  z = z.map(([a, b]) => [a * scale, b * scale]);
  const evaluate = (x: C) => c.reduce<C>((acc, v) => add(mul(acc, x), [v, 0]), [0, 0]);
  for (let it = 0; it < 500; it++) {
    let moved = 0;
    z = z.map((zi, i) => {
      let den: C = [1, 0];
      z.forEach((zj, j) => { if (j !== i) den = mul(den, sub(zi, zj)); });
      const step = div(evaluate(zi), den);
      moved = Math.max(moved, Math.hypot(step[0], step[1]) / Math.max(1, Math.hypot(zi[0], zi[1])));
      return sub(zi, step);
    });
    if (moved < 1e-15) break;
  }
  return z;
}

/** Exact frequencies and damping ratios of the two-degree-of-freedom pair (structure mode + oscillator), sorted by frequency. */
export function exactPair(mode: PrimaryMode, osc: Oscillator) {
  const [mi, me, phi] = [mode.mass, osc.mass, mode.phi];
  const [ki, ci] = [mode.omega ** 2 * mi, 2 * mode.zeta * mode.omega * mi];
  const [ke, ce] = [osc.omega ** 2 * me, 2 * osc.zeta * osc.omega * me];
  const [k11, c11] = [ki + ke * phi * phi, ci + ce * phi * phi];
  const poly = [mi * me, mi * ce + me * c11, mi * ke + me * k11 + c11 * ce - ce * ce * phi * phi,
    c11 * ke + k11 * ce - 2 * ce * ke * phi * phi, k11 * ke - ke * ke * phi * phi];
  return roots(poly).filter(r => r[1] > 0).map(r => ({ omega: Math.hypot(r[0], r[1]), zeta: -r[0] / Math.hypot(r[0], r[1]) })).sort((a, b) => a.omega - b.omega);
}

export type Input = { omegaG: number; zetaG: number; tau: number };
export const kanaiTajimi = (w: number, { omegaG, zetaG }: Input) => {
  const r = w / omegaG;
  return (1 + 4 * zetaG * zetaG * r * r) / ((1 - r * r) ** 2 + 4 * zetaG * zetaG * r * r);
};

const GL5 = [[-0.906179845938664, 0.236926885056189], [-0.538469310105683, 0.478628670499366], [0, 0.568888888888889],
  [0.538469310105683, 0.478628670499366], [0.906179845938664, 0.236926885056189]];

export function moments(f: (w: number) => number, lo = 0.01, hi = 2000, panels = 1500): [number, number, number] {
  const a = Math.log(lo);
  const h = (Math.log(hi) - a) / panels;
  const m: [number, number, number] = [0, 0, 0];
  for (let q = 0; q < panels; q++) {
    const mid = a + (q + 0.5) * h;
    for (const [x, wt] of GL5) {
      const w = Math.exp(mid + 0.5 * h * x);
      const v = wt * 0.5 * h * f(w) * w;
      m[0] += v; m[1] += v * w; m[2] += v * w * w;
    }
  }
  return m;
}

/** Eqs. (22)–(23): mean peak factor from the first three spectral moments. */
export function peakFactor([l0, l1, l2]: [number, number, number], tau: number): number {
  const nu = Math.sqrt(l2 / l0) / Math.PI;
  const delta = Math.sqrt(Math.max(0, 1 - l1 * l1 / (l0 * l2)));
  const nuTau = delta <= 0.1 ? Math.max(2.1, 2 * delta * nu * tau) : delta <= 0.69 ? (1.63 * delta ** 0.45 - 0.38) * nu * tau : nu * tau;
  const root = Math.sqrt(2 * Math.log(nuTau));
  return root + 0.5772 / root;
}

/**
 * |FRF|² of the oscillator's total acceleration for unit ground acceleration, with the oscillator
 * attached to the floor whose mode-shape components are `phi`. `interaction` false ignores the force the
 * oscillator returns to the structure (the conventional, cascaded spectrum).
 */
export function oscillatorFrf(w: number, modes: PrimaryMode[], osc: Oscillator, interaction: boolean): number {
  let P: C = [0, 0];
  let Q: C = [0, 0];
  for (const m of modes) {
    const h = div([1, 0], [m.mass * (m.omega ** 2 - w * w), 2 * m.zeta * m.omega * m.mass * w]);
    P = add(P, mul([m.gamma * m.phi, 0], h));
    Q = add(Q, mul([m.phi * m.phi, 0], h));
  }
  const Z: C = [osc.mass * osc.omega ** 2, 2 * osc.zeta * osc.omega * osc.mass * w];
  const A: C = add([-osc.mass * w * w, 0], Z);
  let x: C;
  if (interaction) {
    const onePlus = add([1, 0], mul(Z, Q));
    const coeff = sub(A, div(mul(Z, mul(Z, Q)), onePlus));
    const rhs = add([-osc.mass, 0], mul(Z, div(mul([-1, 0], P), onePlus)));
    x = div(rhs, coeff);
  } else {
    const u9: C = mul([-1, 0], P);
    x = div(add([-osc.mass, 0], mul(Z, u9)), A);
  }
  const total = add(mul([-w * w, 0], x), [1, 0]);
  return total[0] ** 2 + total[1] ** 2;
}

/** Mean peak oscillator acceleration over the mean peak ground acceleration (ground moments up to 25 Hz). */
export function floorSpectrum(modes: PrimaryMode[], osc: Oscillator, input: Input, interaction: boolean): number {
  const response = moments(w => oscillatorFrf(w, modes, osc, interaction) * kanaiTajimi(w, input));
  const ground = moments(w => kanaiTajimi(w, input), 0.01, 2 * Math.PI * 25);
  return peakFactor(response, input.tau) * Math.sqrt(response[0]) / (peakFactor(ground, input.tau) * Math.sqrt(ground[0]));
}
