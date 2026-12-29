import { slopeFactor, snowDensity, type RoofExposure, type ThermalCondition } from '../cirsoc104/snow';
import { figure9Hd } from '../cirsoc104/drift';
import type { Category, ClSnowInput } from './inputs';
import { N431 } from './refs';

export type Terrain = NonNullable<ClSnowInput['terrain']>;
/** Table 4, null where it prints N/A. */
export const CE: Readonly<Record<Terrain, Readonly<Record<RoofExposure, number | null>>>> = {
  B: { full: 0.9, partial: 1.0, sheltered: 1.2 },
  C: { full: 0.9, partial: 1.0, sheltered: 1.1 },
  D: { full: 0.8, partial: 0.9, sheltered: 1.0 },
  aboveTreeline: { full: 0.7, partial: 0.8, sheltered: null },
};
export const CT: Readonly<Record<ThermalCondition, number>> = { normal: 1.0, coldVentilated: 1.1, unheated: 1.2, greenhouse: 0.85 };
export const IMPORTANCE: Readonly<Record<Category, number>> = { I: 0.8, II: 1.0, III: 1.1, IV: 1.2 };

export const REF = {
  pf: N431('5.1', 'carga de nieve en techos planos'),
  ce: N431('Tabla 4', 'factor de exposición'),
  ct: N431('Tabla 2', 'factor térmico'),
  importance: N431('Tabla 3', 'factor de importancia'),
  minimum: N431('5.2', 'mínimos de pf con pendiente baja'),
  ps: N431('6.1', 'carga de nieve en techos inclinados'),
  cs: N431('Figura 1', 'factor de pendiente'),
  unbalanced: N431('8.2', 'sin balancear, dos aguas'),
  hd: N431('Figura 4', 'altura de la acumulación'),
  rain: N431('12', 'lluvia sobre la nieve'),
  curved: N431('8.3', 'sin balancear, techos curvos'),
  multiple: N431('8.4', 'sin balancear, varias cumbreras'),
  dome: N431('8.5', 'sin balancear, cúpulas'),
};

export const PM_LIMIT_KNM2 = 1;
export const PM_MAX_KNM2 = 0.96;
export const RAIN_PG_KNM2 = 0.96;
export const RAIN_KNM2 = 0.25;
export const SHORT_ROOF_M = 6.1;
export const STEEP_DEG = 70;

export type RoofShape = 'mono' | 'gable' | 'hip' | 'multiple';

/** The slope, in degrees, under which 8.2 asks for no unbalanced snow and 5.2 for the least pf of a gable or hip roof. */
export const gableThreshold = (W: number): number => Math.max(2.38, 21.3 / Math.max(W, 1e-9) + 0.5);
export const isLowSlope = (roof: RoofShape, slopeDeg: number, W: number): boolean => (roof === 'mono' ? slopeDeg < 15 : slopeDeg < gableThreshold(W));

/** The curves of Figure 4 are those `figure9Hd` holds; past them, its expression, which the code prints in metres and is in feet and psf. */
export function driftHeight(pg: number, lu: number): number {
  const inFigure = figure9Hd(pg, lu);
  if (!inFigure.outside) return inFigure.hd;
  const byFormula = 0.3048 * (0.43 * Math.cbrt(Math.max(lu, 7.5) / 0.3048) * Math.pow(pg / 0.04788 + 10, 0.25) - 1.5);
  return Math.max(byFormula, inFigure.hd);
}

export interface RoofSnow {
  pf: number; pfComputed: number; pm: number | null; cs: number;
  /** The balanced load without and with the rain on it, kN/m² of plan. */
  ps: number; balanced: number; rain: number;
  /** 8.2 on a gable: the windward side, the leeward side, and what the leeward side adds over `width` from the ridge. */
  unbalanced: { windward: number; leeward: number; surcharge: number; width: number; hd: number; gamma: number } | null;
}

export function roofSnow(i: { pg: number; ce: number; ct: number; category: Category; roof: RoofShape; slopeDeg: number; W: number; slippery: boolean; simpleRafters: boolean; low?: boolean }): RoofSnow {
  const I = IMPORTANCE[i.category];
  const pfComputed = 0.7 * i.ce * i.ct * I * i.pg;
  const low = i.low ?? isLowSlope(i.roof, i.slopeDeg, i.W);
  const pm = low && i.pg > 0 ? I * (i.pg <= PM_LIMIT_KNM2 ? i.pg : PM_MAX_KNM2) : null;
  const pf = Math.max(pfComputed, pm ?? 0);
  const cs = i.roof === 'multiple' ? 1 : slopeFactor(i.slopeDeg, i.ct, i.slippery);
  const ps = cs * pf;
  const rain = i.pg > 0 && i.pg <= RAIN_PG_KNM2 && i.slopeDeg < i.W / 12.5 ? RAIN_KNM2 : 0;
  let unbalanced: RoofSnow['unbalanced'] = null;
  if (i.roof === 'gable' && i.pg > 0 && i.slopeDeg <= STEEP_DEG && i.slopeDeg >= gableThreshold(i.W)) {
    const gamma = snowDensity(i.pg);
    if (i.W <= SHORT_ROOF_M && i.simpleRafters) unbalanced = { windward: 0, leeward: I * i.pg, surcharge: 0, width: 0, hd: 0, gamma };
    else {
      const hd = driftHeight(i.pg, i.W);
      const S = 1 / Math.tan((i.slopeDeg * Math.PI) / 180);
      unbalanced = { windward: 0.3 * ps, leeward: ps, surcharge: (hd * gamma) / Math.sqrt(S), width: Math.min((8 * Math.sqrt(S) * hd) / 3, i.W), hd, gamma };
    }
  }
  return { pf, pfComputed, pm, cs, ps, balanced: ps + rain, rain, unbalanced };
}
