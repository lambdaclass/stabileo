import { benchmark, components, type Response, type Run } from '../menunDerKiureghian/benchmark';
import { quadratic, terms, type Terms } from '../spectra/multicomponent';

export { ABUTMENTS, projection, recompute, RESPONSES, type Response, type Run } from '../menunDerKiureghian/benchmark';
export const GAMMAS = [0.25, 0.5, 0.87, 1];
export const NUS = Array.from({ length: 13 }, (_, k) => 15 * k);
export const FAULT = { a: 70, d: 20, l: 100 };

export const responseTerms = (run: Run, response: Response): Terms => terms(components(run, response), run.omega, benchmark.xi);

/** The same three sums with the modal correlation dropped (ρᵢⱼ = δᵢⱼ): the SRSS rule over modes. */
export function srssTerms(run: Run, response: Response): Terms {
  const { r1, r2 } = components(run, response);
  const dot = (a: number[], b: number[]) => a.reduce((s, v, i) => s + v * b[i], 0);
  return { R1sq: dot(r1, r1), R2sq: dot(r2, r2), R12: dot(r1, r2) };
}

/** Eq. (22) without the vertical component; θ is measured as in the paper, opposite to the sense of the 1998 page. */
export function eq22(t: Terms, theta: number, gamma: number): number {
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  const g = 1 - gamma * gamma;
  return Math.sqrt(t.R1sq + gamma * gamma * t.R2sq - g * (t.R1sq - t.R2sq) * s * s - 2 * g * t.R12 * s * c);
}

const best = (t: Terms, root: number, gamma: number) => {
  const wrap = (a: number) => ((a % Math.PI) + Math.PI) % Math.PI;
  const [a, b] = [wrap(root), wrap(root + Math.PI / 2)];
  return eq22(t, a, gamma) >= eq22(t, b, gamma) ? a : b;
};

/** Eq. (23): the critical angle, the same for every γ. */
export const eq23 = (t: Terms) => best(t, -0.5 * Math.atan(2 * t.R12 / (t.R1sq - t.R2sq)), 0);

/** Eq. (24), Wilson and Button's critical angle as the paper restates it; at γ = 1 every angle gives the same response. */
export function eq24(t: Terms, gamma: number): number {
  if (gamma >= 1) return eq23(t);
  return best(t, 0.5 * Math.atan(2 * (1 + gamma * gamma) * Math.sqrt(t.R1sq * t.R2sq) / ((1 - gamma * gamma) * (t.R1sq - t.R2sq))), gamma);
}

/** Eq. (25): root mean square of Eq. (22) over a random orientation with h₁ = E[sin²Θ], h₂ = E[sin Θ cos Θ]. */
export function eq25(t: Terms, gamma: number, h1: number, h2: number): number {
  const g = 1 - gamma * gamma;
  return Math.sqrt(t.R1sq + gamma * gamma * t.R2sq - h1 * g * (t.R1sq - t.R2sq) - 2 * h2 * g * t.R12);
}

/** Eqs. (26)–(27): h₁ and h₂ for an epicentre uniform along the fault of Fig. 6, ν in radians. */
export function faultH(nu: number, { a, d, l } = FAULT): [number, number] {
  const log = Math.log((d * d + a * a) / (d * d + (l - a) ** 2));
  const atan = Math.atan(a / d) + Math.atan((l - a) / d);
  return [
    Math.cos(nu) ** 2 + d / (2 * l) * log * Math.sin(2 * nu) - d / l * atan * Math.cos(2 * nu),
    0.5 * Math.sin(2 * nu) - d / (2 * l) * log * Math.cos(2 * nu) - d / l * atan * Math.sin(2 * nu),
  ];
}

export { quadratic };
