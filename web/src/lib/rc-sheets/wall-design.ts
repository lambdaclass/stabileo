/**
 * Wall checks — CIRSOC 201-2025 Chapter 11.
 *
 * ── Where the demand comes from ────────────────────────────────
 *
 * The same `QuadStress` the slab engine reads, used differently. For a wall the
 * membrane components carry the work: `sigmaYy` integrated over the thickness gives the
 * vertical axial force per unit length, `tauXy` gives the in-plane shear flow, and the
 * variation of `sigmaYy` across the wall length gives the in-plane bending. Out-of-plane
 * bending comes from `mx`/`my`.
 *
 * ── Normative content ──────────────────────────────────────────
 *
 * §11.3.1.1  minimum thickness: the greater of 100 mm and 1/25 of the lesser of the
 *            unsupported length and unsupported height, for bearing walls
 * §11.5.4.2  in-plane shear strength V_n ≤ 0,66 √f'c A_cv (0,83 in CIRSOC 201-2005)
 * §11.6.1    minimum distributed reinforcement, Tabla 11.6.1, by each direction's bar size
 *            and f_y; §11.6.2 where the in-plane shear passes 0,04·φ·λ·√f'c·Acv
 * §11.7.2    longitudinal bar spacing ≤ the lesser of 3h and 450 mm
 * §11.7.3    transverse bar spacing ≤ the lesser of 3h and 450 mm
 * §11.7.5    reinforcement around openings
 *
 * ── Seismic ────────────────────────────────────────────────────
 *
 * Boundary elements are a seismic-detailing subject governed by INPRES-CIRSOC 103
 * Parte II, which is not implemented here. A wall in a seismic project therefore gets an
 * explicit unsupported condition rather than a non-seismic boundary element that would
 * look like a complete design. That is the honest split between this branch and PR19.
 *
 * Pure: no store, no runes. Forces kN, lengths m, stresses MPa.
 */

import { clause, type ClauseRef, type RegulationEdition } from '../codes/regulation';
import { sqrtFcCapped } from '../engine/detailing/punching-shear';
import { EngineMessageError, msg } from '../codes/message';
import { PHI_TENSION, shearFy } from '../engine/codes/argentina/cirsoc201-basis';

/** §21.2 — φ for shear and for compression-controlled sections. */
export const PHI_WALL_SHEAR = 0.75;
export const PHI_WALL_AXIAL = 0.65;

// ─── Minimum reinforcement ───────────────────────────────────────

export interface WallReinforcementRatios {
  /** Longitudinal (vertical) ratio ρ_l. */
  rhoL: number;
  /** Transverse (horizontal) ratio ρ_t. */
  rhoT: number;
  refs: ClauseRef[];
  note: string;
}

export function wallBaseEdges<P extends { x: number; y: number; z?: number }>(
  points: readonly P[], elevation: number, tolerance: number, along: (point: P) => number,
) {
  return points.flatMap((start, i) => {
    const end = points[(i + 1) % points.length]!;
    if (Math.abs((start.z ?? 0) - elevation) >= tolerance || Math.abs((end.z ?? 0) - elevation) >= tolerance) return [];
    const a = along(start), b = along(end);
    const width = Math.abs(b - a);
    if (width === 0) return [];
    return [{ start, end, width, u: (a + b) / 2, x: (start.x + end.x) / 2, y: (start.y + end.y) / 2 }];
  });
}

/** P, M and V at a wall's base from its bottom strips; `sigma` is negative in compression and `pu` comes out positive. A strip read `dz` above the base carries its shear's moment down to it, M = Σ f·e + Σ V·dz. */
export function wallBaseResultants(
  strips: ReadonlyArray<{ u: number; width: number; thickness: number; sigma: number; tau: number; dz?: number }>, centre: number,
): { pu: number; mu: number; vu: number } {
  let pu = 0, mu = 0, vu = 0;
  for (const s of strips) {
    const f = -s.sigma * s.thickness * s.width, v = s.tau * s.thickness * s.width;
    pu += f;
    mu += f * (s.u - centre) + v * (s.dz ?? 0);
    vu += v;
  }
  return { pu, mu, vu };
}

/**
 * The bending each strip carries about its own middle, which reading one stress a shell leaves out: 1/n² of the moment
 * with n equal shells along the wall. Taken with the slope of the stresses along the cut; same sign as `mu` in `wallBaseResultants`.
 */
export function momentWithinShells(strips: ReadonlyArray<{ u: number; width: number; thickness: number; sigma: number }>): number {
  const area = strips.reduce((s, x) => s + x.width * x.thickness, 0);
  if (strips.length < 2 || !(area > 0)) return 0;
  const mean = strips.reduce((s, x) => s + x.u * x.width * x.thickness, 0) / area;
  let sxy = 0, sxx = 0, own = 0;
  for (const x of strips) {
    const a = x.width * x.thickness;
    sxy += -x.sigma * a * (x.u - mean);
    sxx += a * (x.u - mean) ** 2;
    own += (x.thickness * x.width ** 3) / 12;
  }
  return sxx > 0 ? (sxy / sxx) * own : 0;
}

