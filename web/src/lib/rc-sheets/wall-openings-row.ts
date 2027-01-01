import { check, type CheckLine, type SheetCode } from './types';
import { withCriterion } from './criteria';
import { aci08SetOf } from './aci318-08/basis';
import type { BeamRow } from './beam-row';
import { couplingBeamDesign } from '../engine/design/special/coupling-beam';
import { barArea } from './bars';

/** The bars round each opening: how many on each side and over and under it, their diameter (mm) and how far past the corners they run (m). */
export interface OpeningBars { perSide: number; dia: number; extend: number; clause: string }

const ACI_LIKE = new Set<SheetCode>(['aci318-19', 'cirsoc201-2025']);
/** The bar ACI 318-19 and CIRSOC 201-2025 §11.7.5.1 name, No. 5. */
const OPENING_BAR_MM = 16;

/**
 * ACI 318-19 and CIRSOC 201-2025 §11.7.5.1: round a door or window, besides the distributed steel,
 * two No. 5 bars where the wall has two curtains each way, one where it has one, developed past the
 * corners; TS 500 12.1 asks the same two Ø16 at every edge, 40Ø past it. EN 1992-1-1 states no such
 * bars; the sheets give the same as a criterion so an opening is never left with only the steel it interrupted. `extend` is the code's own tension lap
 * of the wall's horizontal bars, which is no shorter than their development.
 */
export function openingBars(code: SheetCode, curtains: 1 | 2, diameters: readonly number[], extend: number): OpeningBars {
  const sorted = [...diameters].sort((a, b) => a - b);
  const dia = sorted.find((d) => d >= OPENING_BAR_MM) ?? sorted[sorted.length - 1] ?? OPENING_BAR_MM;
  if (code === 'ts500-2000') return { perSide: 2, dia, extend: Math.max(extend, 0.04 * dia), clause: '12.1' };
  const clause = ACI_LIKE.has(code) ? '§11.7.5.1' : aci08SetOf(code)?.ref('14.3.7') ?? withCriterion('ACI 318-19 §11.7.5.1');
  return { perSide: curtains === 2 ? 2 : 1, dia, extend: Math.max(extend, 0.6), clause };
}

/** Each group of a coupling beam's diagonal bars: how many, their diameter (mm), the area it needs (mm²) and its length developed into the piers, m: 1.25·ℓd (§18.10.7.4(d)), 1.5·ℓd by INPRES-CIRSOC 103 Parte II (3.8.1.5). */
export interface CouplingDiagonal {
  bars: number; dia: number; required: number; length: number;
  /** Where the beam's own bars only hold the diagonals: how far they enter the walls, m, and the ties across each stirrup. */
  held?: { enters: number; ties: number; dia: number };
}

export function diagonalBars(required: number, diameters: readonly number[], run: number, fy: number, fc: number, anchorage = 1.25): CouplingDiagonal {
  const sorted = [...diameters].sort((a, b) => a - b);
  const area = (d: number) => barArea(d) * 100;
  const dia = sorted.find((d) => 4 * area(d) >= required) ?? sorted[sorted.length - 1] ?? 20;
  const bars = Math.max(4, Math.ceil(required / area(dia)));
  const ld = Math.max(0.3, (dia / 1000) * fy / ((dia >= 22 ? 1.7 : 2.1) * Math.sqrt(fc)));
  return { bars, dia, required, length: run + 2 * anchorage * ld };
}

/**
 * A lintel joining two piers under earthquake. ACI 318-19 §18.10.7: with ℓn/h < 2 and
 * Vu > 0.33·λ·√f'c·Acw it takes its shear in two groups of diagonal bars, each
 * Avd = Vu / (2·φ·fy·sin α), φ = 0.85 (§21.2.4.4), Vn no more than 0.83·√f'c·Acw. CIRSOC 201-2025
 * §18.1 sends a seismic coupling beam to INPRES-CIRSOC 103 Parte II §3.8.1 (`couplingBeamDesign`):
 * diagonals once vn reaches 0.10·(ℓn/h)·√f'c, each group VE / (2·0.90·fy·sin α). α joins the
 * groups' centroids, `cover` from the faces. Lines only where the diagonals are needed; below,
 * the lintel is the frame beam its row designs.
 */
export function couplingLines(row: BeamRow, o: { code: SheetCode; seismic: boolean; fc: number; fy: number; cover: number; diameters: readonly number[] }): { lines: CheckLine[]; diagonal?: CouplingDiagonal } {
  if (!o.seismic || !ACI_LIKE.has(o.code)) return { lines: [] };
  const { length: ln, h, b } = row.demand;
  const vu = row.demand.vu.value;
  const acw = b * h;
  const run = Math.hypot(ln, h - 2 * o.cover);
  const provided = (g: CouplingDiagonal) => g.bars * barArea(g.dia) * 100;
  const said = (g: CouplingDiagonal) => `${g.bars} Ø${g.dia} = ${provided(g).toFixed(0)} mm²`;
  if (o.code === 'cirsoc201-2025') {
    const d = couplingBeamDesign({ ln, h, bw: b, d: h - o.cover, Vu: vu, fc: o.fc, fy: o.fy, diagonalCover: o.cover });
    if (!d.diagonal || d.ash === null) return { lines: [] };
    const g = diagonalBars(d.ash * 1e6, o.diameters, run, o.fy, o.fc, 1.5);
    return { lines: [check('rcSheets.v.couplingDiagonal', provided(g) >= g.required - 1e-6, { clause: 'INPRES-CIRSOC 103-II §3.8.1.4', demand: `Ash = ${g.required.toFixed(0)} mm² (vn = ${d.vn.toFixed(2)} MPa ≥ ${d.vLimit.toFixed(2)} MPa)`, capacity: said(g), ratio: g.required / provided(g) })], diagonal: g };
  }
  const limit = 0.33 * Math.sqrt(o.fc) * acw * 1000;
  if (!(ln / h < 2) || !(vu > limit)) return { lines: [] };
  const alpha = Math.atan2(h - 2 * o.cover, ln);
  const avd = (vu / (2 * 0.85 * o.fy * 1000 * Math.sin(alpha))) * 1e6;
  const vnMax = 0.83 * Math.sqrt(o.fc) * acw * 1000;
  const g = diagonalBars(avd, o.diameters, run, o.fy, o.fc);
  return {
    lines: [
      check('rcSheets.v.couplingDiagonal', provided(g) >= g.required - 1e-6, { clause: '§18.10.7.4', demand: `Avd = ${g.required.toFixed(0)} mm² (Vu = ${vu.toFixed(1)} kN > ${limit.toFixed(1)} kN)`, capacity: said(g), ratio: g.required / provided(g) }),
      check('rcSheets.v.couplingLimit', vu / 0.85 <= vnMax, { clause: '§18.10.7.4(a)', demand: `Vu/φ = ${(vu / 0.85).toFixed(1)} kN`, capacity: `0.83·√f'c·Acw = ${vnMax.toFixed(1)} kN`, ratio: vu / 0.85 / vnMax }),
    ],
    diagonal: g,
  };
}
