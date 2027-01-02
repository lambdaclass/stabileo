/**
 * Two-way (punching) shear — CIRSOC 201-2025 §22.6.
 *
 * ── The finding that made this possible ────────────────────────
 *
 * An earlier audit concluded punching shear was blocked on a missing solver output,
 * because `QuadStress` carries membrane forces and bending moments (σxx, σyy, τxy, mx,
 * my, mxy) but no transverse shear vx / vy. That conclusion was reached by looking only
 * at the shell output, and it was wrong.
 *
 * Punching-shear demand is not a shell stress. It is the force transferred through the
 * connection, and equilibrium gives it directly from outputs the solver already
 * produces:
 *
 *   * At a slab-column joint, V_u is the STEP in the column's axial force across the
 *     slab level — what the column above delivers minus what the column below carries
 *     away. `ElementForces3D` carries the axial force at both member ends.
 *
 *   * At a footing, V_u is the column axial load less the soil pressure acting inside
 *     the critical perimeter. `reactions` carries the support force directly.
 *
 *   * The unbalanced moment M_sc transferred to the connection is likewise the step in
 *     the column end moments across the joint.
 *
 * This is exactly how a worked example computes it by hand, and it is exact rather than
 * approximate: it is a free body, not an interpolation. It needs no solver change.
 *
 * What it DOES need is the load applied inside the critical perimeter, which is
 * subtracted from the transferred force per the standard treatment. When that is not
 * known the correction is omitted, which is conservative (it over-states V_u), and the
 * result says so rather than hiding it.
 *
 * ── Normative content ──────────────────────────────────────────
 *
 * §22.6.4.1   the critical section is at d/2 from the column face, with a perimeter
 *             b_o that is a minimum; straight sides permitted for rectangular columns
 *             (§22.6.4.1.1); circular columns replaced by an equal-area square
 *             (§22.6.4.1.2)
 * §22.6.5.2   v_c is the least of Table 22.6.5.2 (a), (b), (c):
 *               (a) 0,33 λ_s λ √f'c
 *               (b) 0,17 (1 + 2/β) λ_s λ √f'c
 *               (c) 0,083 (2 + α_s d / b_o) λ_s λ √f'c
 * §22.6.5.3   α_s = 40 interior, 30 edge, 20 corner
 * §22.5.5.1.3 λ_s = √(2 / (1 + 0,004 d)) ≤ 1,0, with d in mm
 * §22.6.3.1   √f'c is capped at 8,3 MPa
 *
 * Pure: no store, no runes. All lengths in metres, forces in kN, stresses in MPa.
 */

import { perimeterAt, positionOf, type AskewEnds, type EdgeDistances } from './slab-free-edge';
import { criticalGeometry, designPunchingReinforcement, eccentricShear, type SlabResultant } from './punching-moment';
import type { PlanPoint } from './punching-cut';
import { clause, type ClauseRef } from '../../codes/regulation';

export type ColumnPosition = 'interior' | 'edge' | 'corner';

const R_CRIT = clause('cirsoc-201', '2025', '22.6.4.1', 'secciones críticas para corte en dos direcciones');
const R_VC = clause('cirsoc-201', '2025', 'Tabla 22.6.5.2', 'vc para elementos en dos direcciones sin armadura de corte');
const R_ALPHAS = clause('cirsoc-201', '2025', '22.6.5.3', 'valor de αs');
const R_LAMBDAS = clause('cirsoc-201', '2025', '22.5.5.1.3', 'factor de modificación por efecto de tamaño');
const R_SQRTFC = clause('cirsoc-201', '2025', '22.6.3.1', 'límite de √f´c');
const R_PHI = clause('cirsoc-201', '2025', '21.2', 'factores de reducción de resistencia');

/** §22.6.5.3 — α_s by column position. */
export const ALPHA_S: Readonly<Record<ColumnPosition, number>> = Object.freeze({
  interior: 40, edge: 30, corner: 20,
});

