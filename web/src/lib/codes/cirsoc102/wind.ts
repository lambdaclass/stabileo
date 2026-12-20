/**
 * CIRSOC 102-2025 — wind action on buildings, MWFRS (SPRFV) directional procedure.
 *
 * A full rebuild against the official 2025 text (Edición Julio 2025). The previous
 * app-side layer implemented CIRSOC 102-2005 and had no pressure coefficients at all:
 * it produced a velocity pressure and applied it as a nodal load. That cannot be called
 * a wind load per the regulation, because the regulation's design pressure is
 * q·G·Cp − qi·(GCpi) and every one of those four factors was missing.
 *
 * What the 2025 edition adds over 2005, all of it implemented here:
 *   * K_e, the ground-elevation factor (§1.12) — absent from 2005 entirely
 *   * external pressure coefficients C_p for walls and roofs (§2.4, Fig. 2.4-1)
 *   * internal pressure (GC_pi) driven by an enclosure classification (§1.10, §1.11)
 *   * the gust-effect factor G as an explicit term (§1.9)
 *   * the minimum design wind load (§2.1.5)
 *
 * ── Normative expressions, verbatim ────────────────────────────
 *
 * §1.13 Eq. (1.13-1)   q_z = 0,613 · K_z · K_zt · K_d · K_e · V²      [N/m², V in m/s]
 * §1.13.1 Table 1.13-1 note 1
 *                      K_z = 2,41 (z/z_g)^(2/α)   for 5 m ≤ z ≤ z_g
 *                      K_z = 2,41 (5/z_g)^(2/α)   for z < 5 m
 *                      K_z = 2,41                 for z_g < z ≤ 1000 m
 * §1.9 Table 1.9-1     exposure constants α and z_g
 * §1.12 note 2         K_e = e^(−0,000119 z_g)   with z_g the site altitude in m;
 *                      note 1 permits the conservative K_e = 1,00 in every case
 * §2.4.1 Eq. (2.4-1)   p = q·G·C_p − q_i·(GC_pi)
 * §2.1.5               p ≥ 0,75 kN/m² on wall area and 0,4 kN/m² on roof area,
 *                      applied simultaneously
 *
 * The K_z implementation was checked against the printed Table 1.13-1 before use: at
 * z = 10 m it reproduces 0,71 / 1,00 / 1,19 for exposures B / C / D, and the sweep test
 * in the sibling spec checks the whole published table to ±0,01.
 *
 * ── What is deliberately NOT implemented ───────────────────────
 *
 * Across-wind and aeroelastic response of flexible buildings (§2.1.3; their along-wind G_f is
 * `gust.ts`), the large-volume reduction on
 * (GC_pi) (§1.11.1), domes and vaulted roofs (Fig. 2.4-2/2.4-3), parapets and roof
 * overhangs (§2.4.4/§2.4.5), components and cladding (Ch. 5), the wind-tunnel procedure
 * (Ch. 6). Each returns an explicit unsupported outcome; none is silently approximated. The
 * four load cases of §2.4.6 (Fig. 2.4-8) are assembled from these pressures by the load plan.
 *
 * Pure: no store, no runes.
 */

import {
  assumed, clause, derived, fromCode, fromProject,
  type ClauseRef, type ProvenancedValue,
} from '../regulation';
import { msg, type EngineMessage } from '../message';
import { gustEffectFactor, type GustResult } from './gust';

// ─── Exposure ────────────────────────────────────────────────────

export type Exposure = 'B' | 'C' | 'D';

/**
 * Table 1.9-1 — terrain exposure constants: α and z_g for K_z, the rest for the gust effect factor
 * (§1.9.4, §1.9.5; `gust.ts`). One copy of the table.
 */
export interface ExposureConstants {
  alpha: number; zg: number;
  alphaHat: number; bHat: number;
  alphaBar: number; bBar: number;
  c: number;
  /** ℓ, m: the integral length scale of turbulence at 10 m. */
  ell: number;
  epsBar: number;
  /** z_min, m. */
  zmin: number;
}
export const EXPOSURE_CONSTANTS: Readonly<Record<Exposure, ExposureConstants>> =
  Object.freeze({
    B: { alpha: 7.5, zg: 1000, alphaHat: 1 / 7.5, bHat: 0.84, alphaBar: 1 / 4.5, bBar: 0.47, c: 0.30, ell: 98, epsBar: 1 / 3.0, zmin: 9.2 },
    C: { alpha: 9.8, zg: 750, alphaHat: 1 / 9.8, bHat: 1.00, alphaBar: 1 / 6.4, bBar: 0.66, c: 0.20, ell: 152, epsBar: 1 / 5.0, zmin: 4.6 },
    D: { alpha: 11.5, zg: 590, alphaHat: 1 / 11.5, bHat: 1.09, alphaBar: 1 / 8.0, bBar: 0.78, c: 0.15, ell: 198, epsBar: 1 / 8.0, zmin: 2.1 },
  });

