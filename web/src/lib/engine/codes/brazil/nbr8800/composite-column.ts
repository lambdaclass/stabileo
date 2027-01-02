/** Composite columns by NBR 8800:2024 Annex M, design model I (M.5.2): filled tubes and fully encased shapes. */
import type { SteelShape } from '../../../design/materials/composite';
import { linearMoment, plasticMoment, sectionStrips, steelPlasticMoment, type Axis, type ColumnSpec } from './composite-section';
import { chiOf, GAMMA_A1 } from './section';

export const E_STEEL = 200000;
export const GAMMA_C = 1.4, GAMMA_S = 1.15;
export const etaC = (fck: number): number => Math.min(1, Math.cbrt(40 / fck));
/** Ec of 4.6.3.1-b, MPa, for granite or gneiss. NBR 6118 raises the 0.85 with fck; this standard does not. */
export const secantModulus = (fck: number): number => 0.85 * (fck <= 50 ? 5600 * Math.sqrt(fck) : 21500 * Math.cbrt(fck / 10 + 1.25));

export type WallClass = 'compact' | 'semicompact' | 'slender' | 'beyond';
export interface Wall { lambda: number; lp: number; lr: number; class: WallClass; reach: number }

function wall(lambda: number, lp: number, lr: number, top: number): Wall {
  return { lambda, lp, lr, reach: (lambda - lp) / (lr - lp), class: lambda <= lp ? 'compact' : lambda > top ? 'beyond' : lambda <= lr ? 'semicompact' : 'slender' };
}

/** Table M.1; `axis` absent for axial force. A shape encased in concrete is compact (M.1.4.1). */
export function wallClass(s: SteelShape, spec: ColumnSpec, axis?: Axis): Wall {
  if (spec.kind === 'encased') return wall(0, 1, 2, 3);
  const t = s.t!;
  if (s.kind === 'CHS') { const k = E_STEEL / s.fy; return axis ? wall(s.h / t, 0.09 * k, 0.31 * k, 0.31 * k) : wall(s.h / t, 0.15 * k, 0.19 * k, 0.31 * k); }
  const r = Math.sqrt(E_STEEL / s.fy);
  if (!axis) return wall(Math.max(s.b, s.h) / t, 2.26 * r, 3 * r, 5 * r);
  const [flange, web] = axis === 'strong' ? [s.b, s.h] : [s.h, s.b];
  const f = wall(flange / t, 2.26 * r, 3 * r, 5 * r), w = wall(web / t, 3 * r, 5.7 * r, 5.7 * r);
  return w.class === 'beyond' || w.reach > f.reach ? w : f;
}

interface Areas { aa: number; ac: number; as: number }
function areas(s: SteelShape, spec: ColumnSpec): Areas {
  const aa = s.a * 1e6;
  if (spec.kind === 'encased') { const as = (spec.rebar?.as ?? 0) * 1e6; return { aa, as, ac: spec.b * spec.h * 1e6 - aa - as }; }
  const t = s.t!;
  return { aa, as: 0, ac: 1e6 * (s.kind === 'CHS' ? Math.PI * (s.h - 2 * t) ** 2 / 4 : (s.b - 2 * t) * (s.h - 2 * t)) };
}

/** Np of M.4, N: with the partial factors Np,Rd, with ones Np,R. */
function sectionAxial(s: SteelShape, spec: ColumnSpec, A: Areas, w: Wall, g: { a: number; c: number; s: number }): { np: number; npl: number; steel: number } {
  const fy = s.fy / g.a, fc = spec.fc / g.c, filled = spec.kind === 'filled', round = s.kind === 'CHS';
  const fc1 = (filled && round ? 0.95 : 0.85) * (filled ? 1 : etaC(spec.fc)) * fc, fc2 = 0.7 * fc;
  const steel = A.aa * fy, npl = steel + A.ac * fc1 + (spec.kind === 'encased' ? A.as * (spec.rebar?.fy ?? 0) / g.s : 0);
  if (w.class === 'compact') return { np: npl, npl, steel };
  if (w.class === 'semicompact') return { np: npl - (npl - steel - fc2 * A.ac) * w.reach ** 2, npl, steel };
  const cr = round ? 0.72 * fy / (w.lambda * s.fy / E_STEEL) ** 0.2 : 9 * E_STEEL / (w.lambda ** 2 * g.a);
  return { np: Math.min(cr, fy) * A.aa + fc2 * A.ac, npl, steel };
}