/** What openings leave of a control section they take a whole side of: a position by its sides, four interior, three edge, two corner (NSR-10 CR11.11.2.1), and its length, m. */
export interface SidesLeft { position: ColumnPosition; bo: number }

/** αs and the length it goes with: the section's own or what openings leave of it, whichever gives less strength. */
export function alphaOver(bo: number, position: ColumnPosition, left?: SidesLeft): { alphaS: number; bo: number } {
  const own = { alphaS: ALPHA_S[position], bo }, rest = left && { alphaS: ALPHA_S[left.position], bo: left.bo };
  return rest && rest.alphaS / rest.bo < own.alphaS / own.bo ? rest : own;
}

/** §21.2 — φ for shear. */
export const PHI_SHEAR = 0.75;

/** §22.5.5.1.3 — size-effect modification factor. `d` in metres. */
export function sizeEffectFactor(d: number): number {
  return Math.min(1.0, Math.sqrt(2 / (1 + 0.004 * (d * 1000))));
}

/** §22.6.3.1 — √f'c capped at 8,3 MPa. */
export function sqrtFcCapped(fc: number): number {
  return Math.min(Math.sqrt(fc), 8.3);
}

// ─── Critical section ────────────────────────────────────────────

export interface CriticalSection {
  /** Perimeter b_o of the critical section, m. */
  bo: number;
  /** Ratio β of long to short side of the loaded area. */
  beta: number;
  /** Effective depth d used, m. */
  d: number;
  /** Plan area enclosed by the critical perimeter, m². */
  enclosedArea: number;
  refs: ClauseRef[];
  notes: string[];
}

/**
 * Critical section at d/2 from the column face, with straight sides (§22.6.4.1.1).
 *
 * `position` truncates the perimeter at a free edge: an edge column has three sides
 * contributing, a corner column two. Using the full interior perimeter for an edge
 * column over-states the resistance by roughly a third, which is the single most common
 * punching-shear error.
 */
export function criticalSection(
  columnB: number, columnH: number, d: number, position: ColumnPosition,
  shape: 'rect' | 'circular' = 'rect',
  open?: EdgeDistances,
): CriticalSection {
  const notes: string[] = [];
  let b = columnB;
  let h = columnH;

  if (shape === 'circular') {
    // §22.6.4.1.2 — a circular column may be replaced by a square of equal area.
    const side = Math.sqrt(Math.PI * (columnB / 2) ** 2);
    b = side; h = side;
    notes.push('Columna circular reemplazada por una columna cuadrada de área equivalente (22.6.4.1.2).');
  }

  const bx = b + d;   // side length of the critical rectangle, x direction
  const hy = h + d;

  let bo: number;
  let enclosedArea: number;
  switch (position) {
    case 'interior':
      bo = 2 * (bx + hy);
      enclosedArea = bx * hy;
      break;
    case 'edge':
      // Three sides: the perimeter is truncated at the free edge, and the two sides that meet
      // it run c + d/2 to the edge, not c + d (they were taken at the interior length, which
      // over-stated bo by d). The load standing INSIDE the perimeter is truncated with it — the
      // d/2 strip past the free edge stands on air, and deducting it would under-state V_u.
      bo = 2 * (bx - d / 2) + hy;
      enclosedArea = (bx - d / 2) * hy;
      notes.push('Columna de borde: el perímetro crítico se trunca en el borde libre (tres lados).');
      break;
    case 'corner':
      bo = (bx - d / 2) + (hy - d / 2);
      // Two free edges: the enclosed area loses the d/2 strip on BOTH sides.
      enclosedArea = (bx - d / 2) * (hy - d / 2);
      notes.push('Columna de esquina: el perímetro crítico se trunca en dos bordes libres (dos lados).');
      break;
  }

  if (open && positionOf(open) === position) {
    bo = perimeterAt(b, h, d / 2, open);
    enclosedArea = ((open.px ?? bx / 2) + (open.nx ?? bx / 2)) * ((open.py ?? hy / 2) + (open.ny ?? hy / 2));
  }

  const long = Math.max(b, h);
  const short = Math.min(b, h);

  return {
    bo,
    beta: short > 0 ? long / short : 1,
    d,
    enclosedArea,
    refs: [R_CRIT],
    notes,
  };
}

