/**
 * Multicomponent response spectrum rules: CQC3 of Menun and Der Kiureghian (1998), Eqs. (6)–(9), the
 * percentage rules it replaces, and the elliptical envelope of a response vector of Menun and
 * Der Kiureghian (2000), Eqs. (17)–(23).
 */

/** Equal-damping CQC correlation (Wilson, Der Kiureghian and Bayo 1981). */
export function rhoCqc(wi: number, wj: number, xi: number): number {
  const r = wj / wi;
  return 8 * xi * xi * (1 + r) * r ** 1.5 / ((1 - r * r) ** 2 + 4 * xi * xi * r * (1 + r) ** 2);
}

export function quadratic(a: number[], b: number[], omega: number[], xi: number): number {
  let s = 0;
  for (let i = 0; i < a.length; i++) for (let j = 0; j < b.length; j++) s += rhoCqc(omega[i], omega[j], xi) * a[i] * b[j];
  return s;
}

export type Components = { r1: number[]; r2: number[] };
export type Terms = { R1sq: number; R2sq: number; R12: number };

/** R₁², R̃₂² and R̃₁₂ of Eq. (5) with the same spectrum along both structure axes (R̃ of Eqs. 8–9). */
export function terms({ r1, r2 }: Components, omega: number[], xi: number): Terms {
  return { R1sq: quadratic(r1, r1, omega, xi), R2sq: quadratic(r2, r2, omega, xi), R12: quadratic(r1, r2, omega, xi) };
}

/** Eq. (8) without the vertical component: θ is the angle of the major principal axis from structure axis 1, counterclockwise. */
export function cqc3(t: Terms, theta: number, gamma: number): number {
  const s = Math.sin(theta);
  const c = Math.cos(theta);
  return Math.sqrt(t.R1sq + gamma * gamma * t.R2sq - (1 - gamma * gamma) * (t.R1sq - t.R2sq) * s * s + 2 * (1 - gamma * gamma) * t.R12 * s * c);
}

/** Eq. (9): the orientation that maximises Eq. (8), in [0, π). */
export function criticalAngle(t: Terms): number {
  const half = 0.5 * Math.atan2(2 * t.R12, t.R1sq - t.R2sq);
  const candidates = [half, half + Math.PI / 2].map(a => ((a % Math.PI) + Math.PI) % Math.PI);
  return candidates.reduce((best, a) => cqc3(t, a, 0) > cqc3(t, best, 0) ? a : best);
}

/** Independent of Eq. (8): CQC along each principal axis, the two uncorrelated components combined by SRSS. */
export function rotatedInput({ r1, r2 }: Components, omega: number[], xi: number, theta: number, gamma: number): number {
  const along = (dx: number, dy: number) => r1.map((v, i) => v * dx + r2[i] * dy);
  const major = along(Math.cos(theta), Math.sin(theta));
  const minor = along(-Math.sin(theta), Math.cos(theta));
  return Math.sqrt(quadratic(major, major, omega, xi) + gamma * gamma * quadratic(minor, minor, omega, xi));
}

/** SRSS, 30% and 40% rules as practice applies them: principal axes taken along the structure axes. */
export function percentageRules(t: Terms, gamma: number) {
  const R1 = Math.sqrt(t.R1sq);
  const R2 = gamma * Math.sqrt(t.R2sq);
  const rule = (f: number) => Math.max(R1 + f * R2, f * R1 + R2);
  return { srss: Math.hypot(R1, R2), p30: rule(0.3), p40: rule(0.4) };
}

/** Response matrix X of Eq. (14) for a vector of responses, input at orientation θ with ratio γ. */
export function responseMatrix(vectors: Components[], omega: number[], xi: number, theta: number, gamma: number): number[][] {
  const rotate = ({ r1, r2 }: Components, dx: number, dy: number) => r1.map((v, i) => v * dx + r2[i] * dy);
  const major = vectors.map(v => rotate(v, Math.cos(theta), Math.sin(theta)));
  const minor = vectors.map(v => rotate(v, -Math.sin(theta), Math.cos(theta)));
  return vectors.map((_, r) => vectors.map((__, s) => quadratic(major[r], major[s], omega, xi) + gamma * gamma * quadratic(minor[r], minor[s], omega, xi)));
}

/** Eq. (21): points x = Xα / √(αᵀXα) of the elliptical envelope of a two-component response vector. */
export function ellipse(X: number[][], points = 72): [number, number][] {
  return Array.from({ length: points + 1 }, (_, k) => {
    const a = 2 * Math.PI * k / points;
    const alpha = [Math.cos(a), Math.sin(a)];
    const xa = [X[0][0] * alpha[0] + X[0][1] * alpha[1], X[1][0] * alpha[0] + X[1][1] * alpha[1]];
    const norm = Math.sqrt(alpha[0] * xa[0] + alpha[1] * xa[1]);
    return [xa[0] / norm, xa[1] / norm];
  });
}

/** Eq. (17): the peak of the projection αᵀx, the support function of the envelope. */
export function projectionPeak(X: number[][], alpha: [number, number]): number {
  return Math.sqrt(alpha[0] * (X[0][0] * alpha[0] + X[0][1] * alpha[1]) + alpha[1] * (X[1][0] * alpha[0] + X[1][1] * alpha[1]));
}