/**
 * The minimum distributed reinforcement of a cast-in-place wall, CIRSOC 201-2025 §11.6
 * (docs/codes/CIRSOC/markdown/cirsoc-201-2025/capitulo-11-tabiques.md:517-575, 590-608).
 *
 * Vu ≤ 0,04·φ·αc·λ·√f'c·Acv in the plane (§11.6.1, αc of §11.5.4.3, λ = 1), Tabla 11.6.1, deformed bars cast in place, by
 * the size of the bars in each direction (ρl for the verticals, ρt for the horizontals):
 *     ≤ 16 mm, fy ≥ 420 MPa:   ρl 0,0012   ρt 0,0020
 *     ≤ 16 mm, fy < 420 MPa:   ρl 0,0015   ρt 0,0025
 *     > 16 mm, any fy:         ρl 0,0015   ρt 0,0025
 * Vu above it (§11.6.2): ρt ≥ 0,0025 and ρl ≥ max(0,0025; 0,0025 + 0,5·(2,5 − hw/ℓw)·(ρt − 0,0025))
 * (11.6.2), ρt the horizontal ratio provided. "No necesita exceder el ρt requerido para
 * resistencia" is a relaxation and is not taken. √f'c is capped at 8,3 MPa in the threshold (the
 * lower threshold: the safe side).
 *
 * Without `shear` (the in-plane shear unknown) the table applies.
 */
/** §11.5.4.3: αc, 0,25 up to hw/ℓw = 1,5 and 0,17 from 2,0, linear between. */
export function wallAlphaC(hwOverLw: number): number {
  if (hwOverLw <= 1.5) return 0.25;
  if (hwOverLw >= 2.0) return 0.17;
  return 0.25 - (0.25 - 0.17) * (hwOverLw - 1.5) / 0.5;
}

export function minimumWallRatios(
  barDiameterMm: number, fy: number, edition: RegulationEdition,
  opts: {
    /** The horizontal bars' diameter, when it is not the verticals'. */
    horizontalDiameterMm?: number;
    shear?: { vu: number; fc: number; acv: number; hw: number; lw: number; rhoTProvided?: number };
  } = {},
): WallReinforcementRatios {
  const hd = opts.horizontalDiameterMm ?? barDiameterMm;
  const small = (d: number) => d <= 16 && fy >= 420;
  const sh = opts.shear;
  const threshold = sh ? 0.04 * PHI_WALL_SHEAR * wallAlphaC(sh.hw / sh.lw) * sqrtFcCapped(sh.fc) * sh.acv * 1000 : Number.POSITIVE_INFINITY;
  if (sh && sh.vu > threshold) {
    const rhoT = 0.0025;
    const rt = Math.max(sh.rhoTProvided ?? rhoT, rhoT);
    const rhoL = Math.max(0.0025, 0.0025 + 0.5 * (2.5 - sh.hw / sh.lw) * (rt - 0.0025));
    return {
      rhoL, rhoT,
      refs: [clause('cirsoc-201', edition, '11.6.2', 'armadura mínima de tabiques con corte en el plano')],
      note: `Vu = ${sh.vu.toFixed(0)} kN > 0,04·φ·αc·λ·√f'c·Acv = ${threshold.toFixed(0)} kN (αc = ${wallAlphaC(sh.hw / sh.lw).toFixed(3)}): rigen ρt ≥ 0,0025 y ρl ≥ ${rhoL.toFixed(4)} (11.6.2).`,
    };
  }
  const rhoL = small(barDiameterMm) ? 0.0012 : 0.0015;
  const rhoT = small(hd) ? 0.0020 : 0.0025;
  return {
    rhoL, rhoT,
    refs: [clause('cirsoc-201', edition, '11.6.1', 'límites de la armadura en tabiques')],
    note: `Tabla 11.6.1: verticales Ø${barDiameterMm} ${small(barDiameterMm) ? '≤ 16 mm con fy ≥ 420 MPa' : '> 16 mm o fy < 420 MPa'} → ρl ≥ ${rhoL}; `
      + `horizontales Ø${hd} ${small(hd) ? '≤ 16 mm con fy ≥ 420 MPa' : '> 16 mm o fy < 420 MPa'} → ρt ≥ ${rhoT}.`
      + (small(barDiameterMm) && small(hd) ? ' Se aplican las cuantías reducidas.' : ' NO corresponden las cuantías reducidas en todas las direcciones.'),
  };
}

/** §11.7.2 / §11.7.3 — maximum bar spacing, the lesser of 3h and 450 mm. */
export function maxWallSpacing(
  thickness: number, edition: RegulationEdition,
): { spacing: number; refs: ClauseRef[] } {
  return {
    spacing: Math.min(3 * thickness, 0.45),
    refs: [clause('cirsoc-201', edition, '11.7.2', 'separación de la armadura longitudinal')],
  };
}