// ─── Demand, by equilibrium ──────────────────────────────────────

export interface PunchingDemandInput {
  /**
   * Axial force in the column ABOVE the connection, kN, compression positive.
   * Omit when there is no column above (a roof-level or footing connection).
   */
  axialAbove?: number;
  /**
   * Axial force in the column BELOW the connection, kN, compression positive.
   * Omit at a footing, where `supportReaction` is used instead.
   */
  axialBelow?: number;
  /**
   * Support reaction at the connection, kN. Used at a footing, where the reaction IS
   * the transferred force.
   */
  supportReaction?: number;
  /**
   * Distributed load acting on the slab inside the critical perimeter, kPa. Subtracted
   * from the transferred force per the standard treatment. Omit when unknown — the
   * result then says the correction was not applied, which is conservative.
   */
  loadInsidePerimeter?: number;
  /** Step in column end moment about x across the connection, kN·m. */
  unbalancedMomentX?: number;
  /** Step in column end moment about y across the connection, kN·m. */
  unbalancedMomentY?: number;
  /**
   * Set when the caller KNOWS an unbalanced moment reaches this connection and could not
   * form it.
   *
   * The distinction between this and `unbalancedMomentX = 0` is the whole point. Zero is a
   * measurement: nothing is transferred, and direct shear is the entire demand. An absent
   * value that the caller never computed is not a measurement, and treating the two the same
   * is how a footing with an applied moment came to be reported as a direct-shear pass — the
   * refusal below was already written and simply never reached, because nothing upstream
   * supplied the moment it tests.
   *
   * A connection in this state is UNSUPPORTED, with this string as the reason.
   */
  momentTransferNotFormed?: string;
}

export type DemandOutcome = 'DERIVED' | 'UNAVAILABLE';

export interface PunchingDemand {
  outcome: DemandOutcome;
  /** Factored two-way shear V_u, kN. Zero when unavailable. */
  Vu: number;
  /** Unbalanced moment magnitude transferred, kN·m. */
  Msc: number;
  /** How V_u was obtained, in words, for the calculation memo. */
  derivation: string;
  /** True when the inside-perimeter load correction was NOT applied. */
  conservative: boolean;
  /** Why it is unavailable, when it is. */
  unavailableReason?: string;
  refs: ClauseRef[];
}

/**
 * Derive the punching-shear demand by equilibrium at the connection.
 *
 * Returns UNAVAILABLE, with a reason, when neither a column-axial step nor a support
 * reaction is present. It never returns a guessed number — a punching check computed
 * from an invented demand is worse than no check, because it looks like one.
 */
export function derivePunchingDemand(
  input: PunchingDemandInput, critical: CriticalSection,
): PunchingDemand {
  const refs = [clause('cirsoc-201', '2025', '22.6.4', 'corte en dos direcciones')];
  const msc = Math.hypot(input.unbalancedMomentX ?? 0, input.unbalancedMomentY ?? 0);

  let transferred: number;
  let derivation: string;

  if (input.supportReaction !== undefined) {
    transferred = Math.abs(input.supportReaction);
    derivation =
      `V transferida = reacción de apoyo = ${transferred.toFixed(1)} kN ` +
      '(equilibrio en la fundación).';
  } else if (input.axialAbove !== undefined || input.axialBelow !== undefined) {
    const above = input.axialAbove ?? 0;
    const below = input.axialBelow ?? 0;
    transferred = Math.abs(below - above);
    derivation =
      `V transferida = salto de la fuerza axial de la columna en el nudo = ` +
      `|${below.toFixed(1)} − ${above.toFixed(1)}| = ${transferred.toFixed(1)} kN ` +
      '(cuerpo libre del nudo; equilibrio exacto, no una interpolación).';
  } else {
    return {
      outcome: 'UNAVAILABLE',
      Vu: 0, Msc: msc, conservative: false,
      derivation: '',
      unavailableReason:
        'No hay fuerza axial de columna ni reacción de apoyo en este nudo, de modo que la ' +
        'fuerza transferida no puede plantearse por equilibrio. El punzonado queda como ' +
        'no verificado; no se adopta un valor supuesto.',
      refs,
    };
  }

  let Vu = transferred;
  let conservative = true;
  if (input.loadInsidePerimeter !== undefined) {
    const inside = input.loadInsidePerimeter * critical.enclosedArea;
    Vu = Math.max(0, transferred - inside);
    conservative = false;
    derivation +=
      ` Se descuenta la carga dentro del perímetro crítico: ${input.loadInsidePerimeter.toFixed(2)} ` +
      `kPa × ${critical.enclosedArea.toFixed(3)} m² = ${inside.toFixed(1)} kN. ` +
      `Vu = ${Vu.toFixed(1)} kN.`;
  } else {
    derivation +=
      ' No se descuenta la carga dentro del perímetro crítico porque no está disponible; ' +
      'el resultado es conservador (Vu queda sobreestimado).';
  }

  return { outcome: 'DERIVED', Vu, Msc: msc, derivation, conservative, refs };
}