export interface AxisStrength { wall: Wall; Ne: number; lambda0: number; chi: number; Nrd: number; Mrd: number; Mpl: number; hn: number; steelM: number }
export interface ColumnStrength {
  wall: Wall; Ec: number; alphaC: number; NpRd: number; NplRd: number; NpR: number; delta: number; lambdaLim: number; Ntrd: number;
  steelShare: number; rebarShare: number; axes: Record<Axis, AxisStrength>; Nrd: number;
}

function momentStrength(s: SteelShape, spec: ColumnSpec, axis: Axis): Pick<AxisStrength, 'Mrd' | 'Mpl' | 'hn' | 'steelM' | 'wall'> {
  const st = sectionStrips(s, spec, axis), w = wallClass(s, spec, axis), filled = spec.kind === 'filled';
  const fyd = s.fy / GAMMA_A1, fcd = spec.fc / GAMMA_C;
  const { M: Mpl, hn } = plasticMoment(st, fyd, (filled && s.kind === 'CHS' ? 0.95 : 0.85) * (filled ? 1 : etaC(spec.fc)) * fcd);
  const steelM = steelPlasticMoment(st, fyd);
  if (w.class === 'compact') return { Mrd: Mpl, Mpl, hn, steelM, wall: w };
  if (w.class === 'semicompact') return { Mrd: Mpl - (Mpl - linearMoment(st, fyd, 0.7 * fcd, fyd, true)) * w.reach, Mpl, hn, steelM, wall: w };
  const cr = Math.min(fyd, 9 * E_STEEL / (w.lambda ** 2 * GAMMA_A1));
  return { Mrd: linearMoment(st, fyd, 0.7 * fcd, cr, false), Mpl, hn, steelM, wall: w };
}

export function columnStrength(s: SteelShape, spec: ColumnSpec, kl: Record<Axis, number>): ColumnStrength {
  const A = areas(s, spec), w = wallClass(s, spec), Ec = secantModulus(spec.fc), filled = spec.kind === 'filled';
  const design = sectionAxial(s, spec, A, w, { a: GAMMA_A1, c: GAMMA_C, s: GAMMA_S }), NpR = sectionAxial(s, spec, A, w, { a: 1, c: 1, s: 1 }).np;
  const share = (A.aa + A.as) / (A.aa + A.as + A.ac);
  const alphaC = filled ? Math.min(0.9, 0.45 + 3 * share) : Math.min(0.7, 0.25 + 3 * share);
  const gross = (axis: Axis) => {
    if (spec.kind === 'encased') return 1e12 * (axis === 'strong' ? spec.b * spec.h ** 3 : spec.h * spec.b ** 3) / 12 - 1e12 * (axis === 'strong' ? s.iy : s.iz);
    const t = 2 * s.t!, h = s.h - t, b = s.b - t;
    return 1e12 * (s.kind === 'CHS' ? Math.PI * h ** 4 / 64 : axis === 'strong' ? b * h ** 3 / 12 : h * b ** 3 / 12);
  };
  const along = (axis: Axis): AxisStrength => {
    const EI = E_STEEL * 1e12 * (axis === 'strong' ? s.iy : s.iz) + alphaC * Ec * gross(axis);
    const Ne = Math.PI ** 2 * EI / (kl[axis] * 1e3) ** 2, lambda0 = Math.sqrt(NpR / Ne), chi = chiOf(lambda0);
    return { ...momentStrength(s, spec, axis), Ne: Ne / 1e3, lambda0, chi, Nrd: chi * design.np / 1e3 };
  };
  const axes = { strong: along('strong'), weak: along('weak') };
  return {
    wall: w, Ec, alphaC, NpRd: design.np / 1e3, NplRd: design.npl / 1e3, NpR: NpR / 1e3, delta: design.steel / design.npl, axes,
    lambdaLim: 90 / Math.PI * Math.sqrt(NpR / (E_STEEL * (A.aa + A.as) + Ec * A.ac)), Ntrd: (design.steel + (spec.kind === 'encased' ? A.as * (spec.rebar?.fy ?? 0) / GAMMA_S : 0)) / 1e3,
    steelShare: A.aa / (A.aa + A.as + A.ac), rebarShare: A.as / A.ac, Nrd: Math.min(axes.strong.Nrd, axes.weak.Nrd),
  };
}

/** Mcc of M.3.3, kN·m: shrinkage and creep, zero up to λ0,lim. */
export function creepMoment(kind: ColumnSpec['kind'], ax: AxisStrength, lambdaLim: number, N: number, M: number, L: number): number {
  if (N <= 0 || ax.lambda0 <= lambdaLim) return 0;
  const room = ax.Ne / N - 0.45;
  return room <= 0 ? Infinity : (M + N * L / 300) * (Math.exp((kind === 'filled' ? 0.27 : 1.08) / room) - 1);
}