/** §11.3.1.1 — minimum thickness for a bearing wall. */
export function minimumWallThickness(
  unsupportedHeight: number, unsupportedLength: number, edition: RegulationEdition,
): { thickness: number; refs: ClauseRef[] } {
  return {
    thickness: Math.max(0.10, Math.min(unsupportedHeight, unsupportedLength) / 25),
    refs: [clause('cirsoc-201', edition, '11.3.1.1', 'espesor mínimo de tabiques')],
  };
}

// ─── In-plane shear ──────────────────────────────────────────────

export function wallConcreteShear(pu: number, acv: number, fc: number, lambda = 1): number {
  const axialStressMPa = Math.min(0, pu) / (1000 * acv);
  const alpha = 0.17 * Math.max(0, 1 + axialStressMPa / 3.5);
  return alpha * lambda * sqrtFcCapped(fc) * acv * 1000;
}

export function wallTensileCapacity(steelArea: number, fy: number): number {
  return PHI_TENSION * fy * steelArea * 1000;
}

export interface WallShearResult {
  /** Gross shear area A_cv, m². */
  acv: number;
  /** Applied factored shear, kN. */
  vu: number;
  /** φV_n, kN. */
  phiVn: number;
  /** The §11.5.4.6 upper limit on V_n, kN. */
  vnLimit: number;
  utilization: number;
  ok: boolean;
  /** True when the section is at the code's absolute ceiling and steel cannot help. */
  atLimit: boolean;
  memo: string;
  refs: ClauseRef[];
}

/**
 * In-plane shear per §11.5.4.
 *
 * The §11.5.4.2 ceiling matters and is checked explicitly: above `0,66 √f'c A_cv` the
 * wall fails by web crushing and adding horizontal steel does not help. Reporting a
 * shortfall that more reinforcement would fix, when it would not, sends the engineer
 * down the wrong path.
 */
export function checkWallInPlaneShear(opts: {
  length: number;
  thickness: number;
  fc: number;
  vu: number;
  /** Horizontal reinforcement ratio actually provided. */
  rhoT: number;
  fy: number;
  pu: number;
  lambda?: number;
  edition: RegulationEdition;
}): WallShearResult {
  const acv = opts.length * opts.thickness;
  const root = sqrtFcCapped(opts.fc);
  const lambda = opts.lambda ?? 1;

  // Vc for a wall, the simple lower-bound form: 0,17 λ √f'c A_cv.
  if (opts.pu < 0 && opts.vu !== 0 && opts.edition !== '2025') {
    throw new EngineMessageError(msg('wall.tensionShearEdition', { edition: opts.edition }));
  }
  const vc = wallConcreteShear(opts.pu, acv, opts.fc, lambda);
  const vs = opts.rhoT * shearFy(opts.fy) * acv * 1000;
  // §11.5.4.2: Vn is capped at 0,66·√f'c·Acv. (0,83 was the CIRSOC 201-2005
  // value, reduced in the 2025 edition because Acv grew from h·d to h·ℓw.)
  const vnLimit = 0.66 * root * acv * 1000;
  const vn = Math.min(vc + vs, vnLimit);
  const phiVn = PHI_WALL_SHEAR * vn;
  const atLimit = vc + vs >= vnLimit - 1e-9;

  return {
    acv, vu: opts.vu, phiVn, vnLimit,
    utilization: phiVn > 0 ? opts.vu / phiVn : Infinity,
    ok: opts.vu <= phiVn,
    atLimit,
    memo:
      `Acv = ${opts.length.toFixed(2)} × ${opts.thickness.toFixed(3)} = ${acv.toFixed(3)} m². ` +
      `Vn = mín(Vc + Vs, 0,66√f´c·Acv) = mín(${((vc + vs) / 1).toFixed(0)}; ` +
      `${vnLimit.toFixed(0)}) = ${vn.toFixed(0)} kN; φVn = ${phiVn.toFixed(0)} kN contra ` +
      `Vu = ${opts.vu.toFixed(0)} kN.` +
      (atLimit
        ? ' La sección está en el techo de 11.5.4.2: por encima de ese valor el tabique ' +
          'falla por aplastamiento del alma y agregar armadura horizontal no ayuda.'
        : ''),
    refs: [
      clause('cirsoc-201', opts.edition, '11.5.4', 'esfuerzo de corte en el plano del tabique'),
      clause('cirsoc-201', opts.edition, '11.5.4.2', 'límite superior de Vn'),
      ...(opts.pu < 0 && opts.edition === '2025' ? [clause('cirsoc-201', opts.edition, '11.5.4.4', 'corte con tracción axial neta')] : []),
    ],
  };
}

// ─── Axial-flexural interaction ──────────────────────────────────

export interface WallAxialFlexureResult {
  /** Design moment capacity at the applied axial load, kN·m, when read by strain compatibility. */
  phiMn?: number;
  phiPn?: number;
  /** Factored axial force, kN, compression positive. */
  pu: number;
  /** Factored in-plane moment, kN·m. */
  mu: number;
  /** Nominal axial capacity at zero eccentricity, kN. */
  pn0: number;
  /** Approximate moment capacity at the applied axial load, kN·m. */
  mn: number;
  utilization: number;
  ok: boolean;
  memo: string;
  refs: ClauseRef[];
}