// ─── Resistance ──────────────────────────────────────────────────

export interface PunchingResistance {
  /** Governing v_c, MPa. */
  vc: number;
  /** The three Table 22.6.5.2 candidates, MPa, in printed order. */
  candidates: { a: number; b: number; c: number };
  /** Which of (a), (b), (c) governed. */
  governedBy: 'a' | 'b' | 'c';
  lambdaS: number;
  alphaS: number;
  refs: ClauseRef[];
}

/**
 * v_c per Table 22.6.5.2 — the least of the three expressions.
 *
 * `lambda` is the lightweight-concrete factor (§19.2.4); 1.0 for normal-weight.
 */
export function punchingResistance(
  fc: number, critical: CriticalSection, position: ColumnPosition, lambda = 1.0, left?: SidesLeft,
): PunchingResistance {
  const lambdaS = sizeEffectFactor(critical.d);
  const { alphaS, bo } = alphaOver(critical.bo, position, left);
  const root = sqrtFcCapped(fc);
  const base = lambdaS * lambda * root;

  const a = 0.33 * base;
  const b = 0.17 * (1 + 2 / critical.beta) * base;
  const c = 0.083 * (2 + (alphaS * critical.d) / bo) * base;

  const vc = Math.min(a, b, c);
  const governedBy = vc === a ? 'a' : vc === b ? 'b' : 'c';

  return {
    vc,
    candidates: { a, b, c },
    governedBy,
    lambdaS,
    alphaS,
    refs: [R_VC, R_ALPHAS, R_LAMBDAS, R_SQRTFC],
  };
}

// ─── The check ───────────────────────────────────────────────────

export type PunchingStatus = 'OK' | 'FAIL' | 'UNSUPPORTED';

/**
 * What happened to the unbalanced moment at this connection.
 *
 * Four states, and they are four because they call for four different readings. The two
 * UNSUPPORTED members are named so a consumer can distinguish "the moment is there and this
 * app cannot check what it does" from "nobody formed the moment" — the first is a capability
 * gap with a known remedy (§8.4.4.2), the second is a wiring gap, and reporting them as one
 * string would send a reader to the wrong one half the time.
 */
export type MomentTransferStatus =
  /** Nothing is transferred. The direct-shear check IS the punching check. */
  | 'NONE'
  /**
   * A moment is transferred and it is below the stated significance threshold.
   *
   * A tolerance, named as one: `momentTolerance · V_u · d`. It exists because an exactly-zero
   * moment is a modelling idealisation and a check that refused at 1e-12 kN·m would refuse
   * every real footing. It is NOT a claim that §8.4.4.2 was satisfied.
   */
  | 'NEGLIGIBLE'
  /** Transferred, significant, and checked by the eccentric-shear model of §8.4.4.2. */
  | 'EVALUATED'
  /** Transferred, significant, and §8.4.4.2 could not be evaluated. */
  | 'UNSUPPORTED_MOMENT_TRANSFER_NOT_EVALUATED'
  /** The caller could not form the moment at all — see `momentTransferNotFormed`. */
  | 'UNSUPPORTED_MOMENT_NOT_FORMED';

