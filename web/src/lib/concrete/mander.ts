/**
 * Mander, Priestley and Park (1988), "Theoretical stress–strain model for confined concrete":
 * the strength two confining stresses give the concrete and the curve it follows. MPa.
 */
export const MANDER = {
  ecCoefficient: 5000,
  epsCo: 0.002,
  peakStrainFactor: 5,
  eq29: { a: -1.254, b: 2.254, c: 7.94, d: 2 },
  /** The tensile meridian of the five-parameter surface, fitted to the paper's Fig. 4. */
  surface: { b0: 0.680682, b1: -0.064773 },
  /** The strain at which unconfined cover carries nothing. */
  spalling: 0.005,
} as const;

/** a0, a1, a2 of the compressive meridian tau/f'co = a0 + a1 s + a2 s^2 that is Eq. 29, and its apex. */
export function compressiveMeridian() {
  const a = -MANDER.eq29.a;
  const b = MANDER.eq29.b;
  const c = MANDER.eq29.c;
  const r2 = Math.SQRT2;
  const a2 = (-9 * r2) / (b * b * c);
  const a1 = -r2 - (2 * a2 * a) / 3;
  const a0 = ((a1 + r2) ** 2 - (4 * b * b * a2 * a2) / 9) / (4 * a2);
  const apex = (-a1 - Math.sqrt(a1 * a1 - 4 * a2 * a0)) / (2 * a2);
  return { a0, a1, a2, apex };
}

const MERIDIAN = compressiveMeridian();

function invariants(s1: number, s2: number, s3: number): [number, number, number] {
  const q = Math.sqrt((s1 - s2) ** 2 + (s2 - s3) ** 2 + (s3 - s1) ** 2);
  return [(s1 + s2 + s3) / 3, q / 3, q > 0 ? (2 * s1 - s2 - s3) / (Math.SQRT2 * q) : 1];
}

function williamWarnke(tc: number, tt: number, cosTheta: number): number {
  const c2 = cosTheta * cosTheta;
  const d = tc * tc - tt * tt;
  return (2 * tc * d * cosTheta + tc * (2 * tt - tc) * Math.sqrt(4 * d * c2 + 5 * tt * tt - 4 * tt * tc)) / (4 * d * c2 + (tc - 2 * tt) ** 2);
}

function outside(s1: number, s2: number, s3: number): boolean {
  const { a0, a1, a2, apex } = MERIDIAN;
  const { b0, b1 } = MANDER.surface;
  const [s, tau, cth] = invariants(s1, s2, s3);
  const d = apex - s;
  return tau > williamWarnke(a0 + a1 * s + a2 * s * s, b0 * d + b1 * d * d, cth);
}

function edge(state: (v: number) => [number, number, number], lo: number, hi: number): number {
  for (let k = 0; k < 100; k++) {
    const mid = 0.5 * (lo + hi);
    if (outside(...state(mid))) hi = mid;
    else lo = mid;
  }
  return 0.5 * (lo + hi);
}

/** f'cc/f'co on the five-parameter surface for the confining stress ratios p1 <= p2 (Fig. 4; Eq. 29 when equal). */
export const strengthRatio = (p1: number, p2: number): number => edge((y) => [-p1, -p2, -y], p2, 6);

/** The uniaxial tensile strength and the equal biaxial compressive strength the surface implies, over f'co. */
export const surfaceStrengths = (): { tension: number; biaxial: number } => ({ tension: edge((v) => [v, 0, 0], 0, 1), biaxial: edge((v) => [0, -v, -v], 0, 3) });

export const eq29 = (p: number) => MANDER.eq29.a + MANDER.eq29.b * Math.sqrt(1 + MANDER.eq29.c * p) - MANDER.eq29.d * p;

/** The initial modulus, the strain at f'cc and Popovics' exponent (Eqs. 5 to 7). */
export function curveConstants(fco: number, fcc: number, epsCo: number = MANDER.epsCo) {
  const ec = MANDER.ecCoefficient * Math.sqrt(fco);
  const epsCC = epsCo * (1 + MANDER.peakStrainFactor * (fcc / fco - 1));
  return { ec, epsCC, r: ec / (ec - fcc / epsCC) };
}

export const popovics = (fcc: number, epsCC: number, r: number, eps: number): number => {
  const x = eps / epsCC;
  return (fcc * x * r) / (r - 1 + x ** r);
};