const REF_TABLE_1_9_1 = clause('cirsoc-102', '2025', 'Tabla 1.9-1', 'constantes de exposición del terreno');
const REF_KZ = clause('cirsoc-102', '2025', '1.13.1', 'coeficiente de exposición para la presión dinámica');
const REF_QZ = clause('cirsoc-102', '2025', '1.13-1', 'presión dinámica');
const REF_KD = clause('cirsoc-102', '2025', 'Tabla 1.6-1', 'factor de direccionalidad');
const REF_KE = clause('cirsoc-102', '2025', '1.12', 'factor de elevación del terreno');
const REF_KZT = clause('cirsoc-102', '2025', '1.8', 'efectos topográficos');
const REF_G = clause('cirsoc-102', '2025', '1.9.1', 'factor de efecto de ráfaga');
const REF_GCPI = clause('cirsoc-102', '2025', 'Tabla 1.11-1', 'coeficientes de presión interna');
const REF_CP = clause('cirsoc-102', '2025', 'Figura 2.4-1', 'coeficientes de presión externa');
const REF_CP_ARCH = clause('cirsoc-102', '2025', 'Figura 2.4-3', 'cubiertas abovedadas');
const REF_CN_MONO = clause('cirsoc-102', '2025', 'Figura 2.4-4', 'cubiertas aisladas de vertiente única');
const REF_CN_ALONG = clause('cirsoc-102', '2025', 'Figura 2.4-7', 'cubiertas aisladas, viento paralelo a la cumbrera');
const REF_TOWER = clause('cirsoc-102', '2025', 'Figura 4.5-3', 'torres reticuladas');
const REF_SIGN = clause('cirsoc-102', '2025', 'Figura 4.4-1', 'carteles libres llenos');
const REF_CANOPY = clause('cirsoc-102', '2025', 'Tabla C 5.9-2', 'aleros adosados a paredes, presión neta, h ≤ 20 m');
const REF_P = clause('cirsoc-102', '2025', '2.4-1', 'presión de viento de diseño');
const REF_MIN = clause('cirsoc-102', '2025', '2.1.5', 'cargas de viento de diseño mínimas');

const minimumExposureHeight = 5;
export const velocityPressureHeightBreaks = (exposure: Exposure) => [minimumExposureHeight, EXPOSURE_CONSTANTS[exposure].zg];

/**
 * §1.13.1 Table 1.13-1 note 1 — velocity-pressure exposure coefficient.
 *
 * `z` in metres above ground.
 */
export function velocityPressureExposureCoefficient(z: number, exposure: Exposure): number {
  const { alpha, zg } = EXPOSURE_CONSTANTS[exposure];
  if (z > 1000) {
    // Above 1000 m the table does not extend; the regulation gives no value.
    return NaN;
  }
  if (z > zg) return 2.41;
  const zEff = Math.max(z, minimumExposureHeight);
  return 2.41 * Math.pow(zEff / zg, 2 / alpha);
}

/** §1.12 note 2 — ground-elevation factor from the site altitude above sea level. */
export function groundElevationFactor(siteAltitudeM: number): number {
  return Math.exp(-0.000119 * siteAltitudeM);
}

// ─── Directionality ──────────────────────────────────────────────

export type StructureKind =
  | 'building' | 'archedRoof' | 'chimneySquare' | 'chimneyHexagonal' | 'chimneyRound'
  | 'chimneyOctagonal' | 'solidSign' | 'openSign' | 'latticeTowerTriangularOrRect'
  | 'latticeTowerOther';

/** Table 1.6-1 — wind directionality factor K_d. */
export const KD: Readonly<Record<StructureKind, number>> = Object.freeze({
  building: 0.85,
  archedRoof: 0.85,
  chimneySquare: 0.90,
  chimneyHexagonal: 0.95,
  chimneyRound: 1.00,
  chimneyOctagonal: 1.00,
  solidSign: 0.85,
  openSign: 0.85,
  latticeTowerTriangularOrRect: 0.85,
  latticeTowerOther: 0.95,
});

// ─── Enclosure and internal pressure ─────────────────────────────

export type Enclosure = 'open' | 'partiallyOpen' | 'partiallyEnclosed' | 'enclosed';

/**
 * Table 1.11-1 — internal pressure coefficient (GC_pi).
 *
 * Returns the magnitude; both signs must be investigated (note 1: the plus and minus
 * signs mean pressures acting toward and away from the internal surfaces).
 */
export function internalPressureCoefficient(enclosure: Enclosure): number {
  switch (enclosure) {
    case 'open': return 0;              // "Despreciable"
    case 'partiallyOpen': return 0.18;  // "Moderado"
    case 'partiallyEnclosed': return 0.55; // "Elevado"
    case 'enclosed': return 0.18;       // "Moderado"
  }
}

export interface WallOpenings {
  openings: number;
  gross: number;
}

export interface EnclosureInputs {
  walls: readonly WallOpenings[];
  roof: WallOpenings;
}

export const MIN_ENCLOSURE_WALLS = 2;

export function classifyEnclosure(i: EnclosureInputs): Enclosure {
  if (!i.walls || i.walls.length < MIN_ENCLOSURE_WALLS || !i.roof) throw new Error('wind.enclosure.incompleteEnvelope');
  const envelope = [...i.walls, i.roof];
  if (envelope.some(w => !Number.isFinite(w.gross) || !Number.isFinite(w.openings) || w.gross <= 0 || w.openings < 0 || w.openings > w.gross)) throw new Error('wind.enclosure.invalidAreas');
  if (i.walls.every(w => w.openings >= 0.8 * w.gross)) return 'open';
  if (i.walls.some((w, index) => {
    const rest = envelope.filter((_, k) => k !== index);
    const openings = rest.reduce((sum, r) => sum + r.openings, 0);
    const gross = rest.reduce((sum, r) => sum + r.gross, 0);
    return w.openings > 1.10 * openings && w.openings > Math.min(0.01 * w.gross, 0.4) && openings <= 0.20 * gross;
  })) return 'partiallyEnclosed';
  if (i.walls.every(w => w.openings <= Math.min(0.01 * w.gross, 0.4))) return 'enclosed';
  return 'partiallyOpen';
}