export interface PunchingMomentTransfer {
  status: MomentTransferStatus;
  /** Components about the two plan axes, kN·m, magnitudes. */
  MscX: number;
  MscY: number;
  /** Resultant magnitude `√(Msc_x² + Msc_y²)`, kN·m. */
  Msc: number;
  /** The significance threshold `tol · V_u · d` this was compared against, kN·m. */
  threshold: number;
  /** True when `Msc` exceeded `threshold`. */
  significant: boolean;
  /** Why the moment could not be formed, when that is the status. */
  notFormedReason?: string;
  refs: ClauseRef[];
}

export interface PunchingCheck {
  status: PunchingStatus;
  /** Applied shear stress v_u, MPa. */
  vu: number;
  /** Design resistance φ v_c, MPa. */
  phiVc: number;
  /** Utilization v_u / (φ v_c), the app's demand/capacity convention. */
  utilization: number;
  demand: PunchingDemand;
  resistance: PunchingResistance | null;
  critical: CriticalSection;
  /**
   * The unbalanced moment, and what was done about it.
   *
   * Always present, including when nothing is transferred, so a consumer never has to read
   * absence as zero. `status` here is the thing that decides whether `status` above may be OK.
   */
  momentTransfer: PunchingMomentTransfer;
  /** Full memo lines for the certificate. */
  memo: string[];
  refs: ClauseRef[];
  /** Present when status is UNSUPPORTED. */
  unsupportedReason?: string;
  /** §8.4.4.2: the stresses from the direct shear and from each moment, when evaluated. */
  eccentric?: import('./punching-moment').EccentricShear;
  /** Stirrups the shear needs where the concrete alone does not carry it (§22.6.6). */
  reinforcement?: import('./punching-moment').PunchingReinforcement;
  /** Perimeter lost to openings within 4·h (§22.6.4.3), m. */
  openingLoss?: number;
}

/** §8.4.4.2 — the eccentric-shear moment transfer, evaluated by `eccentricShear` when the moment is significant. */
const R_MOMENT_TRANSFER = clause('cirsoc-201', '2025', '8.4.4.2',
  'transferencia de momento por corte excéntrico');

/**
 * Two-way shear check: direct shear, and the moment transfer where the unbalanced moment matters.
 *
 * Moment transfer (γ_v M_sc eccentric shear, §8.4.4.2) is evaluated when the unbalanced moment
 * exceeds `momentTolerance`·V_u·d, or when an opening cuts the perimeter: `eccentricShear` takes
 * the critical perimeter's Jc and the γ_f / γ_v split and the check reads the stress at the
 * farthest corner. Below the threshold direct shear governs and the memo says so. A caller that
 * cannot form the moment (`momentTransferNotFormed`) gets UNSUPPORTED, never a direct-shear pass.
 *
 * ── The refusal that was never reached ─────────────────────────
 *
 * That downgrade has been written since this module was first committed, and until now no
 * caller could trigger it. `checkFooting` passed a demand carrying `supportReaction` and
 * `loadInsidePerimeter` and NOTHING about the moment, so `M_sc` was `hypot(0, 0)` for every
 * footing in the project — including a footing designed for a 125 kN·m factored moment, whose
 * flexural steel was sized for that moment three functions away. The check was honest about
 * what it does; the wiring made it moot.
 *
 * So the moment is now a REQUIRED part of the conversation rather than an optional one: a
 * caller that does not know the moment says so with `momentTransferNotFormed`, and that is
 * also UNSUPPORTED. There is no longer an input under which an unchecked moment reads as zero.
 */
