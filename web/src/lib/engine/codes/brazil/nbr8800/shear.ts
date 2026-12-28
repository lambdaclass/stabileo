import type { SteelDesignParams } from '../../argentina/cirsoc301';
import { doubleAngle } from './angle';
import { GAMMA_A1, line, note, round, type NbrSection, type Steps } from './section';

export interface ShearStrength { Vrd: number; Cv: number; clause: string }

/** VRd/VRd,pl of 5.4.3.1.1. */
export function shearFactor(lambda: number, kv: number, E: number, fy: number): number {
  const lp = 1.1 * Math.sqrt(kv * E / fy), lr = 1.37 * Math.sqrt(kv * E / fy);
  return lambda <= lp ? 1 : lambda <= lr ? lp / lambda : 1.24 * (lp / lambda) ** 2;
}

function plate(Aw: number, lambda: number, kv: number, s: Pick<NbrSection, 'E' | 'fy'>, clause: string, steps: Steps): ShearStrength {
  const Cv = shearFactor(lambda, kv, s.E, s.fy), Vrd = Cv * 0.6 * Aw * s.fy / GAMMA_A1 / 1e3;
  steps.push(note('v.plate', { lam: round(lambda, 1), kv, lp: round(1.1 * Math.sqrt(kv * s.E / s.fy), 1), lr: round(1.37 * Math.sqrt(kv * s.E / s.fy), 1), Cv: round(Cv) }));
  steps.push(line('VRd', `Cv·0.60·Aw·fy/γa1, Aw = ${round(Aw, 0)} mm²`, Vrd, 'kN', 1));
  return { Vrd, Cv, clause };
}

/** The elastic shear stress of 5.5.2.3-b, its peak `k` times the mean. */
function elastic(A: number, k: number, fy: number, steps: Steps): ShearStrength {
  const Vrd = 0.6 * fy * A / k / GAMMA_A1 / 1e3;
  steps.push(line('VRd', `0.60·fy·A/(${round(k, 2)}·γa1), A = ${round(A, 0)} mm²`, Vrd, 'kN', 1));
  return { Vrd, Cv: 1, clause: '5.5.2.3' };
}

function roundTube(p: SteelDesignParams, s: NbrSection, steps: Steps): ShearStrength {
  const dt = s.d / s.tw, Lv = Math.max(p.L * 1e3, s.d);
  const cr = Math.min(0.6 * s.fy, Math.max(1.6 * s.E / (Math.sqrt(Lv / s.d) * dt ** 1.25), 0.78 * s.E / dt ** 1.5));
  const Vrd = 0.5 * cr * s.A / GAMMA_A1 / 1e3;
  steps.push(line('τcr', `D/t = ${round(dt, 1)}, Lv = ${round(Lv / 1e3, 2)} m`, cr, 'MPa', 1), line('VRd', '0.50·τcr·Ag/γa1', Vrd, 'kN', 1));
  return { Vrd, Cv: cr / (0.6 * s.fy), clause: '5.4.3.6' };
}

export function shearStrength(p: SteelDesignParams, s: NbrSection, axis: 'strong' | 'weak', steps: Steps): ShearStrength {
  const strong = axis === 'strong';
  switch (s.family) {
    case 'I': case 'U':
      return strong ? plate(s.d * s.tw, s.h / s.tw, 5.34, s, '5.4.3.1', steps)
        : plate(2 * s.bf * s.tf, (s.family === 'I' ? s.bf / 2 : s.bf) / s.tf, 1.2, s, '5.4.3.5', steps);
    case 'RHS': { const h = strong ? s.h : s.bf - 4 * s.tf; return plate(2 * h * s.tf, h / s.tf, 5, s, '5.4.3.2', steps); }
    case 'box': { const [h, t] = strong ? [s.h, s.tw] : [s.bf - 2 * s.tw, s.tf]; return plate(2 * h * t, h / t, 5, s, '5.4.3.2', steps); }
    case 'T': return strong ? plate(s.d * s.tw, s.d / s.tw, 1.2, s, '5.4.3.3', steps) : plate(s.bf * s.tf / 1.5, s.bf / 2 / s.tf, 1.2, s, '5.5.2.3', steps);
    case 'CHS': return roundTube(p, s, steps);
    case 'rod': case 'solid': return elastic(s.A, s.family === 'rod' ? 4 / 3 : 1.5, s.fy, steps);
  }
}

/** Angles: 5.4.3.4 for a pair along its webs; a single one on its short leg, the elastic peak of a rectangle. */
export function angleShear(p: SteelDesignParams, steps: Steps): ShearStrength | null {
  const m = { E: p.E, fy: p.Fy };
  if (!p.angle) return null;
  if (p.shape === '2L') {
    const a = doubleAngle(p.angle);
    return a && plate(2 * Math.min(a.web, a.out) * a.g.t, Math.max(a.web, a.out) / a.g.t, 1.2, m, '5.4.3.4', steps);
  }
  const b = p.angle.legShort * 1e3, t = p.angle.t * 1e3;
  return plate(b * t / 1.5, p.angle.legLong * 1e3 / t, 1.2, m, '5.5.2.3', steps);
}

/** TRd of 5.5.2.1, kN·m; null for a wall 5.5.2.1.3 does not reach. */
export function torsionStrength(p: SteelDesignParams, s: NbrSection, steps: Steps): number | null {
  if (s.family === 'CHS') {
    const dt = s.d / s.tw, WT = Math.PI * (s.d - s.tw) ** 2 * s.tw / 2, L = p.L * 1e3;
    const cr = Math.min(0.6 * s.fy, Math.max(1.23 * s.E / (dt ** 1.25 * Math.sqrt(L / s.d)), 0.6 * s.E / dt ** 1.5)), T = WT * cr / GAMMA_A1 / 1e6;
    steps.push(line('TRd', `WT·τcr/γa1, WT = ${round(WT / 1e3, 1)} cm³`, T, 'kN·m', 2));
    return T;
  }
  const t = s.tf, WT = 2 * (s.bf - t) * (s.d - t) * t - 4.5 * (4 - Math.PI) * t ** 3, r = Math.sqrt(s.E / s.fy);
  const ht = Math.max(s.h, s.bf - 4 * t) / t;
  if (ht > 260) return null;
  const f = ht <= 2.45 * r ? 0.6 * s.fy : ht <= 3.07 * r ? 0.6 * s.fy * 2.45 * r / ht : 0.46 * Math.PI ** 2 * s.E / ht ** 2;
  const T = WT * f / GAMMA_A1 / 1e6;
  steps.push(line('TRd', `WT·τ/γa1, WT = ${round(WT / 1e3, 1)} cm³, h/t = ${round(ht, 1)}`, T, 'kN·m', 2));
  return T;
}