// ─── External pressure coefficients ──────────────────────────────

/** Fig. 2.4-1 — windward wall. Used with q_z evaluated at height z. */
export const CP_WINDWARD_WALL = 0.8;

/** Fig. 2.4-1 — side walls, all L/B. Used with q_h. */
export const CP_SIDE_WALL = -0.7;

/**
 * Fig. 2.4-1 — leeward wall, by L/B. Used with q_h.
 *
 * Printed values: L/B 0–1 → −0,5; L/B = 2 → −0,3; L/B ≥ 4 → −0,2.
 * Note 2 permits linear interpolation between values of the same sign.
 */
export function cpLeewardWall(lOverB: number): number {
  if (lOverB <= 1) return -0.5;
  if (lOverB >= 4) return -0.2;
  if (lOverB <= 2) {
    // interpolate between (1, -0.5) and (2, -0.3)
    return -0.5 + (lOverB - 1) * (0.2 / 1);
  }
  // interpolate between (2, -0.3) and (4, -0.2)
  return -0.3 + (lOverB - 2) * (0.1 / 2);
}

/**
 * Fig. 2.4-1 — windward roof slope, wind normal to the ridge, θ ≥ 10°.
 *
 * Printed grid, by h/L then θ in degrees, as its two printed rows: `upper` (the first value of a
 * cell, the slope under suction) and `lower` (the second, or the only one). Where a cell lists two
 * values the roof must be designed for both (note 3). `upper` ends where the table stops printing
 * it: its last value is the 0,0* "given for interpolation", and past it there is no value of that
 * sign, so it is 0,0 for interpolation (note 2) and absent from the column on.
 *
 * The "≥ 60" column is printed as the FORMULA `0,01 θ` (Cp = 0.01·θ), not the literal
 * 0.01: 0.6 at 60°, 0.8 at 80° — continuous with the 45° value and with the > 80°
 * footnote (Cp = 0,8). Since the formula is linear, the rows at 60° and 80° below
 * reproduce it exactly through the same interpolation used between printed rows.
 */
const ROOF_THETAS = [10, 15, 20, 25, 30, 35, 45, 60, 80] as const;
const ROOF_HL = [0.25, 0.5, 1.0] as const;
const CP_ROOF_WINDWARD: ReadonlyArray<{ upper: ReadonlyArray<number | null>; lower: readonly number[] }> = [
  // h/L ≤ 0,25
  { upper: [-0.7, -0.5, -0.3, -0.2, -0.2, 0.0, null, null, null], lower: [-0.18, 0.0, 0.2, 0.3, 0.3, 0.4, 0.4, 0.6, 0.8] },
  // h/L = 0,5
  { upper: [-0.9, -0.7, -0.4, -0.3, -0.2, -0.2, 0.0, null, null], lower: [-0.18, -0.18, 0.0, 0.2, 0.2, 0.3, 0.4, 0.6, 0.8] },
  // h/L ≥ 1,0
  { upper: [-1.3, -1.0, -0.7, -0.5, -0.3, -0.2, 0.0, null, null], lower: [-0.18, -0.18, -0.18, 0.0, 0.2, 0.2, 0.3, 0.6, 0.8] },
];

/** Fig. 2.4-1 — leeward roof slope, wind normal to the ridge, θ = 10°, 15°, ≥ 20°, by h/L. */
const LEEWARD_THETAS = [10, 15, 20] as const;
const CP_ROOF_LEEWARD: ReadonlyArray<readonly number[]> = [
  [-0.3, -0.5, -0.6], [-0.5, -0.5, -0.6], [-0.7, -0.6, -0.6],
];