export function checkPunchingShear(opts: {
  fc: number;
  columnB: number;
  columnH: number;
  /** Effective depth of the slab or footing, m. */
  d: number;
  position: ColumnPosition;
  shape?: 'rect' | 'circular';
  lambda?: number;
  demand: PunchingDemandInput;
  /** Treat a non-zero unbalanced moment as significant above this fraction of V_u·d. */
  momentTolerance?: number;
  /** For an edge column, the axis perpendicular to its free edge (default x, along columnB). */
  edgeAxis?: 'x' | 'y';
  /** Where the slab ends round the column, from its centre; absent, at the faces of the sides `position` frees. */
  open?: EdgeDistances;
  ends?: AskewEnds;
  /** Where the slab alone brings the load, and so the sense of its moment is known (`eccentricShear`). */
  resultant?: SlabResultant;
  /** The openings that count against the perimeter (§22.6.4.3), in the column's axes about its centre, m: how near one has to be is the caller's. */
  openings?: ReadonlyArray<readonly PlanPoint[]>;
  /** What those openings leave, where they take a whole side. */
  left?: SidesLeft;
  /** Yield strength of punching stirrups, MPa; given, a shortfall is designed for. */
  fyt?: number;
}): PunchingCheck {
  const critical = criticalSection(opts.columnB, opts.columnH, opts.d, opts.position, opts.shape, opts.open);
  const demand = derivePunchingDemand(opts.demand, critical);
  const memo: string[] = [...critical.notes];
  const mscX = Math.abs(opts.demand.unbalancedMomentX ?? 0);
  const mscY = Math.abs(opts.demand.unbalancedMomentY ?? 0);
  const notFormed = opts.demand.momentTransferNotFormed;

  if (demand.outcome === 'UNAVAILABLE') {
    return {
      status: 'UNSUPPORTED',
      vu: 0, phiVc: 0, utilization: 0,
      demand, resistance: null, critical,
      // With no transferred force there is no `V_u · d` to measure a moment against, so the
      // moment is reported as unformed rather than as zero — the force is what is missing,
      // and inventing a threshold of zero would make any moment look significant for the
      // wrong reason.
      momentTransfer: {
        status: 'UNSUPPORTED_MOMENT_NOT_FORMED',
        MscX: mscX, MscY: mscY, Msc: Math.hypot(mscX, mscY),
        threshold: 0, significant: false,
        notFormedReason: notFormed
          ?? 'No hay fuerza transferida, de modo que no hay demanda contra la cual medir el ' +
             'momento no balanceado.',
        refs: [R_MOMENT_TRANSFER],
      },
      memo: [...memo, demand.unavailableReason ?? ''],
      refs: [R_CRIT],
      unsupportedReason: demand.unavailableReason,
    };
  }

  memo.push(demand.derivation);
  memo.push(
    `Perímetro crítico a d/2 de la cara: bo = ${critical.bo.toFixed(3)} m, ` +
    `β = ${critical.beta.toFixed(2)}, d = ${(critical.d * 1000).toFixed(0)} mm.`);

  const resistance = punchingResistance(opts.fc, critical, opts.position, opts.lambda, opts.left);
  const phiVc = PHI_SHEAR * resistance.vc;

  // v_u = V_u / (b_o d). kN / m² -> kPa; /1000 -> MPa.
  const vu = demand.Vu / (critical.bo * critical.d) / 1000;

  memo.push(
    `vc = mín(${resistance.candidates.a.toFixed(3)}; ${resistance.candidates.b.toFixed(3)}; ` +
    `${resistance.candidates.c.toFixed(3)}) = ${resistance.vc.toFixed(3)} MPa ` +
    `(gobierna la expresión ${resistance.governedBy}; λs = ${resistance.lambdaS.toFixed(3)}, ` +
    `αs = ${resistance.alphaS}).`,
    `vu = ${demand.Vu.toFixed(1)} / (${critical.bo.toFixed(3)} × ${critical.d.toFixed(3)}) = ` +
    `${vu.toFixed(3)} MPa contra φvc = ${phiVc.toFixed(3)} MPa.`);

  const utilization = phiVc > 0 ? vu / phiVc : Infinity;

  // Moment transfer: significant above `tol`·Vu·d, then evaluated by §8.4.4.2 below.
  const tol = opts.momentTolerance ?? 0.02;
  const threshold = tol * Math.max(demand.Vu * opts.d, 1e-9);
  const momentSignificant = demand.Msc > threshold;

  /**
   * The caller could not form the moment. That is UNSUPPORTED regardless of the magnitude
   * it happened to pass, and it is tested BEFORE significance: a caller that says "there is
   * a moment here and I cannot form it" has not given a number for the threshold to judge.
   */
  if (notFormed !== undefined) {
    return {
      status: 'UNSUPPORTED',
      vu, phiVc, utilization,
      demand, resistance, critical,
      momentTransfer: {
        status: 'UNSUPPORTED_MOMENT_NOT_FORMED',
        MscX: mscX, MscY: mscY, Msc: demand.Msc,
        threshold, significant: momentSignificant,
        notFormedReason: notFormed,
        refs: [R_MOMENT_TRANSFER],
      },
      memo: [...memo,
        `El momento no balanceado transferido al nudo no pudo plantearse: ${notFormed} ` +
        'Verificar sólo el corte directo daría por aprobado un nudo cuyo momento nadie ' +
        'evaluó. Punzonado NO VERIFICADO en este nudo.'],
      refs: [...critical.refs, ...resistance.refs, R_PHI, R_MOMENT_TRANSFER],
      unsupportedReason:
        `No se pudo plantear la transferencia de momento no balanceado: ${notFormed}`,
    };
  }

  // A circular column as the square of equal area (22.6.4.1.2), as the section above.
  const eq = opts.shape === 'circular' ? Math.sqrt(Math.PI * (opts.columnB / 2) ** 2) : 0;
  const gB = eq || opts.columnB, gH = eq || opts.columnH;
  const geom = criticalGeometry(gB, gH, opts.d, opts.position, opts.edgeAxis, opts.open, opts.ends, opts.openings);
  const openingLoss = geom.lost > 1e-9 ? geom.lost : 0;
  if (openingLoss > 0) memo.push(`Aberturas cerca de la columna: el perímetro efectivo pierde ${openingLoss.toFixed(3)} m (22.6.4.3).`);

  const cutByEdge = opts.open !== undefined && opts.position !== 'interior';
  if (momentSignificant || openingLoss > 0 || cutByEdge) {
    // §8.4.4.2: the eccentric-shear model, both moments at the farthest corner.
    // An edge column whose free edge is not said: both orientations, the worse kept.
    const axes: Array<'x' | 'y'> = opts.position === 'edge' && !opts.edgeAxis && !opts.open ? ['x', 'y'] : [opts.edgeAxis ?? 'x'];
    const ecc = axes.map((edgeAxis) => eccentricShear({
      b: gB, h: gH, d: opts.d, position: opts.position, edgeAxis, ...(opts.open ? { open: opts.open } : {}), ...(opts.ends ? { ends: opts.ends } : {}),
      Vu: demand.Vu, Mx: opts.demand.unbalancedMomentX ?? 0, My: opts.demand.unbalancedMomentY ?? 0, ...(opts.resultant ? { resultant: opts.resultant } : {}), ...(opts.openings ? { openings: opts.openings } : {}),
    })).reduce((p, q) => (q.vu > p.vu ? q : p));
    const util = phiVc > 0 ? ecc.vu / phiVc : Infinity;
    memo.push(
      `Transferencia de momento por corte excéntrico (8.4.4.2): γv = ${ecc.gammaVx.toFixed(3)} / ${ecc.gammaVy.toFixed(3)}, ` +
      `Jc = ${ecc.geometry.JcX.toExponential(3)} / ${ecc.geometry.JcY.toExponential(3)} m⁴, Msc al baricentro = ${ecc.MscX.toFixed(1)} / ${ecc.MscY.toFixed(1)} kN·m; ` +
      `vu = ${ecc.vDirect.toFixed(3)} + ${ecc.vMomentX.toFixed(3)} + ${ecc.vMomentY.toFixed(3)} = ${ecc.vu.toFixed(3)} MPa contra φvc = ${phiVc.toFixed(3)} MPa.`);
    const reinforcement = util > 1 && opts.fyt && !openingLoss ? designPunchingReinforcement({
      vu: ecc.vu, Vu: demand.Vu, fc: opts.fc, fyt: opts.fyt, b: gB, h: gH, d: opts.d,
      bo: ecc.geometry.bo, lambdaS: resistance.lambdaS, position: opts.position, ...(opts.open ? { open: opts.open } : {}),
    }) : undefined;
    if (reinforcement) memo.push(reinforcement.overCeiling
      ? 'vu supera 0,5√f´c: la armadura de punzonado no alcanza; hace falta más espesor, ábaco o columna mayor (22.6.6.2).'
      : `Armadura de punzonado: ${reinforcement.legs} ramas Ø${reinforcement.legDiameter} por línea, c/${(reinforcement.spacing * 100).toFixed(1)} cm, ${reinforcement.lines} línea(s) hasta ${(reinforcement.extent * 100).toFixed(0)} cm de la cara (22.6.7).`);
    const passes = util <= 1.0 || (!!reinforcement && !reinforcement.overCeiling);
    return {
      status: passes ? 'OK' : 'FAIL',
      vu: ecc.vu, phiVc, utilization: util,
      demand, resistance, critical,
      momentTransfer: {
        status: momentSignificant ? 'EVALUATED' : (demand.Msc > 0 ? 'NEGLIGIBLE' : 'NONE'),
        MscX: mscX, MscY: mscY, Msc: demand.Msc,
        threshold, significant: momentSignificant,
        refs: [R_MOMENT_TRANSFER],
      },
      memo, refs: [...critical.refs, ...resistance.refs, R_PHI, R_MOMENT_TRANSFER],
      eccentric: ecc, ...(reinforcement ? { reinforcement } : {}), ...(openingLoss > 0 ? { openingLoss } : {}),
    };
  }

  if (demand.conservative) {
    memo.push(
      'Nota: no se descontó la carga dentro del perímetro crítico, por lo que la ' +
      'verificación es conservadora.');
  }
  if (demand.Msc > 0) {
    // A moment below the threshold is still a moment, and the tolerance that let it past is
    // named. Silence here would present a tolerance as an exact zero.
    memo.push(
      `Momento no balanceado Msc = ${demand.Msc.toFixed(3)} kN·m, por debajo del umbral de ` +
      `significancia ${threshold.toFixed(3)} kN·m (${(tol * 100).toFixed(0)} % de Vu·d): ` +
      'gobierna el corte directo. No es una verificación del artículo 8.4.4.2.');
  }

  const direct = utilization > 1 && opts.fyt ? designPunchingReinforcement({
    vu, Vu: demand.Vu, fc: opts.fc, fyt: opts.fyt, b: opts.columnB, h: opts.columnH, d: opts.d,
    bo: critical.bo, lambdaS: resistance.lambdaS, position: opts.position, ...(opts.open ? { open: opts.open } : {}),
  }) : undefined;
  if (direct) memo.push(direct.overCeiling
    ? 'vu supera 0,5√f´c: la armadura de punzonado no alcanza (22.6.6.2).'
    : `Armadura de punzonado: ${direct.legs} ramas Ø${direct.legDiameter} por línea, c/${(direct.spacing * 100).toFixed(1)} cm, ${direct.lines} línea(s) (22.6.7).`);
  return {
    status: utilization <= 1.0 || (!!direct && !direct.overCeiling) ? 'OK' : 'FAIL',
    ...(direct ? { reinforcement: direct } : {}),
    vu, phiVc, utilization,
    demand, resistance, critical,
    momentTransfer: {
      status: demand.Msc > 0 ? 'NEGLIGIBLE' : 'NONE',
      MscX: mscX, MscY: mscY, Msc: demand.Msc,
      threshold, significant: false,
      refs: demand.Msc > 0 ? [R_MOMENT_TRANSFER] : [],
    },
    memo,
    refs: [...critical.refs, ...resistance.refs, R_PHI],
  };
}