/** The bracketing indices of `x` in ascending `xs` and the fraction between them, clamped at the ends. */
function bracket(xs: readonly number[], x: number): { lo: number; hi: number; t: number } {
  if (x <= xs[0]!) return { lo: 0, hi: 0, t: 0 };
  for (let i = 1; i < xs.length; i++) {
    if (x <= xs[i]!) return { lo: i - 1, hi: i, t: (x - xs[i - 1]!) / (xs[i]! - xs[i - 1]!) };
  }
  return { lo: xs.length - 1, hi: xs.length - 1, t: 0 };
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export interface RoofCpResult {
  /** Every C_p the roof must be designed for; more than one when the table lists both signs. */
  windward: number[];
  leeward: number[];
  refs: ClauseRef[];
  /** Set when the geometry falls outside the printed table. Translated at the boundary. */
  unsupported?: EngineMessage;
}

/**
 * Fig. 2.4-1 — roof pressure coefficients, wind normal to the ridge.
 *
 * Interpolated linearly in θ and in h/L (note 2), each printed row on its own: note 3 allows
 * interpolation in h/L only between values of the same sign, and each row passes through 0,0
 * (printed, or taken per note 2) wherever its sign changes, so a linear blend of a row honours it.
 * h/L below 0,25 takes the 0,25 row and above 1,0 the 1,0 row, as the table's ≤ and ≥ say.
 *
 * This used to round h/L up to the next printed row instead of interpolating, which took the
 * h/L = 0,5 row for h/L = 0,26: 0,2 for the positive windward case at 25° where the table gives
 * 0,3 and interpolation 0,296. It also interpolated the upper row past its last value toward the
 * lower one (0,2 at 40° and h/L ≤ 0,25, 0,3 at 52,5° and h/L = 0,5), where note 2 takes 0,0.
 */
export function roofCp(hOverL: number, thetaDeg: number): RoofCpResult {
  if (thetaDeg > 80) {
    // Footnote: for roof slopes steeper than 80° use C_p = 0,8.
    return { windward: [0.8], leeward: [0.8], refs: [REF_CP] };
  }
  if (thetaDeg < 10) {
    return {
      windward: [], leeward: [], refs: [REF_CP],
      unsupported: msg('loads.cirsoc102.unsupported.shallowRoofParallelRidge'),
    };
  }
  const r = bracket(ROOF_HL, hOverL);
  const th = bracket(ROOF_THETAS, thetaDeg);
  /** A row's value at θ, with an absent cell as 0,0 (note 2). */
  const atTheta = (row: ReadonlyArray<number | null>) => lerp(row[th.lo] ?? 0, row[th.hi] ?? 0, th.t);
  const lower = lerp(atTheta(CP_ROOF_WINDWARD[r.lo]!.lower), atTheta(CP_ROOF_WINDWARD[r.hi]!.lower), r.t);
  // The upper row applies below the first column of either bracketing h/L row that no longer prints it.
  const upperEnds = (row: ReadonlyArray<number | null>) => ROOF_THETAS[row.indexOf(null)] ?? Infinity;
  const upperLimit = Math.max(upperEnds(CP_ROOF_WINDWARD[r.lo]!.upper), upperEnds(CP_ROOF_WINDWARD[r.hi]!.upper));
  const windward = thetaDeg < upperLimit
    ? [lerp(atTheta(CP_ROOF_WINDWARD[r.lo]!.upper), atTheta(CP_ROOF_WINDWARD[r.hi]!.upper), r.t), lower]
    : [lower];

  const lt = bracket(LEEWARD_THETAS, Math.min(thetaDeg, 20));
  const lee = (row: readonly number[]) => lerp(row[lt.lo]!, row[lt.hi]!, lt.t);
  const leeward = lerp(lee(CP_ROOF_LEEWARD[r.lo]!), lee(CP_ROOF_LEEWARD[r.hi]!), r.t);

  return {
    windward: [...new Set(windward.map((v) => +v.toFixed(4)))],
    leeward: [+leeward.toFixed(4)],
    refs: [REF_CP],
  };
}

/**
 * Fig. 2.4-1 — roof coefficients by horizontal distance x from the windward edge: wind normal to
 * the ridge on a roof below 10°, and wind parallel to the ridge on any roof.
 *
 *   h/L ≤ 0,5:  0 to h/2  −0,9 · h/2 to h  −0,9 · h to 2h  −0,5 · beyond 2h  −0,3
 *   h/L ≥ 1,0:  0 to h/2  −1,3 · beyond h/2  −0,7
 *
 * each paired with −0,18 (note 3: the roof is designed for both). Between the two rows the
 * values at x are interpolated linearly (note 2; both rows are negative, so the rule on signs
 * holds). The −1,3 is taken without the area reduction of the double-asterisk note, which only
 * lowers it.
 */
export function flatRoofCp(hOverL: number, x: number, h: number): { cp: [number, number]; refs: ClauseRef[] } {
  const low = x <= h / 2 ? -0.9 : x <= h ? -0.9 : x <= 2 * h ? -0.5 : -0.3;
  const high = x <= h / 2 ? -1.3 : -0.7;
  const t = hOverL <= 0.5 ? 0 : hOverL >= 1 ? 1 : (hOverL - 0.5) / 0.5;
  return { cp: [+(low + (high - low) * t).toFixed(4), -0.18], refs: [REF_CP] };
}

/**
 * Figura 2.4-3, wind normal to the ridge of an arched roof on an enclosed or partially enclosed
 * building: `x` is measured on plan from the windward eave. `positive` is null wherever the figure
 * allows only suction, which is everywhere but the windward half of zone I.
 */
export function archedRoofCp(rise: number, span: number, x: number): { negative: number; positive: number | null; refs: ClauseRef[] } {
  const r = rise / span;
  const zone = x < span / 3 ? 1 : x <= (2 * span) / 3 ? 2 : 3;
  const negative = zone === 2 ? -0.75 : zone === 3 ? -0.5 : r < 0.1 ? -1.2 : r <= 0.3 ? +(-1.65 + 4.5 * r).toFixed(4) : -0.3;
  const positive = x < span / 6 ? +(0.105 + 1.39 * r).toFixed(4) : null;
  return { negative, positive, refs: [REF_CP_ARCH] };
}

const MONOSLOPE_ANGLES = [0, 7.5, 15, 22.5, 30, 37.5, 45];
const MONOSLOPE_CN: ReadonlyArray<Record<'A' | 'B', readonly number[]>> = [
  { A: [1.2, 0.3, -0.5, -1.2, 1.2, 0.3, -0.5, -1.2], B: [-1.1, -0.1, -1.1, -0.6, -1.1, -0.1, -1.1, -0.6] },
  { A: [-0.6, -1, -1, -1.5, 0.9, 1.5, -0.2, -1.2], B: [-1.4, 0, -1.7, -0.8, 1.6, 0.3, 0.8, -0.3] },
  { A: [-0.9, -1.3, -1.1, -1.5, 1.3, 1.6, 0.4, -1.1], B: [-1.9, 0, -2.1, -0.6, 1.8, 0.6, 1.2, -0.3] },
  { A: [-1.5, -1.6, -1.5, -1.7, 1.7, 1.8, 0.5, -1], B: [-2.4, -0.3, -2.3, -0.9, 2.2, 0.7, 1.3, 0] },
  { A: [-1.8, -1.8, -1.5, -1.8, 2.1, 2.1, 0.6, -1], B: [-2.5, -0.5, -2.3, -1.1, 2.6, 1, 1.6, 0.1] },
  { A: [-1.8, -1.8, -1.5, -1.8, 2.1, 2.2, 0.7, -0.9], B: [-2.4, -0.6, -2.2, -1.1, 2.7, 1.1, 1.9, 0.3] },
  { A: [-1.6, -1.8, -1.3, -1.8, 2.2, 2.5, 0.8, -0.9], B: [-2.3, -0.7, -1.9, -1.2, 2.6, 1.4, 2.1, 0.4] },
];

/**
 * Figura 2.4-4, net pressure coefficients of an open monoslope free roof, 0,25 ≤ h/L ≤ 1, positive
 * toward the top surface. γ = 180° is the wind blowing up the slope onto the top surface, γ = 0° the
 * wind coming over the high edge. Null beyond 45°, which the figure does not cover.
 */
export function monoslopeFreeRoofCn(slopeDeg: number, gamma: 0 | 180, loadCase: 'A' | 'B', blocked: boolean): { windward: number; leeward: number; refs: ClauseRef[] } | null {
  if (!(slopeDeg >= 0 && slopeDeg <= 45)) return null;
  const column = (gamma === 180 ? 4 : 0) + (blocked ? 2 : 0);
  const at = (row: number) => MONOSLOPE_CN[row]![loadCase].slice(column, column + 2) as [number, number];
  if (slopeDeg < 7.5) { const [w, l] = at(0); return { windward: w, leeward: l, refs: [REF_CN_MONO] }; }
  const hi = Math.min(MONOSLOPE_ANGLES.findIndex((a) => a >= slopeDeg), MONOSLOPE_ANGLES.length - 1);
  const lo = Math.max(1, slopeDeg === MONOSLOPE_ANGLES[hi] ? hi : hi - 1);
  const t = hi === lo ? 0 : (slopeDeg - MONOSLOPE_ANGLES[lo]!) / (MONOSLOPE_ANGLES[hi]! - MONOSLOPE_ANGLES[lo]!);
  const [w0, l0] = at(lo), [w1, l1] = at(hi);
  return { windward: +(w0 + (w1 - w0) * t).toFixed(4), leeward: +(l0 + (l1 - l0) * t).toFixed(4), refs: [REF_CN_MONO] };
}

/**
 * Figura 2.4-7, net pressure coefficients of an open free roof by distance `x` from the windward
 * edge, positive toward the top surface. They hold for wind along the ridge of any free roof up to
 * 45°, and by its note 5 for a monoslope under 5° with the wind across it and 0,05 ≤ h/L ≤ 0,25.
 */
export function freeRoofCnByDistance(x: number, h: number, loadCase: 'A' | 'B', blocked: boolean): { cn: number; refs: ClauseRef[] } {
  const band = x <= h ? 0 : x <= 2 * h ? 1 : 2;
  const table = loadCase === 'A' ? (blocked ? [-1.2, -0.9, -0.6] : [-0.8, -0.6, -0.3]) : (blocked ? [0.5, 0.5, 0.3] : [0.8, 0.5, 0.3]);
  return { cn: table[band]!, refs: [REF_CN_ALONG] };
}

/**
 * Tabla C 5.9-2 (the equations of Figura 5.9-1B): the net (GC_p) of a flat canopy attached to the
 * wall of a building up to 20 m high, for its structure, by the canopy's height over the eave's,
 * hc/he, and the effective area A in m². Null for a building over 20 m, which takes Figura 5.9-2B.
 */
export function attachedCanopyGCp(hcOverHe: number, area: number, buildingHeight: number): { down: number; up: number; refs: ClauseRef[] } | null {
  if (buildingHeight > 20) return null;
  const lg = Math.log10(Math.min(Math.max(area, 1), 10));
  const up = hcOverHe >= 0.9 ? -1.4 + 0.3 * lg : hcOverHe > 0.5 ? -0.9 + 0.25 * lg : -0.6 + 0.1 * lg;
  return { down: +(0.9 - 0.25 * lg).toFixed(4), up: +up.toFixed(4), refs: [REF_CANOPY] };
}

/**
 * Figura 4.5-3, the force coefficient of an open lattice tower on the solid area of one face, by its
 * solidity ε; note 3's factor for round members, and note 4's for wind along a square tower's diagonal.
 */
export function latticeTowerCf(solidity: number, section: 'square' | 'triangle', round = false): { cf: number; diagonal: number; refs: ClauseRef[] } {
  const e = solidity;
  const cf = section === 'square' ? 4 * e * e - 5.9 * e + 4 : 3.4 * e * e - 4.7 * e + 3.4;
  const k = round ? Math.min(0.51 * e * e + 0.57, 1) : 1;
  return { cf: +(cf * k).toFixed(4), diagonal: section === 'square' ? Math.min(1 + 0.75 * e, 1.2) : 1, refs: [REF_TOWER] };
}

const SIGN_SH = [1, 0.9, 0.7, 0.5, 0.3, 0.2, 0.16];
const SIGN_BS = [0.05, 0.1, 0.2, 0.5, 1, 2, 4, 5, 10, 20, 30, 45];
const SIGN_AB = [
  [1.8, 1.7, 1.65, 1.55, 1.45, 1.4, 1.35, 1.35, 1.3, 1.3, 1.3, 1.3],
  [1.85, 1.75, 1.7, 1.6, 1.55, 1.5, 1.45, 1.45, 1.4, 1.4, 1.4, 1.4],
  [1.9, 1.85, 1.75, 1.7, 1.65, 1.6, 1.6, 1.55, 1.55, 1.55, 1.55, 1.55],
  [1.95, 1.85, 1.8, 1.75, 1.75, 1.7, 1.7, 1.7, 1.7, 1.7, 1.7, 1.75],
  [1.95, 1.9, 1.85, 1.8, 1.8, 1.8, 1.8, 1.8, 1.8, 1.85, 1.85, 1.85],
  [1.95, 1.9, 1.85, 1.8, 1.8, 1.8, 1.8, 1.8, 1.85, 1.9, 1.9, 1.95],
  [1.95, 1.9, 1.85, 1.85, 1.8, 1.8, 1.85, 1.85, 1.85, 1.9, 1.9, 1.95],
];
const SIGN_C_BS = [2, 3, 4, 5, 6, 7, 8, 9, 10];
const SIGN_C = [
  [2.25, 2.6, 2.9, 3.1, 3.3, 3.4, 3.55, 3.65, 3.75],
  [1.5, 1.7, 1.9, 2, 2.15, 2.25, 2.3, 2.35, 2.45],
  [NaN, 1.15, 1.3, 1.45, 1.55, 1.65, 1.7, 1.75, 1.85],
  [NaN, NaN, 1.1, 1.05, 1.05, 1.05, 1.05, 1, 0.95],
];

const between = (xs: number[], x: number) => {
  const v = Math.min(Math.max(x, xs[0]!), xs[xs.length - 1]!);
  let k = 0;
  while (k + 1 < xs.length - 1 && v > xs[k + 1]!) k++;
  return { k, t: xs[k + 1] === xs[k] ? 0 : (v - xs[k]!) / (xs[k + 1]! - xs[k]!) };
};

/**
 * Figura 4.4-1, cases A and B: the net force coefficient of a solid freestanding sign by its
 * clearance ratio s/h and aspect ratio B/s, interpolated linearly in the table.
 */
export function solidSignCf(sOverH: number, bOverS: number): { cf: number; refs: ClauseRef[] } {
  const rows = SIGN_SH.map((_, r) => r).reverse(), sh = [...SIGN_SH].reverse();
  const { k: ri, t: rt } = between(sh, sOverH), { k: ci, t: ct } = between(SIGN_BS, bOverS);
  const at = (r: number, c: number) => SIGN_AB[rows[r]!]![c]!;
  const lo = at(ri, ci) + (at(ri, ci + 1) - at(ri, ci)) * ct, hi = at(ri + 1, ci) + (at(ri + 1, ci + 1) - at(ri + 1, ci)) * ct;
  return { cf: +(lo + (hi - lo) * rt).toFixed(4), refs: [REF_SIGN] };
}

/**
 * Figura 4.4-1, case C, for 2 ≤ B/s ≤ 10 and no return corner: the coefficient of each region by its
 * distance from the windward edge in multiples of s, interpolated in B/s, with note 3's reduction
 * (1,8 − s/h) when s/h > 0,8.
 */
export function solidSignCaseC(sOverH: number, bOverS: number, distanceOverS: number): { cf: number; refs: ClauseRef[] } | null {
  if (bOverS < 2 || bOverS > 10) return null;
  const { k, t } = between(SIGN_C_BS, bOverS);
  const at = (c: number) => { let r = distanceOverS < 1 ? 0 : distanceOverS < 2 ? 1 : distanceOverS < 3 ? 2 : 3; while (Number.isNaN(SIGN_C[r]![c]!)) r--; return SIGN_C[r]![c]!; };
  const cf = (at(k) + (at(k + 1) - at(k)) * t) * (sOverH > 0.8 ? 1.8 - sOverH : 1);
  return { cf: +cf.toFixed(4), refs: [REF_SIGN] };
}

/**
 * Figura C AB.4.2-1 (commentary to Apéndice B.4.2): the factor that converts the 50-year basic
 * speed of the figure's map to another mean recurrence interval, for service-level wind Wa.
 */
export type ServiceRecurrence = 5 | 10 | 25 | 50 | 100 | 200 | 500;
export const SERVICE_WIND_FACTOR: Readonly<Record<ServiceRecurrence, number>> = Object.freeze({
  500: 1.23, 200: 1.14, 100: 1.07, 50: 1.0, 25: 0.93, 10: 0.84, 5: 0.78,
});

// ─── The full calculation ────────────────────────────────────────

export interface WindProject {
  /** Basic wind speed V, m/s (3-second gust). §1.5.1. */
  basicSpeed: number;
  exposure: Exposure;
  /** Site altitude above sea level, m. Drives K_e. */
  siteAltitudeM: number;
  /** Topographic factor K_zt. 1.0 when the site is not on a hill/escarpment (§1.8). */
  kzt: number;
  /** Whether the project surveyed topography, or is defaulting K_zt to 1.0. */
  kztSurveyed: boolean;
  structureKind: StructureKind;
  enclosure: Enclosure;
  /** Mean roof height h, m. */
  meanRoofHeight: number;
  /** Plan dimension parallel to the wind, m. */
  L: number;
  /** Plan dimension normal to the wind, m. */
  B: number;
  /** Roof slope θ, degrees. 0 for a flat roof. */
  roofSlopeDeg: number;
  /**
   * True when the building is declared rigid (fundamental frequency ≥ 1 Hz on the user's word).
   * Read only without `gust`: a flexible building without a frequency has no G_f to compute.
   */
  rigid: boolean;
  /**
   * The gust effect factor's inputs for this direction (§1.9, `gust.ts`): its frequency (absent:
   * declared rigid), damping, which G a rigid building takes, and whether it is low rise.
   */
  gust?: { n1?: number; beta: number; rigidG: import('./gust').RigidG; lowRise?: boolean };
}

export interface SurfacePressure {
  surface: 'windwardWall' | 'leewardWall' | 'sideWall' | 'windwardRoof' | 'leewardRoof';
  /** Height at which q was evaluated, m. */
  zM: number;
  /** Velocity pressure used, N/m². */
  qNm2: number;
  cp: number;
  /** Net design pressure p, N/m² (positive toward the surface). */
  pNm2: number;
  /** Sign of the internal pressure case this row belongs to. */
  gcpiSign: 1 | -1;
  refs: ClauseRef[];
}

export interface WindResult {
  /** Every intermediate factor, provenanced for the derivation report. */
  factors: {
    V: ProvenancedValue<number>;
    kd: ProvenancedValue<number>;
    ke: ProvenancedValue<number>;
    kzt: ProvenancedValue<number>;
    kh: ProvenancedValue<number>;
    G: ProvenancedValue<number>;
    gcpi: ProvenancedValue<number>;
  };
  /** q_h, the velocity pressure at mean roof height, N/m². */
  qhNm2: number;
  /** Both internal-pressure cases, each a full set of surface pressures. */
  pressures: SurfacePressure[];
  /** §2.1.5 minimum values, N/m². */
  minimum: { wallNm2: number; roofNm2: number; refs: ClauseRef[] };
  /** Capabilities the project needed that are not implemented. Never empty silently. */
  unsupported: EngineMessage[];
  /** Every assumption made, for the report's assumptions block. */
  assumptions: EngineMessage[];
  /** The gust effect factor's derivation, when it was computed (§1.9.4, §1.9.5). */
  gust?: GustResult;
}

/** §1.9.4 — gust-effect factor for a rigid building. */
export const G_RIGID = 0.85;

/**
 * Velocity pressure at height z. §1.13 Eq. (1.13-1). Returns N/m².
 */
export function velocityPressure(z: number, p: WindProject): number {
  const kz = velocityPressureExposureCoefficient(z, p.exposure);
  const kd = KD[p.structureKind];
  const ke = groundElevationFactor(p.siteAltitudeM);
  return 0.613 * kz * p.kzt * kd * ke * p.basicSpeed * p.basicSpeed;
}

/**
 * Full MWFRS wind pressures for one wind direction.
 *
 * Produces both (GC_pi) sign cases, because §1.11 note 1 requires both to be
 * investigated and the governing one is not knowable in advance.
 */
export function computeWindPressures(p: WindProject): WindResult {
  const unsupported: EngineMessage[] = [];
  const assumptions: EngineMessage[] = [];
  if (p.enclosure === 'open') unsupported.push(msg('loads.cirsoc102.unsupported.openBuildingProcedure'));

  // The gust effect factor: computed from the frequency when it is given (`gust.ts`); without it, a
  // building declared rigid takes 0,85 and one declared flexible has no G_f to compute.
  const gust = p.gust
    ? gustEffectFactor({ exposure: p.exposure, V: p.basicSpeed, h: p.meanRoofHeight, B: p.B, L: p.L, ...p.gust })
    : undefined;
  if (gust?.kind === 'unsupported') unsupported.push(...gust.notes);
  else if (!gust && !p.rigid) unsupported.push(msg('loads.cirsoc102.unsupported.flexibleBuilding'));
  if (p.meanRoofHeight > 1000) {
    unsupported.push(msg('loads.cirsoc102.unsupported.heightAboveTable', { limit: 1000 }));
  }

  const kd = KD[p.structureKind];
  const ke = groundElevationFactor(p.siteAltitudeM);
  const kh = velocityPressureExposureCoefficient(p.meanRoofHeight, p.exposure);
  const gcpiMag = internalPressureCoefficient(p.enclosure);
  const G = gust && gust.kind !== 'unsupported' ? gust.value.value : G_RIGID;

  const kztValue: ProvenancedValue<number> = p.kztSurveyed
    ? fromProject(p.kzt)
    : assumed(1.0, msg('loads.cirsoc102.assumed.kzt'), [REF_KZT]);
  if (!p.kztSurveyed && kztValue.assumption) assumptions.push(kztValue.assumption);

  const factors: WindResult['factors'] = {
    V: fromProject(p.basicSpeed, 'm/s'),
    kd: fromCode(kd, [REF_KD]),
    ke: derived(ke, [REF_KE]),
    kzt: kztValue,
    kh: derived(kh, [REF_KZ, REF_TABLE_1_9_1]),
    G: gust && gust.kind !== 'unsupported' ? gust.value : fromCode(G, [REF_G]),
    gcpi: fromCode(gcpiMag, [REF_GCPI]),
  };

  const qh = velocityPressure(p.meanRoofHeight, p);
  const pressures: SurfacePressure[] = [];

  if (unsupported.length === 0) {
    const lOverB = p.B > 0 ? p.L / p.B : 1;
    const cpLee = cpLeewardWall(lOverB);
    // Below 10° the roof reads Cp zone by zone (`flatRoofCp`), which needs the roof's own
    // geometry: the load plan applies it member by member.
    const roof = p.roofSlopeDeg < 10
      ? { windward: [], leeward: [] }
      : roofCp(p.meanRoofHeight / Math.max(p.L, 1e-9), p.roofSlopeDeg);
    if ('unsupported' in roof && roof.unsupported) unsupported.push(roof.unsupported);

    // Windward wall pressure varies with height; evaluate at the mean roof height and
    // at the base so the caller can distribute. §2.4.1: q = q_z on the windward wall.
    const windwardHeights = [...new Set([Math.min(5, p.meanRoofHeight), p.meanRoofHeight])];

    for (const sign of [1, -1] as const) {
      const pi = sign * gcpiMag * qh; // q_i = q_h for an enclosed building (§2.4.1)

      for (const z of windwardHeights) {
        const qz = velocityPressure(z, p);
        pressures.push({
          surface: 'windwardWall', zM: z, qNm2: qz, cp: CP_WINDWARD_WALL,
          pNm2: qz * G * CP_WINDWARD_WALL - pi, gcpiSign: sign,
          refs: [REF_P, REF_CP, REF_QZ],
        });
      }
      pressures.push({
        surface: 'leewardWall', zM: p.meanRoofHeight, qNm2: qh, cp: cpLee,
        pNm2: qh * G * cpLee - pi, gcpiSign: sign, refs: [REF_P, REF_CP],
      });
      pressures.push({
        surface: 'sideWall', zM: p.meanRoofHeight, qNm2: qh, cp: CP_SIDE_WALL,
        pNm2: qh * G * CP_SIDE_WALL - pi, gcpiSign: sign, refs: [REF_P, REF_CP],
      });
      for (const cp of roof.windward) {
        pressures.push({
          surface: 'windwardRoof', zM: p.meanRoofHeight, qNm2: qh, cp,
          pNm2: qh * G * cp - pi, gcpiSign: sign, refs: [REF_P, REF_CP],
        });
      }
      for (const cp of roof.leeward) {
        pressures.push({
          surface: 'leewardRoof', zM: p.meanRoofHeight, qNm2: qh, cp,
          pNm2: qh * G * cp - pi, gcpiSign: sign, refs: [REF_P, REF_CP],
        });
      }
    }
  }

  // §2.4.6 — the four design load cases of Fig. 2.4-8 are built from these pressures by the
  // load plan (`engine/loads/wind-cases.ts`), level by level.

  return {
    factors,
    qhNm2: qh,
    pressures,
    minimum: { wallNm2: MIN_WALL_KNM2 * 1000, roofNm2: MIN_ROOF_KNM2 * 1000, refs: [REF_MIN] },
    unsupported,
    assumptions,
    ...(gust ? { gust } : {}),
  };
}

/**
 * §2.1.5 — the minimum design wind load, as a check on a computed total force.
 *
 * The regulation states it as a pressure on projected area, and requires the wall and
 * roof parts to be applied simultaneously. Returns the governing total.
 */
/** §2.1.5: the minimum design wind load on the walls and on the roof projected on a vertical plane, kN/m². */
export const MIN_WALL_KNM2 = 0.75;
export const MIN_ROOF_KNM2 = 0.4;

export function applyMinimumWindLoad(
  computedTotalN: number,
  projectedWallAreaM2: number,
  projectedRoofAreaM2: number,
): { totalN: number; governedByMinimum: boolean; minimumN: number; refs: ClauseRef[] } {
  const minimumN = MIN_WALL_KNM2 * 1000 * projectedWallAreaM2 + MIN_ROOF_KNM2 * 1000 * projectedRoofAreaM2;
  const governedByMinimum = minimumN > Math.abs(computedTotalN);
  return {
    totalN: governedByMinimum ? minimumN : computedTotalN,
    governedByMinimum,
    minimumN,
    refs: [REF_MIN],
  };
}
