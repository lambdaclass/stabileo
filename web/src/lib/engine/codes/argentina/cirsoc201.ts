import { copyVerificationCheck, verificationCheckFields, withDeferredVerificationSteps } from '../../verification-steps';
import { hasSecondaryShearDemand, type ConcurrentSectionDemand, type ConcurrentDemand } from '../../concurrent-demand';
// CIRSOC 201 — Reinforced Concrete Verification Engine
// Implements design checks for flexure, shear, and flexo-compression per Argentine code CIRSOC
// 201 (based on ACI 318). Flexure, shear, columns and biaxial bending are sized against the
// engine (`cirsoc201_design_beam`, `cirsoc201_check`, the section engine) by the edition asked
// for, 2025 when none is. Torsion is computed here: §22.7 with the 2025 material limits
// (§22.7.2) when the edition is 2025, and the cross-section limit of §22.7.7.1 from the shared
// §22.7 module.
//
// Units: kN, m, MPa, cm² (for reinforcement areas)

import { deriveDevelopment, deriveHookedDevelopment, topBarFactor, concreteBelowTopBars } from '../../../codes/cirsoc201/anchorage';
import { standardHook } from '../../../codes/cirsoc201/bar-geometry';
import type { SolverDiagnostic } from '../../types';
import { checkTransverseSpacing, requiredVsWithConcrete, transverseSpacingLimits } from '../../../codes/cirsoc201/transverse-spacing';
import { minFlexuralSteelCm2, tensionControlledStrain, COLUMN_STEEL_RATIO, editionCode, shearFy, shearSqrtFc, type Cirsoc201EditionLike } from './cirsoc201-basis';
import type { RegulationEdition } from '../../../codes/regulation';
import { evaluateBeamSection } from './cirsoc201-beam-kernel';
import { cirsoc201Engine, Cirsoc201EngineUnavailable } from './cirsoc201-engine';
import { computeColumnLayout, computeColumnCapacity, computeBiaxialCapacity } from '../../station-design-forces';
import { checkTorsion2025, torsionTransverseMinimums, providedTorsionStirrups, resolveCage, secondaryShearFace, secondaryShearMinimumThreshold, secondaryShearSpacingShortfall, torsionShearReserve, torsionActivation, type CageResolution, type SecondaryLongitudinalLayout, type SecondaryShearFace, type SecondaryShearResolution, type StirrupDeclaration, type TorsionSectionEvidence } from '../../../codes/cirsoc201/torsion';

import { reinforcementSheets } from '../../../features';
import { REBAR_DB, rebarSpec } from './cirsoc201-rebar';

export { REBAR_DB, type RebarSpec } from './cirsoc201-rebar';

// ─── Design Parameters ──────────────────────────────────────────

export interface ConcreteDesignParams {
  fc: number;        // f'c — compressive strength (MPa)
  fy: number;        // steel yield strength (MPa), typically 420
  cover: number;     // concrete cover (m), typically 0.025-0.04
  b: number;         // section width (m)
  h: number;         // section total height (m)
  stirrupDia: number; // stirrup diameter (mm), typically 8
}

// ─── Verification Results ───────────────────────────────────────

export type VerifStatus = 'ok' | 'fail' | 'warn';

export interface FlexureResult {
  Mu: number;          // design moment (kN·m)
  d: number;           // effective depth (m)
  designDepth: number;
  providedDepth: number;
  a: number;           // stress block depth for the PROVIDED bars (m)
  /**
   * The same four quantities at the REQUIRED steel, which is what a worked
   * example in a textbook or a spreadsheet prints. See the note where they
   * are computed.
   */
  aReq: number;        // stress block depth for AsFlexural (m)
  c: number;           // neutral axis depth at AsFlexural (m)
  cMax: number;        // c at εt = 5 ‰ — the tension-controlled limit (m)
  epsilonT: number;    // net tensile strain at AsFlexural
  epsilonTProv: number;
  AsReq: number;       // required steel area (cm²) — already max(AsFlexural, AsMin)
  /**
   * Steel required by FLEXURAL STRENGTH alone, cm² — before any minimum is applied.
   *
   * `AsReq` above is `max(AsFlexural, AsMin)`, and `AsMin` here is the BEAM minimum
   * (§9.6.1.2's `max(0,25·√f'c/f_y, 1,4/f_y)·b_w·d`). A member whose minimum comes from a
   * different clause — a footing mat takes §7.6.1's `0,0018·A_g` — cannot use either of
   * those two numbers and needs the strength requirement on its own. Without this field the
   * only way to get it was to re-derive the stress block, i.e. to write a second flexural
   * engine, which is how one project comes to hold two answers about the same section.
   *
   * Added as an OUTPUT only: no existing caller's numbers change.
   */
  AsFlexural: number;
  AsMin: number;       // minimum steel area (cm²) — the BEAM minimum, see AsFlexural
  AsMax: number;       // maximum steel area (cm²)
  AsProv: number;      // provided steel area (cm²)
  bars: string;        // e.g. "4 Ø16"
  barCount: number;
  barDia: number;      // mm
  phiMn: number;       // design capacity (kN·m)
  ratio: number;       // Mu / phiMn
  status: VerifStatus;
  steps: string[];     // calculation steps for memo
  // Doubly reinforced (compression steel A's)
  isDoublyReinforced: boolean;
  AsComp?: number;     // compression steel area (cm²)
  barsComp?: string;   // compression bars description
  barCountComp?: number;
  barDiaComp?: number; // mm
}

export interface ShearResult {
  Vu: number;          // design shear (kN)
  d: number;           // effective depth (m)
  phiVc: number;       // concrete contribution (kN)
  Vs: number;          // steel contribution required (kN)
  AvOverS: number;     // required Av/s (cm²/m)
  AvOverSMin: number;  // minimum Av/s (cm²/m)
  /** Av/s the shear asks before the minimum applies (cm²/m). */
  AvOverSReq?: number;
  spacing: number;     // proposed stirrup spacing (m)
  stirrupDia: number;  // mm
  stirrupLegs: number;
  phiVn: number;       // total design capacity (kN)
  ratio: number;       // Vu / phiVn
  status: VerifStatus;
  steps: string[];
  refusal?: string;
}

export interface ColumnResult {
  Nu: number;          // axial force (kN, + = compression)
  Mu: number;          // moment (kN·m)
  AsTotal: number;     // total longitudinal steel (cm²)
  AsProv: number;      // provided steel (cm²)
  bars: string;        // e.g. "8 Ø16"
  barCount: number;
  barDia: number;      // mm
  phiPn: number;       // design axial capacity (kN)
  phiMn: number;       // design moment capacity (kN·m)
  ratio: number;       // utilization ratio
  status: VerifStatus;
  stirrupDia: number;
  stirrupSpacing: number;
  steps: string[];
}

export interface TorsionResult {
  Tu: number;           // design torsion (kN·m)
  Tcr: number;          // cracking torsion (kN·m)
  phiTn: number;        // design torsion capacity (kN·m)
  AtOverS: number;      // required At/s for torsion (cm²/m, one leg)
  AlReq: number;        // required longitudinal steel for torsion (cm²)
  AtOverSProv?: number;
  AlProv?: number;
  longitudinalProvision?: 'not-checked' | 'checked' | 'not-required';
  reinforcementRatio?: number;
  spacingMax?: number;
  neglect: boolean;     // if Tu < φ·Tcr/4 → torsion can be neglected
  ratio: number;
  status: VerifStatus;
  steps: string[];
  refusal?: string;
}

export interface BiaxialResult {
  Muy: number;          // moment about Y axis (kN·m)
  Muz: number;          // moment about Z axis (kN·m)
  Nu: number;           // axial force (kN)
  /** No longer computed (Bresler's uniaxial loads); NaN. */
  phiPnx: number;
  phiPny: number;
  phiPn0: number;       // φPn,max (kN)
  phiPn: number;        // the axial force the load contour is cut at (kN, + compression)
  /** Moment capacity on the load contour along the demand's direction, and the demand (kN·m). */
  phiMn: number;
  Mres: number;
  ratio: number;
  status: VerifStatus;
  steps: string[];
}

export interface SlenderResult {
  lu: number;           // unsupported length (m)
  r: number;            // radius of gyration (m)
  k: number;            // effective length factor
  klu_r: number;        // slenderness ratio k·lu/r
  lambda_lim: number;   // slenderness limit (22-40)
  isSlender: boolean;
  Cm: number;           // moment coefficient
  delta_ns: number;     // moment amplification factor (≥ 1.0)
  Mc: number;           // amplified moment (kN·m)
  psiA?: number;        // restraint coefficient at end A
  psiB?: number;        // restraint coefficient at end B
  steps: string[];
}

export interface DemandLocation { comboId: number; comboName: string; stationT: number; stationX: number }

export interface ElementVerification {
  elementId: number;
  elementType: 'beam' | 'column' | 'wall';
  // Design solicitations (from envelope or specific combination)
  Mu: number;    // kN·m (max absolute moment)
  Vu: number;    // kN (max absolute shear)
  Nu: number;    // kN (axial, + = compression)
  // Section & material
  b: number;     // m
  h: number;     // m
  fc: number;    // MPa
  fy: number;    // MPa
  cover: number; // m
  // Results
  flexure: FlexureResult;
  /** Local bending axis of `Mu`: 'My' bends over the section's h, 'Mz' over its b, and then
   *  `b`/`h` here are the section's turned. Set by auto-verify. */
  flexureAxis?: 'My' | 'Mz';
  shear: ShearResult;
  shearSecondary?: ShearResult;
  column?: ColumnResult;
  torsion?: TorsionResult;
  biaxial?: BiaxialResult;
  slender?: SlenderResult;
  /** The secondary axis's own slenderness, over the section turned: its magnified moment is the biaxial partner. */
  slenderSecondary?: SlenderResult;
  overallStatus: VerifStatus;
  diagnostics?: SolverDiagnostic[];
  /** Governing combination per force component (from combo-driven verification). */
  concurrentChecks?: Array<{ demand: ConcurrentDemand; verification: ElementVerification }>;
  governingCombos?: {
    column?: DemandLocation;
    biaxial?: DemandLocation;
    flexure?: { comboId: number; comboName: string };
    shear?: { comboId: number; comboName: string };
    axial?: { comboId: number; comboName: string };
    momentY?: { comboId: number; comboName: string };
    shearZ?: { comboId: number; comboName: string };
    shearSecondary?: { comboId: number; comboName: string };
    torsion?: { comboId: number; comboName: string };
    torsionReinforcement?: DemandLocation;
  };
  /** RC detailing rules per CIRSOC 201 Ch. 12 */
  detailing?: DetailingResult;
  /** The engine's re-check of this verification (cirsoc201-engine-gate.ts). */
  engineRecheck?: import('./cirsoc201-engine-gate').EngineRecheck;
  /** Station-based design demands (when available from station-design-forces.ts) */
  stationDemands?: import('../../station-design-forces').ElementDesignDemands;
}

export interface DetailingResult {
  /** Per bar diameter used in this element */
  bars: Array<{
    diameter: number;   // mm
    ld: number;         // straight development length (m)
    ldh: number;        // hooked development length (m)
    lapSplice: number;  // Class B splice = 1.3 × ld (m)
  }>;
  /** Minimum clear spacing between longitudinal bars (m) */
  minClearSpacing: number;
  /** Stirrup hook description */
  stirrupHook: string;
  /** Cover used (m) */
  cover: number;
}

// ─── CIRSOC 201 Constants ───────────────────────────────────────

const PHI_SHEAR = 0.75;     // φ for shear, Tabla 21.2.1 (b)
/**
 * The yield strain the φ ramp starts from.
 *
 * This was a constant, 0.0021, named for fy = 420 and applied whatever fy it
 * was handed. §10.3.3 defines the compression-controlled limit as the yield
 * strain itself, so for a 500 MPa bar the ramp was starting 0.4 ‰ early and
 * crediting a section with more φ than the clause allows. Identical at 420,
 * which is why it survived: every model in the test corpus uses it.
 *
 * `yieldStrain` lives in `cirsoc201-basis.ts` with the rest of the clause.
 */

// ─── Helper Functions ───────────────────────────────────────────


/** Effective depth: h - cover - stirrup - bar/2 */
function effectiveDepth(h: number, cover: number, stirrupDia: number, barDia: number): number {
  return h - cover - (stirrupDia / 1000) - (barDia / 2000);
}

/** Select rebar layout: find best combination of bars to provide As */
function selectRebar(AsReq: number): { count: number; dia: number; area: number; label: string } {
  // Try from Ø12 upward, find min bars
  const candidates: { count: number; dia: number; area: number; label: string }[] = [];

  for (const rebar of REBAR_DB) {
    if (rebar.diameter < 10) continue; // skip Ø6, Ø8 for longitudinal
    const n = Math.ceil(AsReq / rebar.area);
    if (n < 2) continue; // minimum 2 bars
    candidates.push({
      count: Math.max(n, 2),
      dia: rebar.diameter,
      area: Math.max(n, 2) * rebar.area,
      label: `${Math.max(n, 2)} ${rebar.label}`,
    });
  }

  if (candidates.length === 0) {
    // Fallback: max bars of Ø32
    const r = REBAR_DB[REBAR_DB.length - 1];
    const n = Math.max(Math.ceil(AsReq / r.area), 2);
    return { count: n, dia: r.diameter, area: n * r.area, label: `${n} ${r.label}` };
  }

  // Prefer fewer, larger bars (sort by count ascending, then by diameter)
  candidates.sort((a, b) => a.count - b.count || a.dia - b.dia);
  return candidates[0];
}

// ─── Flexure (CIRSOC 201-2025 §22.2, 21.2.2, 9.3.3.1, 9.6.1.2) ─────────
//
// The legacy designer sizes against the ENGINE. It used to carry its own 2005-style rules — ρ
// from the quadratic at φ = 0,90, a doubly-reinforced branch anchored at εt = 4 ‰ with the
// compression steel assumed to yield, a capacity re-derived with fs = fy — and then the engine
// gate (`cirsoc201-engine-gate.ts`) had to reject what they got wrong (a 25×50 under 330 kN·m
// came out at εt = 2,6 ‰). Now the requirement is the least steel the engine's beam check
// passes (`cirsoc201_design_beam`, which searches `cirsoc201_check` itself), the bars are
// chosen for it, and the verdict is the engine's check of the bars chosen, at the depth those
// bars give. The TypeScript that did it is the oracle in __tests__/differential/oracle/.

/** Bar diameter this check assumes for `d` when the caller states none, mm. */
export const ASSUMED_FLEXURE_BAR_DIA_MM = 16;

export interface FlexureOptions {
  /**
   * Bar diameter the tension steel will be, mm — sets the `d` the requirement is sized and
   * reported at. Omitted: Ø16. Either way the bars chosen are checked where THEY sit.
   */
  barDiameterMm?: number;
  /** CIRSOC 201 edition. Absent: 2025, the edition in force. */
  edition?: RegulationEdition;
  /** A compression flange (T or L section), m. Absent: a rectangle of width `b`. */
  flange?: { bf: number; hf: number };
}

interface EngineFlexureDesign {
  kind: 'singly' | 'doubly' | 'impossible';
  /** cm² */
  As: number; AsComp: number;
  /** kN·m, –, m, m, – */
  phiMn: number; phi: number; c: number; a: number; epsilonT: number; epsilonTMin: number;
}

/** The engine's least reinforcement for Mu (kN·m) under Nu (kN, + compression). */
export function engineFlexureDesign(
  edition: RegulationEdition, fc: number, fy: number, b: number, h: number, d: number, dPrime: number,
  Mu: number, Nu: number, flange?: { bf: number; hf: number }, allowCompressionSteel = true,
): EngineFlexureDesign {
  const v = cirsoc201Engine('designBeam')(Float64Array.of(
    edition === '2005' ? 2005 : 2025, fc * 1e6, fy * 1e6, 0, b, h, d, dPrime,
    flange?.bf ?? 0, flange?.hf ?? 0, 0, Math.abs(Mu) * 1e3, Nu * 1e3, allowCompressionSteel ? 1 : 0, 0,
  ));
  return {
    kind: v[0] === 0 ? 'singly' : v[0] === 1 ? 'doubly' : 'impossible',
    As: v[1] * 1e4, AsComp: v[2] * 1e4, phiMn: v[3] / 1e3, phi: v[4], c: v[5], a: v[6],
    epsilonT: v[7], epsilonTMin: v[8],
  };
}

function providedFlexureState(check: ReturnType<typeof evaluateBeamSection>, providedDepth: number): Pick<FlexureResult, 'providedDepth' | 'a' | 'epsilonTProv'> {
  return { providedDepth, a: check?.a ?? 0, epsilonTProv: check?.flexureValid ? check.epsilonT : 0 };
}

function flexureEvaluationSteps(check: NonNullable<ReturnType<typeof evaluateBeamSection>>, phiMn: number): string[] {
  const epsilonT = check.flexureValid ? check.epsilonT : 0;
  return [
    `a = ${(check.a * 100).toFixed(2)} cm, c = ${(check.c * 100).toFixed(2)} cm`,
    `εt = ${(epsilonT * 1000).toFixed(2)}‰ → φ = ${check.phi.toFixed(3)}`,
    `φMn = ${phiMn.toFixed(2)} kN·m`,
  ];
}

function enforcePracticalFlexureLimit(result: FlexureResult): FlexureResult {
  if (result.AsReq <= result.AsMax) return result;
  return {
    ...result,
    status: 'fail',
    steps: [...result.steps,
      `⚠ As,req = ${result.AsReq.toFixed(1)} cm² supera el máximo práctico ${result.AsMax.toFixed(1)} cm² (4 %·b·h) — sección insuficiente: agrandar la sección`,
    ],
  };
}

export function checkFlexure(
  params: ConcreteDesignParams, Mu: number, Nu: number = 0, opts: FlexureOptions = {},
): FlexureResult {
  return designFlexure(params, Mu, Nu, opts, false);
}

type SheetFlexureResult = FlexureResult & { AsCompReq?: number };

export function checkSheetFlexure(
  params: ConcreteDesignParams, Mu: number, Nu: number, flange?: FlexureOptions['flange'],
): SheetFlexureResult {
  return designFlexure(params, Mu, Nu, { edition: '2025', flange }, reinforcementSheets());
}

function designFlexure(
  params: ConcreteDesignParams, Mu: number, Nu: number, opts: FlexureOptions, sheet: boolean,
): SheetFlexureResult {
  const { fc, fy, cover, b, h, stirrupDia } = params;
  const edition = opts.edition ?? '2025';
  const steps: string[] = [];
  const emissions: Array<() => unknown> = [];
  const MuAbs = Math.abs(Mu);
  const fixedDia = opts.barDiameterMm !== undefined && opts.barDiameterMm > 0 ? opts.barDiameterMm : undefined;
  const flange = opts.flange && opts.flange.bf > b && opts.flange.hf > 0 ? opts.flange : undefined;
  /* d' to the compression bars' centre, as before (Ø16 assumed until bars are chosen). */
  const dPrimeAssumed = cover + (stirrupDia / 1000) + 0.008;
  const AsMaxPractical = 0.04 * b * h * 1e4; // cm², the stated practical ceiling (not a clause)

  const Ag = flange ? flange.bf * flange.hf + b * (h - flange.hf) : b * h;
  const ductilityApplies = MuAbs > 0 && Nu < 0.10 * fc * 1000 * Ag;

  /*
   * Size at the depth the assumed bar gives (Ø16, or the caller's), choose bars, and check the
   * bars chosen at the depth THEY give. If that check fails (a bigger bar sits higher), size
   * again at that depth — until the bars chosen pass, or the depth stops changing.
   */
  let barDia = fixedDia ?? ASSUMED_FLEXURE_BAR_DIA_MM;
  let d = 0, AsMin = 0, AsDesign = 0;
  let design!: EngineFlexureDesign;
  let rebar!: { count: number; dia: number; area: number; label: string };
  let rebarComp: { count: number; dia: number; area: number; label: string } | undefined;
  let check!: NonNullable<ReturnType<typeof evaluateBeamSection>>;
  let providedDepth = 0;
  let first: { d: number; design: EngineFlexureDesign } | undefined;
  for (let pass = 0; pass < 5; pass++) {
    d = effectiveDepth(h, cover, stirrupDia, barDia);
    design = engineFlexureDesign(edition, fc, fy, b, h, d, dPrimeAssumed, MuAbs, Nu, flange);
    AsMin = minFlexuralSteelCm2(fc, fy, b, d);
    // No steel within the engine's search (tension steel up to 10 % of Ag) works: report that
    // bound, which is above every feasible requirement, so the answer never falls as Mu rises.
    AsDesign = design.kind === 'impossible' ? 0.10 * Ag * 1e4 : Math.max(design.As, AsMin);
    first ??= { d, design };
    rebar = selectRebar(AsDesign);
    rebarComp = design.kind === 'doubly' ? selectRebar(Math.max(design.AsComp, AsMin * 0.5)) : undefined;
    // The verdict: the engine's check of the bars chosen, at the depths those bars give.
    const dReal = effectiveDepth(h, cover, stirrupDia, rebar.dia);
    providedDepth = dReal;
    const dPrimeReal = rebarComp ? cover + stirrupDia / 1000 + rebarComp.dia / 2000 : 0;
    const r = evaluateBeamSection({
      edition, fc: fc * 1e6, fy: fy * 1e6, b, h, d: dReal,
      As: rebar.area * 1e-4, AsComp: rebarComp ? rebarComp.area * 1e-4 : 0, dPrime: dPrimeReal,
      Ag, NuCompression: Nu * 1e3, bf: flange?.bf, hf: flange?.hf,
    });
    if (!r) throw new Cirsoc201EngineUnavailable('beam flexure check');
    check = r;
    /*
     * Bars come in whole numbers, so the tension steel provided is more than required — and a
     * section sized AT the ductility limit then falls below it. Top up the compression steel
     * until the bars actually chosen are ductile again (a search; each step is the engine's
     * check), as a designer would, rather than hand back a section the check rejects.
     */
    if (r.flexureValid && ductilityApplies && r.epsilonT < r.epsilonTMin && design.kind !== 'impossible') {
      const compDia = rebarComp?.dia ?? ASSUMED_FLEXURE_BAR_DIA_MM;
      const dPrimeTop = cover + stirrupDia / 1000 + compDia / 2000;
      const ask = (AsCompCm2: number) => evaluateBeamSection({
        edition, fc: fc * 1e6, fy: fy * 1e6, b, h, d: dReal, As: rebar.area * 1e-4,
        AsComp: AsCompCm2 * 1e-4, dPrime: dPrimeTop, Ag, NuCompression: Nu * 1e3, bf: flange?.bf, hf: flange?.hf,
      });
      const ok = (x: number) => { const q = ask(x); return !!q && q.flexureValid && q.epsilonT >= q.epsilonTMin && q.phiMn / 1e3 >= MuAbs; };
      const hiComp = 0.08 * Ag * 1e4;
      if (dPrimeTop < dReal && ok(hiComp)) {
        let lo = rebarComp?.area ?? 0, hi = hiComp;
        for (let k = 0; k < 50; k++) { const mid = (lo + hi) / 2; if (ok(mid)) hi = mid; else lo = mid; }
        rebarComp = selectRebar(hi);
        // Checked where THOSE bars sit.
        const q = evaluateBeamSection({
          edition, fc: fc * 1e6, fy: fy * 1e6, b, h, d: dReal, As: rebar.area * 1e-4,
          AsComp: rebarComp.area * 1e-4, dPrime: cover + stirrupDia / 1000 + rebarComp.dia / 2000,
          Ag, NuCompression: Nu * 1e3, bf: flange?.bf, hf: flange?.hf,
        });
        if (q) check = q;
      }
    }
    const passes = rebar.area >= minFlexuralSteelCm2(fc, fy, b, dReal) && check.flexureValid && check.phiMn / 1e3 >= MuAbs && !(ductilityApplies && check.epsilonT < check.epsilonTMin);
    if (passes || design.kind === 'impossible' || rebar.dia === barDia) break;
    barDia = rebar.dia;
  }
  const barsDesign = design;
  const dPrime = sheet && rebarComp ? cover + (stirrupDia + rebarComp.dia / 2) / 1000 : dPrimeAssumed;
  const requirement = sheet
    ? { d: providedDepth, design: engineFlexureDesign(edition, fc, fy, b, h, providedDepth, dPrime, MuAbs, Nu, flange) }
    : first!;
  ({ d, design } = requirement);
  AsMin = minFlexuralSteelCm2(fc, fy, b, effectiveDepth(h, cover, stirrupDia, rebar.dia));
  AsDesign = design.kind === 'impossible' ? 0.10 * Ag * 1e4 : Math.max(design.As, AsMin);
  // "Needs compression steel" also when no singly-reinforced steel works at all (a footing reports it).
  const isDoubly = (sheet && design.kind !== 'singly') || barsDesign.kind !== 'singly' || rebarComp !== undefined;
  { emissions.push(() => steps.push(`d (dimensionamiento) = ${(d * 100).toFixed(1)} cm, d' = ${(dPrime * 100).toFixed(1)} cm`)); }
  { emissions.push(() => steps.push(`Mu = ${MuAbs.toFixed(2)} kN·m${Nu !== 0 ? `, Nu = ${Nu.toFixed(2)} kN (+ compresión)` : ''}`)); }
  { emissions.push(() => steps.push(`As,mín = ${AsMin.toFixed(2)} cm²`)); }
  if (design.kind === 'impossible') {
    { emissions.push(() => steps.push('⚠ Ninguna armadura dentro de los límites cumple flexión y ductilidad (motor) — sección insuficiente: agrandar la sección')); }
  } else {
    { emissions.push(() => steps.push(
      `As,req (motor, CIRSOC 201-${edition}) = ${design.As.toFixed(2)} cm²: φMn = ${design.phiMn.toFixed(2)} kN·m, ` +
      `εt = ${(design.epsilonT * 1000).toFixed(2)} ‰${design.epsilonTMin > 0 ? ` ≥ εt,mín = ${(design.epsilonTMin * 1000).toFixed(2)} ‰` : ''}`,
    )); }
    if (rebarComp) {
      { emissions.push(() => steps.push(`A's,req = ${design.AsComp.toFixed(2)} cm² → armadura compresión: ${rebarComp.label} (${rebarComp.area.toFixed(2)} cm²), ` +
        `dúctil con las barras elegidas`)); }
    }
  }
  { emissions.push(() => steps.push(`As,req (tracción) = ${AsDesign.toFixed(2)} cm²`)); }
  { emissions.push(() => steps.push(`d (armadura provista) = ${(effectiveDepth(h, cover, stirrupDia, rebar.dia) * 100).toFixed(2)} cm`)); }
  { emissions.push(() => steps.push(`Armadura tracción: ${rebar.label} (${rebar.area.toFixed(2)} cm²)`)); }

  const phiMn = check.flexureValid && Number.isFinite(check.phiMn) ? check.phiMn / 1e3 : 0;
  const epsilonTProv = check.flexureValid ? check.epsilonT : 0;
  const notDuctile = ductilityApplies && check.flexureValid && epsilonTProv < check.epsilonTMin;
  { emissions.push(() => steps.push(...flexureEvaluationSteps(check, phiMn))); }

  const ratio = phiMn > 0 ? MuAbs / phiMn : Infinity;
  let status: VerifStatus = 'ok';
  if (!(ratio <= 1.0)) status = 'fail';
  else if (ratio > 0.9) status = 'warn';
  if (notDuctile) {
    status = 'fail';
    { emissions.push(() => steps.push(`⚠ εt = ${(epsilonTProv * 1000).toFixed(2)} ‰ < εt,mín = ${(check.epsilonTMin * 1000).toFixed(2)} ‰ (${edition === '2005' ? '§10.3.5' : '§9.3.3.1'})`)); }
  }
  if (rebar.area < AsMin || design.kind === 'impossible' || barsDesign.kind === 'impossible') status = 'fail';

  const etc = tensionControlledStrain(fy, edition);
  return enforcePracticalFlexureLimit(withDeferredVerificationSteps({
    Mu: MuAbs, designDepth: d, d, ...providedFlexureState(check, providedDepth),
    aReq: design.a, c: design.c, cMax: (d * 0.003) / (0.003 + etc), epsilonT: design.epsilonT,
    AsReq: AsDesign,
    AsFlexural: design.kind === 'impossible' ? 0.10 * Ag * 1e4 : design.As,
    AsMin, AsMax: AsMaxPractical,
    AsProv: rebar.area,
    bars: rebar.label,
    barCount: rebar.count,
    barDia: rebar.dia,
    phiMn,
    ratio,
    status,
    steps,
    isDoublyReinforced: isDoubly,
    AsComp: rebarComp?.area,
    ...(sheet && design.kind === 'doubly' ? { AsCompReq: design.AsComp } : {}),
    barsComp: rebarComp?.label,
    barCountComp: rebarComp?.count,
    barDiaComp: rebarComp?.dia,
  }, () => { steps.length = 0; for (const emit of emissions) emit(); return steps; }));
}

// ─── Shear (CIRSOC 201-2025 §22.5, 9.6.3, 9.7.6.2.2) ────────────────
//
// Stirrups are chosen against the engine's shear strength (Tabla 22.5.5.1 with λs, the √f'c
// and fyt caps, Vs ≤ 0,66·√f'c·bw·d, Av,min of 9.6.3.4): the widest spacing, within the
// spacing table, whose φVn reaches Vu with at least Av,min. It used to be 2005's
// (1 + Nu/14Ag)·√f'c/6 with fy uncapped for Vs.

type ShearOptions = { effectiveDepth?: number; edition?: RegulationEdition; AsTensionCm2?: number; primaryBeamSpacing?: boolean };
type ShearProvision = ({ legs: number } | { secondaryFace: SecondaryShearFace }) & { spacing?: number };

export function checkShear(
  params: ConcreteDesignParams, Vu: number, Nu: number = 0, opts: ShearOptions = {},
  provided?: { legs: number; spacing: number },
): ShearResult {
  return evaluateShear(params, Vu, Nu, opts, provided);
}

function evaluateShear(
  params: ConcreteDesignParams, Vu: number, Nu: number, opts: ShearOptions, provision?: ShearProvision,
): ShearResult {
  const emissions: Array<() => string> = [];
  const { refusal, ...fields } = shearFields(params, Vu, Nu, opts, provision, emissions);
  const result: ShearResult = withDeferredVerificationSteps(fields, () => emissions.map(emit => emit()));
  if (refusal !== undefined) result.refusal = refusal;
  return result;
}

/** Beam sheets build their own steps from the governing checks. */
export function checkSheetShear(
  params: ConcreteDesignParams, Vu: number, Nu: number = 0, opts: ShearOptions = {},
  provided?: { legs: number; spacing: number },
): Omit<ShearResult, 'steps'> {
  return shearFields(params, Vu, Nu, opts, provided);
}

function shearFields(
  params: ConcreteDesignParams, Vu: number, Nu: number, opts: ShearOptions,
  provision?: ShearProvision, emissions?: Array<() => string>,
): Omit<ShearResult, 'steps'> {
  const { fc, fy, cover } = params;
  const secondary = provision && 'secondaryFace' in provision ? provision.secondaryFace : undefined;
  const { b, h, stirrupDia } = secondary ?? params;
  const edition = opts.edition ?? '2025';
  const d = secondary?.d ?? opts.effectiveDepth ?? effectiveDepth(h, cover, stirrupDia, 16);
  const VuAbs = Math.abs(Vu);
  const stirrupBar = rebarSpec(stirrupDia);
  const stirrupLabel = stirrupBar.label;
  emissions?.push(() => `Vu = ${VuAbs.toFixed(2)} kN`);
  emissions?.push(() => `d = ${(d * 100).toFixed(1)} cm`);

  const ask = (legs: number, s: number) => {
    const r = evaluateBeamSection({
      edition, fc: fc * 1e6, fy: fy * 1e6, b, h, d,
      As: secondary ? secondary.rhoW * b * d : Math.max(opts.AsTensionCm2 ?? 0, 0) * 1e-4,
      Av: legs * stirrupBar.area * 1e-4, s, fyt: fy * 1e6, Ag: b * h, NuCompression: Nu * 1e3,
    });
    if (!r) throw new Cirsoc201EngineUnavailable('beam shear check');
    return r;
  };

  // The concrete's share with the minimum stirrups present (row (a) of Tabla 22.5.5.1).
  const trial = ask(2, Math.max(0.05, Math.floor((d / 2) * 40) / 40));
  const Vc = trial.shearValid ? trial.Vc / 1e3 : 0;
  const VsReq = requiredVsWithConcrete(VuAbs, PHI_SHEAR * Vc);

  // Table 9.7.6.2.2, through THE one evaluator: the spacing along the member and the legs.
  const table = transverseSpacingLimits('2025', {
    VsRequired: VsReq, bw: b, d, fc, cover, stirrupDiaMm: stirrupBar.diameter,
  });
  const legs = secondary?.legs ?? (provision && 'legs' in provision ? provision.legs : table.requiredLegs);

  // The widest spacing (multiples of 2,5 cm, 5 cm at least) the engine passes.
  const fixedSpacing = provision?.spacing;
  let spacing = fixedSpacing ?? 0.05;
  let chosen = ask(legs, spacing);
  for (let s = Math.floor(table.alongMax * 40) / 40; fixedSpacing === undefined && s >= 0.05 - 1e-9; s -= 0.025) {
    const r = ask(legs, s);
    if (r.shearValid && !r.avBelowMin && r.phiVn / 1e3 >= VuAbs) { spacing = s; chosen = r; break; }
  }
  const concrete = chosen.shearValid ? chosen.Vc / 1000 : 0;
  const phiVc = PHI_SHEAR * concrete;
  const Vs = requiredVsWithConcrete(VuAbs, phiVc);
  emissions?.push(() => `φVc (motor, CIRSOC 201-${edition}) = ${phiVc.toFixed(2)} kN`);
  emissions?.push(() => `Vs,req = ${Vs.toFixed(2)} kN`);
  const phiVn = chosen.shearValid ? chosen.phiVn / 1e3 : 0;
  const AvProv = legs * stirrupBar.area; // cm² per set
  /*
   * The Av/s the demand requires: the spacing at which the engine's φVn equals Vu (a search on
   * s; Vs is Av·fyt·d/s with fyt capped, 22.5.8.5.3), never below Av,min/s.
   */
  let AvOverSReq = 0;
  if (VuAbs > phiVc) {
    let lo = 1e-4, hi = 10;
    for (let k = 0; k < 80; k++) {
      const mid = Math.sqrt(lo * hi);
      const r = ask(legs, mid);
      if (r.shearValid && r.phiVn / 1e3 >= VuAbs) lo = mid; else hi = mid;
    }
    AvOverSReq = AvProv / lo;
  }
  const AvOverSMin = spacing > 0 ? (chosen.AvMin * 1e4) / spacing : 0;
  emissions?.push(() => `Av/s,req = ${Math.max(AvOverSReq, AvOverSMin).toFixed(2)} cm²/m`);
  emissions?.push(() => `Estribos: ${legs} ramas ${stirrupLabel} c/${(spacing * 100).toFixed(0)} cm`);
  emissions?.push(() => `φVn = ${phiVn.toFixed(2)} kN`);

  const ratio = phiVn > 0 ? VuAbs / phiVn : Infinity;
  let status: VerifStatus = 'ok';
  if (chosen.vsCapped && ratio > 1.0) {
    status = 'fail';
    emissions?.push(() => `⚠ Vs limitado a Vs,máx (§22.5.1.2) — sección insuficiente`);
  } else if (!(ratio <= 1.0)) {
    status = 'fail';
  } else if (ratio > 0.9) {
    status = 'warn';
  }
  const fixedTable = edition === '2025' && provision && !secondary ? checkTransverseSpacing(edition, {
    VsRequired: Vs, bw: b, d, fc, cover, stirrupDiaMm: stirrupBar.diameter,
  }, { spacing, legs }) : undefined;
  const fixedLegShortfall = fixedTable && legs < fixedTable.limits.requiredLegs;
  const fixedAlongShortfall = fixedTable && opts.primaryBeamSpacing && VuAbs > 0 && !fixedTable.alongOk;
  const spacingShortfall = secondary
    ? secondaryShearSpacingShortfall(edition, { ...secondary, spacing }, cover, fc, VuAbs, phiVc)
    : fixedLegShortfall ? `${legs} stirrup legs provided, ${fixedTable.limits.requiredLegs} required (Table 9.7.6.2.2)`
      : fixedAlongShortfall ? `Stirrup spacing exceeds ${(fixedTable.limits.alongMax * 1000).toFixed(1)} mm (Table 9.7.6.2.2)` : undefined;
  if (spacingShortfall) {
    status = 'fail';
    emissions?.push(() => spacingShortfall);
  }
  const minimumRequired = secondary
    ? VuAbs > secondaryShearMinimumThreshold(edition, secondary, fc, phiVc)
    : h > 0.25 || (edition === '2025' && VuAbs > phiVc);
  if (chosen.avBelowMin && minimumRequired) {
    status = 'fail';
    emissions?.push(() => `⚠ Av < Av,mín (§9.6.3.4)`);
  }

  return {
    Vu: VuAbs, d, phiVc,
    Vs,
    AvOverS: Math.max(AvOverSReq, AvOverSMin),
    AvOverSReq,
    AvOverSMin,
    spacing, stirrupDia: stirrupBar.diameter, stirrupLegs: legs,
    phiVn, ratio, status,
    ...(fixedLegShortfall ? { refusal: 'diag.rcShearLegs' } : fixedAlongShortfall ? { refusal: 'diag.rcShearSpacing' } : {}),
  };
}

// ─── Column (CIRSOC 201-2025 §22.4, 10.6.1.1) ─────────────────────
//
// Sized against the engine: the least bars, on the app's standard column layout
// (`computeColumnLayout`, the layout the provided-reinforcement verifier and the engine gate
// read), whose design moment at the design axial force reaches Mu — for the compression AND for
// any tension the member sees (`axialLoads`). It used to add an "As for the moment" to half an
// "As for the axial load", a rule with no interaction in it, and to check a straight-line
// interaction with φMn = 0,9·As·fy·0,8·(d − d'); and it took the axial force as a magnitude, so a
// member in tension was checked as if compressed.

/** §6.2.5.3: Mu with the second-order effects at most 1,4 times the first-order Mu (2025 only). */
const SECOND_ORDER_LIMIT = 1.4;

export function checkColumn(
  params: ConcreteDesignParams, demands: readonly ConcurrentSectionDemand[],
  opts: { edition?: RegulationEdition; fixed?: { barCount: number; barDia: number } } = {},
): ColumnResult {
  const { fc, fy, cover, b, h, stirrupDia } = params;
  const edition = opts.edition ?? '2025';
  const steps: string[] = [];
  if (!demands.length) throw new Error('Concurrent column demands are required');
  const cases = demands;
  const loads = demands.map(d => d.Nu);
  const MuAbs = Math.max(...demands.map(d => d.Mu));
  steps.push(`Nu = ${loads.map((n) => `${n.toFixed(2)}`).join(' / ')} kN (+ compresión, − tracción)`);
  steps.push(`Mu = ${MuAbs.toFixed(2)} kN·m`);

  const Ag = b * h;
  const AsMin = COLUMN_STEEL_RATIO.min * Ag * 1e4;
  const AsMax = COLUMN_STEEL_RATIO.max * Ag * 1e4;

  type Candidate = { count: number; dia: number; area: number; worst: number; phiMn: number; phiPn: number; Nu: number; Mu: number; layout: ReturnType<typeof computeColumnLayout> };
  const evaluate = (count: number, dia: number): Candidate | null => {
    const layout = computeColumnLayout(count, dia, b, h, cover, stirrupDia);
    if (layout.bars.length < 4) return null;
    let worst = 0;
    let phiMn = Infinity;
    let phiPn = 0;
    let governing = cases[0]!;
    for (const demand of cases) {
      const cap = computeColumnCapacity(layout.totalArea, b, h, fc, fy, cover, stirrupDia, demand.Nu, demand.Mu, layout.bars, 'z', edition);
      const u = cap.strainCompatible && cap.ratio > 0 ? 1 / cap.ratio : Infinity;
      if (u > worst || phiMn === Infinity) { worst = u; governing = demand; phiMn = cap.phiMn; phiPn = cap.phiPn; }
    }
    return { count, dia, area: layout.totalArea, worst, phiMn, phiPn, Nu: governing.Nu, Mu: governing.Mu, layout };
  };

  // Every standard arrangement within 1 %–8 % of Ag, least steel first.
  const options: Array<{ count: number; dia: number; area: number }> = [];
  for (const rebar of REBAR_DB) {
    if (rebar.diameter < 12) continue;
    for (let count = 4; count <= 24; count += 2) {
      const area = count * rebar.area;
      if (area >= AsMin - 1e-9 && area <= AsMax + 1e-9) options.push({ count, dia: rebar.diameter, area });
    }
  }
  options.sort((p, q) => p.area - q.area || p.count - q.count);
  let chosen: Candidate | null = null;
  let heaviest: Candidate | null = null;
  for (const o of opts.fixed ? [{ count: opts.fixed.barCount, dia: opts.fixed.barDia }] : options) {
    const c = evaluate(o.count, o.dia);
    if (!c) continue;
    if (!c.layout.constructible) continue;
    heaviest = !heaviest || c.area > heaviest.area ? c : heaviest;
    if (c.worst <= 1) { chosen = c; break; }
  }
  const impossible = !chosen;
  const pick = chosen ?? heaviest ?? evaluate(4, REBAR_DB[REBAR_DB.length - 1].diameter);
  if (!pick) throw new Cirsoc201EngineUnavailable('column check');
  const barSpec = REBAR_DB.find(r => r.diameter === pick.dia)!;

  steps.push(`As,mín = ${AsMin.toFixed(2)} cm² (1 % Ag), As,máx = ${AsMax.toFixed(2)} cm² (8 % Ag)`);
  steps.push(`Armadura: ${pick.count} ${barSpec.label} (As = ${pick.area.toFixed(2)} cm²)`);
  steps.push(`φPn,máx = ${pick.phiPn.toFixed(0)} kN, φMn(Nu) = ${pick.phiMn.toFixed(2)} kN·m (motor, CIRSOC 201-${edition})`);
  steps.push(`Relación demanda/capacidad = ${pick.worst.toFixed(3)}`);
  if (impossible) steps.push('⚠ Ninguna disposición hasta 8 % de Ag resiste la demanda — sección insuficiente');

  // Stirrups for columns: s ≤ min(12·db, 48·dst, least dimension), as before (detailing).
  const sMax = Math.min(12 * pick.dia / 1000, 48 * stirrupDia / 1000, Math.min(b, h));
  const roundedSpacing = Math.floor(sMax * 40) / 40;
  steps.push(`Estribos: Ø${stirrupDia} c/${(roundedSpacing * 100).toFixed(0)} cm`);

  let status: VerifStatus = 'ok';
  if (impossible || !(pick.worst <= 1.0)) status = 'fail';
  else if (pick.worst > 0.85) status = 'warn';

  return {
    Nu: pick.Nu, Mu: pick.Mu,
    AsTotal: pick.area,
    AsProv: pick.area,
    bars: `${pick.count} ${barSpec.label}`,
    barCount: pick.count,
    barDia: pick.dia,
    phiPn: pick.phiPn, phiMn: Number.isFinite(pick.phiMn) ? pick.phiMn : 0,
    ratio: pick.worst,
    status,
    stirrupDia,
    stirrupSpacing: roundedSpacing,
    steps,
  };
}

// ─── Torsion Check (CIRSOC 201 §11.5) ────────────────────────────

export function sizeTorsionReinforcement(
  params: ConcreteDesignParams, demand: ConcurrentSectionDemand, edition: Cirsoc201EditionLike = '2005',
) {
  const { b, h, cover, stirrupDia, fc } = params;
  const is2025 = editionCode(edition) === 2025;
  const fy = is2025 ? shearFy(params.fy) : params.fy;
  const root = is2025 ? shearSqrtFc(fc) : Math.sqrt(fc);
  const torque = demand.Tu;
  const Tcr = 0.33 * root * ((b * h) ** 2 * 1e6) / (2 * (b + h)) / 1000;
  const { phiTth: threshold, neglect, refusal: activationRefusal } = torsionActivation(params, is2025 ? '2025' : '2005', demand);
  const refusal = activationRefusal ?? (!neglect && !is2025 && params.fy > shearFy(params.fy) ? 'diag.rcTorsionYield' : undefined);
  const x = b - 2 * cover - stirrupDia / 1000;
  const y = h - 2 * cover - stirrupDia / 1000;
  const Aoh = x * y;
  const ph = 2 * (x + y);
  const AtOverS = neglect ? 0 : !refusal && x > 0 && y > 0 ? (torque / (PHI_SHEAR * 2 * (0.85 * Aoh) * fy * 1000)) * 1e4 : Infinity;
  return { Tu: torque, Tcr, threshold, AtOverS, AlReq: neglect ? 0 : AtOverS * ph, neglect, refusal, Aoh, ph, fy, root };
}

export function checkTorsion(
  params: ConcreteDesignParams, demand: ConcurrentSectionDemand, edition: Cirsoc201EditionLike = '2005',
  secondary?: SecondaryShearResolution,
  evidence?: TorsionSectionEvidence,
  sectionDepth?: number,
): TorsionResult {
  const steps: string[] = [];
  const { spacingMax, ...fields } = torsionFields(params, demand, edition, secondary, evidence, sectionDepth, steps);
  return { ...fields, steps, ...(spacingMax !== undefined ? { spacingMax } : {}) };
}

export function checkSheetTorsion(
  params: ConcreteDesignParams, demand: ConcurrentSectionDemand, edition: Cirsoc201EditionLike = '2005',
  secondary?: SecondaryShearResolution, evidence?: TorsionSectionEvidence, sectionDepth?: number,
): Omit<TorsionResult, 'steps'> {
  return torsionFields(params, demand, edition, secondary, evidence, sectionDepth);
}

function torsionFields(
  params: ConcreteDesignParams, demand: ConcurrentSectionDemand, edition: Cirsoc201EditionLike,
  secondary?: SecondaryShearResolution, evidence?: TorsionSectionEvidence, sectionDepth?: number, steps?: string[],
): Omit<TorsionResult, 'steps'> {
  const { b, h, cover, stirrupDia, fc } = params;
  const { Tu, Tcr, threshold, AtOverS, AlReq, neglect, refusal: sizingRefusal, Aoh, ph, fy, root } = sizeTorsionReinforcement(params, demand, edition);
  const fields = { Tu, Tcr, AtOverS, AlReq, neglect };
  if (fy < params.fy) steps?.push(`fy, fyt = ${fy} MPa en la armadura de torsión (§22.7.2.2, §20.2.1.3)`);
  if (root < Math.sqrt(fc)) steps?.push(`√f'c = ${root} MPa en Tcr y Vc (§22.7.2.1, §22.5.3.1)`);
  steps?.push(`Tu = ${Tu.toFixed(3)} kN·m`, `Tcr = 0.33·√f'c·Acp²/pcp = ${Tcr.toFixed(3)} kN·m`);
  if (neglect) {
    steps?.push(Tu === 0 ? 'Torsión nula' : `Tu < φTth = ${threshold.toFixed(3)} kN·m → torsión despreciable`);
    return { ...fields, phiTn: threshold, ratio: Tu === 0 ? 0 : Tu / threshold, status: 'ok' };
  }

  const refusal = sizingRefusal ?? (!Number.isFinite(AtOverS) ? 'Invalid stirrup cage geometry' : undefined)
    ?? (demand.Nu < 0 && !evidence?.evaluatedShear ? 'diag.rcTorsionConcrete' : undefined);
  if (refusal) {
    steps?.push(refusal);
    return { ...fields, phiTn: 0, ratio: Infinity, status: 'fail', refusal };
  }

  steps?.push(`Aoh = ${(Aoh * 1e4).toFixed(1)} cm², ph = ${(ph * 100).toFixed(1)} cm`,
    `At/s,req = ${AtOverS.toFixed(2)} cm²/m (una rama)`, `Al,req = ${AlReq.toFixed(2)} cm² (longitudinal por torsión)`);
  const d = sectionDepth ?? effectiveDepth(h, cover, stirrupDia, 16);
  const combined = checkTorsion2025({
    b, h, d, dSecondary: secondary, cover, stirrupDiaMm: stirrupDia, sectionOnly: true,
    fc, fy: params.fy, fyt: params.fy, edition: editionCode(edition) === 2025 ? '2025' : '2005', demand, ...evidence,
  });
  if (combined.refusal) {
    steps?.push(combined.refusal);
    return { ...fields, phiTn: 0, ratio: Infinity, status: 'fail', refusal: combined.refusal };
  }
  const phiTn = combined.sectionTorqueCapacity;
  const ratio = phiTn > 0 ? Tu / phiTn : Number.POSITIVE_INFINITY;
  steps?.push(`φTn,máx = ${phiTn.toFixed(3)} kN·m con Vu = ${demand.Vu.toFixed(2)} kN${demand.VuSecondary > 0 ? `, Vu,sec = ${demand.VuSecondary.toFixed(2)} kN` : ''} (§22.7.7.1) → Tu/φTn = ${Number.isFinite(ratio) ? ratio.toFixed(3) : '∞'}`);
  const status: VerifStatus = ratio <= 1 + 1e-6 ? 'ok' : 'fail';
  if (status === 'fail') steps?.push(`⚠ Tensiones combinadas V+T exceden el límite de la sección (§22.7.7.1a)`);
  return { ...fields, phiTn, ratio, status, spacingMax: combined.sMax };
}

// ─── Biaxial bending with axial force (CIRSOC 201-2025 §22.2, 22.4) ─────
//
// The engine's load contour: the moment capacity at the demand's axial force along the demand's
// own moment direction, with the column's bars where the standard layout puts them
// (`computeBiaxialCapacity`, `Section::biaxial`). This was Bresler's reciprocal load with
// uniaxial capacities "estimated" by linear interpolation to a "rough balanced" point, and was
// not re-checked by the engine.

export function checkBiaxial(
  params: ConcreteDesignParams,
  demand: ConcurrentSectionDemand,
  AsProvided: number, // cm² — total As already designed
  opts: { edition?: RegulationEdition; barCount?: number; barDia?: number } = {},
): BiaxialResult {
  const { fc, fy, b, h, cover, stirrupDia } = params;
  const edition = opts.edition ?? '2025';
  const steps: string[] = [];
  const Nu = demand.Nu, MuyAbs = demand.Muy, MuzAbs = demand.Mu;
  steps.push(`Nu = ${Nu.toFixed(1)} kN, Muy = ${MuyAbs.toFixed(2)} kN·m, Muz = ${MuzAbs.toFixed(2)} kN·m`);

  // The bars: the stated arrangement, or the least standard one that gives the stated area.
  let count = opts.barCount ?? 0;
  let dia = opts.barDia ?? 0;
  if (!(count >= 4 && dia > 0)) {
    const spec = REBAR_DB.filter((r) => r.diameter >= 12)
      .map((r) => ({ r, n: Math.max(4, 2 * Math.ceil(AsProvided / r.area / 2)) }))
      .sort((p, q) => p.n * p.r.area - q.n * q.r.area)[0];
    count = spec.n; dia = spec.r.diameter;
  }
  const layout = computeColumnLayout(count, dia, b, h, cover, stirrupDia);
  const cap = computeBiaxialCapacity(layout.totalArea, b, h, fc, fy, cover, stirrupDia, Nu, MuyAbs, MuzAbs, layout.bars, edition);
  const ratio = cap.ratio > 0 ? 1 / cap.ratio : Infinity;
  steps.push(`Armadura: ${count} Ø${dia} (As = ${layout.totalArea.toFixed(2)} cm²)`);
  steps.push(`φPn,máx = ${cap.phiPn0.toFixed(0)} kN`);
  steps.push(`φMn sobre la dirección de (Muy, Muz) a Nu (motor, contorno de carga) = ${cap.phiMn.toFixed(2)} kN·m`);
  steps.push(`Relación √(Muy² + Muz²)/φMn = ${Number.isFinite(ratio) ? ratio.toFixed(3) : '∞'}`);

  let status: VerifStatus = 'ok';
  if (!cap.rhoOk || !(ratio <= 1.0)) status = 'fail';
  else if (ratio > 0.85) status = 'warn';

  return {
    Muy: MuyAbs, Muz: MuzAbs, Nu,
    phiPnx: NaN, phiPny: NaN, phiPn0: cap.phiPn0, phiPn: Nu,
    phiMn: cap.phiMn, Mres: Math.hypot(MuyAbs, MuzAbs),
    ratio, status, steps,
  };
}

// ─── Slender Column Moment Amplification (CIRSOC 201 §10.10) ────

/**
 * Compute effective length factor k from restraint coefficients Ψ
 * Formula: k = 1 - 1/(5+9·ΨA) - 1/(5+9·ΨB) - 1/(10+ΨA·ΨB), with k ≥ 0.6
 * For non-sway (braced) frames.
 */
export function computeK(psiA: number, psiB: number): number {
  const clamped_A = Math.max(0.2, Math.min(20, psiA));
  const clamped_B = Math.max(0.2, Math.min(20, psiB));
  const k = 1 - 1 / (5 + 9 * clamped_A) - 1 / (5 + 9 * clamped_B) - 1 / (10 + clamped_A * clamped_B);
  return Math.max(0.6, k);
}

/**
 * Compute restraint coefficient Ψ at a joint.
 * @param colStiffness sum of Ic/lc for all columns meeting at the joint (reduced: 0.7·Ig)
 * @param beamStiffness sum of x·Iv/lv for all beams meeting at the joint (reduced: 0.35·Ig)
 *   where x = 0 (cantilever), 0.5 (far end pinned), 1.0 (far end fixed)
 */
export function computePsi(colStiffness: number, beamStiffness: number): number {
  if (beamStiffness <= 0) return 20; // pinned end
  return Math.max(0.2, Math.min(20, colStiffness / beamStiffness));
}

/**
 * Minimal interfaces for model data needed by Ψ computation.
 * Avoids coupling to the full model store types.
 */
interface PsiNode { id: number; x: number; y: number; z?: number }
interface PsiElement {
  id: number; nodeI: number; nodeJ: number; materialId: number; sectionId: number;
  releaseI?: { my: boolean; mz: boolean; t: boolean };
  releaseJ?: { my: boolean; mz: boolean; t: boolean };
}
interface PsiSection { id: number; iz: number; iy?: number; b?: number; h?: number }
interface PsiMaterial { id: number; e: number }
interface PsiSupport { nodeId: number }

/**
 * Compute restraint coefficients Ψ at both ends of a column from model topology.
 *
 * Ψ = Σ(EI_col / L_col) / Σ(x · EI_beam / L_beam)
 *   - Column stiffness uses 0.70·Ig (CIRSOC 201 §10.10.6.1)
 *   - Beam stiffness uses 0.35·Ig
 *   - x = boundary modifier: 1.0 (far end fixed/continuous), 0.5 (far end pinned/hinged)
 *   - If a joint has a support, Ψ = 0.2 (quasi-fixed) for fixed supports
 *     or 20 (quasi-pinned) for pinned/roller supports
 *
 * Returns { psiA, psiB } for the column's nodeI (A) and nodeJ (B).
 */
export function computeJointPsiFromModel(
  columnId: number,
  nodes: Map<number, PsiNode>,
  elements: Map<number, PsiElement>,
  sections: Map<number, PsiSection>,
  materials: Map<number, PsiMaterial>,
  supports: Map<number, PsiSupport & { type?: string }>,
): { psiA: number; psiB: number } {
  const col = elements.get(columnId);
  if (!col) return { psiA: 1.0, psiB: 1.0 };
  // A 3D model is Z-up; a model with no Z at all is a plane frame, Y-up.
  let zUp = false;
  for (const [, n] of nodes) if (Math.abs(n.z ?? 0) > 1e-9) { zUp = true; break; }

  function computeAtJoint(jointNodeId: number): number {
    // Check if joint has a support
    const sup = supports.get(jointNodeId);
    if (sup) {
      const t = (sup as any).type as string | undefined;
      if (t === 'fixed' || t === 'fixed3d') return 0.2;   // quasi-empotrado
      return 20; // pinned, roller, etc. → quasi-articulado
    }

    // Find all elements meeting at this joint
    let colStiffnessSum = 0;
    let beamStiffnessSum = 0;

    for (const [, elem] of elements) {
      if (elem.nodeI !== jointNodeId && elem.nodeJ !== jointNodeId) continue;

      const nI = nodes.get(elem.nodeI);
      const nJ = nodes.get(elem.nodeJ);
      if (!nI || !nJ) continue;

      const dx = nJ.x - nI.x;
      const dy = nJ.y - nI.y;
      const dz = (nJ.z ?? 0) - (nI.z ?? 0);
      const L = Math.sqrt(dx * dx + dy * dy + dz * dz);
      if (L < 1e-6) continue;

      const sec = sections.get(elem.sectionId);
      const mat = materials.get(elem.materialId);
      if (!sec || !mat) continue;

      const E = mat.e * 1000; // MPa → kN/m²

      // Classify: vertical elements are columns, horizontal are beams, along the model's up axis.
      const up = zUp ? dz : dy;
      const horizLen = zUp ? Math.sqrt(dx * dx + dy * dy) : Math.sqrt(dx * dx + dz * dz);
      const isVert = Math.abs(up) > horizLen;
      // One Ψ serves both planes: a beam bends about its strong axis (Iz), and a column takes its
      // larger inertia, which gives the larger Ψ and so the larger magnifier.
      const Ig = isVert ? Math.max(sec.iz, sec.iy ?? sec.iz) : sec.iz;

      if (isVert) {
        // Column: 0.70·E·Ig / L
        colStiffnessSum += 0.70 * E * Ig / L;
      } else {
        // Beam: x · 0.35·E·Ig / L
        // x depends on far-end condition of this beam
        const farNodeId = elem.nodeI === jointNodeId ? elem.nodeJ : elem.nodeI;
        const farHinge = elem.nodeI === jointNodeId ? (elem.releaseJ?.mz === true) : (elem.releaseI?.mz === true);
        const farSup = supports.get(farNodeId);

        let x = 1.0; // default: far end fixed or continuous
        if (farHinge) {
          x = 0.5; // far end has hinge → pinned condition
        } else if (farSup) {
          const ft = (farSup as any).type as string | undefined;
          if (ft === 'pinned' || ft === 'pinned3d' || ft?.startsWith('roller')) {
            x = 0.5; // far end pinned support
          }
        }

        beamStiffnessSum += x * 0.35 * E * Ig / L;
      }
    }

    return computePsi(colStiffnessSum, beamStiffnessSum);
  }

  return {
    psiA: computeAtJoint(col.nodeI),
    psiB: computeAtJoint(col.nodeJ),
  };
}

/**
 * M2,min of §6.6.4.5.4 (ACI 318-19 6.6.4.5.4): a slender column is designed for at least
 * Pu·(15 mm + 0.03·h), h in metres being the depth in the direction of the moment.
 *
 * The non-sway magnifier multiplies M2, and a column whose analysis gives it no end moment —
 * a pin-ended strut, a column under a symmetric floor — would otherwise be magnified from zero
 * and checked as pure compression however slender it is. One function, so the report
 * (`checkSlender`) and the verifier (`verifyProvidedReinforcement`) cannot disagree on it.
 * Tension (Pu ≤ 0) asks for nothing.
 */
export function slenderMinimumMoment(Pu: number, h: number): number {
  return Pu > 0 ? Pu * (0.015 + 0.03 * h) : 0;
}

export function checkSlender(
  params: ConcreteDesignParams,
  Nu: number, Mu: number, Lu: number,
  opts?: {
    M1?: number;      // smaller end moment (+ = same sign as M2, - = reverse curvature)
    M2?: number;      // larger end moment (always positive)
    psiA?: number;    // restraint Ψ at end A
    psiB?: number;    // restraint Ψ at end B
    PuD?: number;     // factored dead load (kN) for βdns
    PuL?: number;     // factored live load (kN) for βdns
  },
): SlenderResult {
  const { fc, b, h } = params;
  const steps: string[] = [];

  const NuAbs = Math.abs(Nu);
  const MuAbs = Math.abs(Mu);

  // Radius of gyration: r = 0.3·h for rectangular sections (§10.10.1.2)
  const r = 0.3 * h;
  steps.push(`r = 0.3·h = ${(r * 100).toFixed(1)} cm`);

  // ─── Effective length factor k ───
  let k: number;
  let psiAVal: number | undefined;
  let psiBVal: number | undefined;
  if (opts?.psiA !== undefined && opts?.psiB !== undefined) {
    psiAVal = Math.max(0.2, Math.min(20, opts.psiA));
    psiBVal = Math.max(0.2, Math.min(20, opts.psiB));
    k = computeK(psiAVal, psiBVal);
    steps.push(`ΨA = ${psiAVal.toFixed(2)}, ΨB = ${psiBVal.toFixed(2)}`);
    steps.push(`k = ${k.toFixed(3)} (fórmula con Ψ)`);
  } else {
    k = 1.0; // Conservative default for non-sway
    steps.push(`k = 1.0 (conservador, sin datos de nudos)`);
  }

  const klu_r = k * Lu / r;
  steps.push(`Lu = ${(Lu * 100).toFixed(0)} cm`);
  steps.push(`k·Lu/r = ${klu_r.toFixed(1)}`);

  // ─── Slenderness limit λm,lím ───
  let M1 = opts?.M1;
  let M2 = opts?.M2;
  let lambda_lim: number;

  if (M1 !== undefined && M2 !== undefined && Math.abs(M2) > 0.01) {
    // M1/M2 ratio: positive if same curvature, negative if reverse
    const ratio_M = M1 / M2;
    lambda_lim = Math.min(Math.max(34 - 12 * ratio_M, 22), 40);
    steps.push(`M1/M2 = ${ratio_M.toFixed(3)} → λm,lím = 34 - 12·(M1/M2) = ${lambda_lim.toFixed(1)}`);
  } else if (MuAbs < 0.01) {
    // No moment: M1 = M2 = 0
    lambda_lim = 22;
    steps.push(`M1 = M2 = 0 → λm,lím = 22`);
  } else {
    // Unknown end moments — use conservative limit
    lambda_lim = 22;
    steps.push(`λm,lím = 22 (sin datos M1/M2)`);
  }

  const isSlender = klu_r > lambda_lim;

  if (klu_r > 100) {
    steps.push(`⚠ k·Lu/r > 100 → requiere análisis de 2° orden o redimensionar`);
  }

  if (!isSlender) {
    steps.push(`k·Lu/r = ${klu_r.toFixed(1)} < ${lambda_lim.toFixed(1)} → columna corta`);
    return {
      lu: Lu, r, k, klu_r, lambda_lim,
      isSlender: false, Cm: 1.0, delta_ns: 1.0, Mc: MuAbs,
      psiA: psiAVal, psiB: psiBVal,
      steps,
    };
  }

  steps.push(`k·Lu/r = ${klu_r.toFixed(1)} > ${lambda_lim.toFixed(1)} → columna esbelta → momentos amplificados`);

  // ─── Cm coefficient ───
  let Cm: number;
  if (M1 !== undefined && M2 !== undefined && Math.abs(M2) > 0.01) {
    Cm = Math.max(0.4, 0.6 + 0.4 * (M1 / M2));
    steps.push(`Cm = 0.6 + 0.4·(M1/M2) = ${Cm.toFixed(3)}`);
  } else {
    Cm = 1.0; // Conservative default (single curvature)
    steps.push(`Cm = 1.0 (conservador)`);
  }

  // ─── βdns (sustained load factor) ───
  let betaDns: number;
  if (opts?.PuD !== undefined && opts?.PuL !== undefined && NuAbs > 0.01) {
    betaDns = (Math.abs(opts.PuD) + 0.2 * Math.abs(opts.PuL)) / NuAbs;
    betaDns = Math.min(betaDns, 1.0); // cap at 1.0
    steps.push(`βdns = (PuD + 0.2·PuL)/Pu = ${betaDns.toFixed(3)}`);
  } else {
    betaDns = 0.6; // Default for typical sustained loading
    steps.push(`βdns = 0.6 (estimación)`);
  }

  // ─── Euler critical load Pc ───
  const Ec = 4700 * Math.sqrt(fc); // MPa
  const Ig = b * Math.pow(h, 3) / 12; // m⁴
  const EI_eff = (0.4 * Ec * 1000 * Ig) / (1 + betaDns); // kN·m²
  const Pc = Math.PI * Math.PI * EI_eff / Math.pow(k * Lu, 2);
  steps.push(`EI,eff = 0.4·Ec·Ig/(1+βdns) = ${EI_eff.toFixed(0)} kN·m²`);
  steps.push(`Pc = π²·EI,eff/(k·Lu)² = ${Pc.toFixed(0)} kN`);

  // ─── Moment amplification δns ───
  const denominator = 1 - NuAbs / (0.75 * Pc);
  let delta_ns = denominator > 0 ? Cm / denominator : Infinity;
  if (delta_ns < 1.0) delta_ns = 1.0;
  if (!isFinite(delta_ns) || delta_ns > 10) {
    delta_ns = 10;
    steps.push(`⚠ δns muy alto → columna inestable`);
  }
  steps.push(`δns = Cm/(1-Pu/(0.75·Pc)) = ${delta_ns.toFixed(3)}`);

  // ─── Design moment M2C and Mc ───
  // M2C = max(M2, M2,min), §6.6.4.5.4 — the same function the verifier applies.
  const M2min = slenderMinimumMoment(NuAbs, h);
  const M2C = Math.max(MuAbs, M2min);
  if (M2C > MuAbs) {
    steps.push(`M2,mín = Pu·(15mm + 0.03h) = ${M2min.toFixed(2)} kN·m > M2 → se usa M2,mín`);
  }

  const McFinal = delta_ns * M2C;
  steps.push(`Mc = δns·M2C = ${delta_ns.toFixed(3)}·${M2C.toFixed(2)} = ${McFinal.toFixed(2)} kN·m`);

  return {
    lu: Lu, r, k, klu_r, lambda_lim,
    isSlender, Cm, delta_ns, Mc: McFinal,
    psiA: psiAVal, psiB: psiBVal,
    steps,
  };
}

// ─── Main Verification Function ─────────────────────────────────

export interface VerificationInput {
  elementId: number;
  elementType: 'beam' | 'column' | 'wall';
  Mu: number;    // kN·m, the primary-axis moment, bending over depth h
  Vu: number;    // kN, the shear of the primary axis
  Nu: number;    // kN (+ = compression)
  /**
   * Axial force for the shear check, kN, + = compression, − = tension. Absent → `Nu`.
   *
   * Separate because `Nu` above is a magnitude the column checks read as compression, and the
   * concrete's shear strength goes the other way under tension: §11.3 takes it down, not up.
   */
  NuShear?: number;
  /**
   * Every signed axial force the member sees, kN, + = compression. The column is checked under
   * each; absent → `[Nu]`. (`Nu` above is a magnitude, and checking a member in tension under it
   * as compression was the legacy column verdict's defect.)
   */
  axialLoads?: number[];
  /** CIRSOC 201 edition. Absent: 2025, the edition in force. */
  edition?: RegulationEdition;
  b: number;     // m
  h: number;     // m
  fc: number;    // MPa
  fy: number;    // MPa (rebar)
  cover: number; // m
  stirrupDia: number; // mm
  // Sprint 2 — optional additional solicitations
  Muy?: number;   // kN·m — secondary-axis moment, bending over b (biaxial columns)
  /** kN — a column's secondary-axis shear, checked over the section turned (b and h swapped). */
  VuSecondary?: number;
  Tu?: number;    // kN·m — torsion
  Lu?: number;    // m — unsupported length (for slender columns)
  // Slender column parameters (optional — conservative defaults if omitted)
  M1?: number;    // kN·m — smaller end moment (positive = same curvature as M2)
  M2?: number;    // kN·m — larger end moment (always taken positive)
  M1Secondary?: number;
  M2Secondary?: number;
  psiA?: number;  // restraint coefficient Ψ at end A (0.2 = fixed, 20 = pinned)
  psiB?: number;  // restraint coefficient Ψ at end B
  PuD?: number;   // kN — factored dead load for βdns
  PuL?: number;   // kN — factored live load for βdns
}

// ─── Detailing Rules (CIRSOC 201 Ch. 12) ────────────────────

/**
 * Development and lap lengths for the report's detailing table, Tabla 25.4.2.3 and §25.4.2.5.
 *
 * The table knows a diameter and the member, not the bar layout, so it prints the length that
 * is safe for every bar of that diameter in the member: the «other cases» row, and for a beam
 * the top-bar ψt = 1,3 when its depth leaves more than 300 mm of concrete below the top steel.
 * It printed the favourable row with ψt = 1 — a third short for an unestablished layout, and
 * 30 % more for a top bar. A column's bars are vertical: ψt = 1.
 */
function computeDetailingRules(fc: number, fy: number, cover: number, stirrupDia: number, barDiameters: number[], member: { isBeam: boolean; h: number }): DetailingResult {
  const uniqueDias = [...new Set(barDiameters)].sort((a, b) => a - b);

  const bars = uniqueDias.map(db => {
    // ld from Tabla 25.4.2.3, the same source as the design check and the drawings. The 2005
    // fy·db/(3,2·√f'c) printed about half of it in the report's detailing table.
    const concreteBelowM = member.isBeam ? concreteBelowTopBars(member.h, cover, stirrupDia, db) : 0;
    const ld = deriveDevelopment({
      diameterMm: db, fy, fc, favourableSpacing: false, psiT: topBarFactor(concreteBelowM), edition: '2025',
    }).ldM;
    // ldh by §25.4.3.1 with √f'c ≤ 8,3 MPa (§25.4.1.4), the one implementation.
    const ldh = deriveHookedDevelopment({ diameterMm: db, fy, fc, edition: '2025' }).ldhM;
    // Lap splice Class B = 1.3 × ld (CIRSOC 201 12.15.1)
    const lapSplice = 1.3 * ld;

    return {
      diameter: db,
      ld: Math.round(ld * 100) / 100,
      ldh: Math.round(ldh * 100) / 100,
      lapSplice: Math.round(lapSplice * 100) / 100,
    };
  });

  // Min clear spacing per CIRSOC 201 7.6.1: max(db, 25mm, 4/3 × dagg)
  const maxDb = Math.max(...uniqueDias) / 1000;
  const minClearSpacing = Math.max(maxDb, 0.025, (4 / 3) * 0.019);

  const extension = Math.round(standardHook(stirrupDia, 135, 'transverse').extension * 1000);
  const stirrupHook = `135° + ${extension}mm (max(6db; 75 mm), Tabla 25.3.2)`;

  return { bars, minClearSpacing: Math.round(minClearSpacing * 1000) / 1000, stirrupHook, cover };
}

export type ConcurrentVerificationInput = Omit<VerificationInput, 'Mu' | 'Vu' | 'Nu' | 'NuShear' | 'axialLoads' | 'Muy' | 'VuSecondary' | 'Tu'> & { demand: ConcurrentSectionDemand; rectangularSection?: boolean };

export function verificationCase(input: ConcurrentVerificationInput): VerificationInput {
  const d = input.demand;
  const pair = (ends: readonly [number, number]) => {
    const [a, b] = ends;
    const [big, small] = Math.abs(a) >= Math.abs(b) ? [a, b] : [b, a];
    return { M1: Math.sign(a) === Math.sign(b) ? Math.abs(small) : -Math.abs(small), M2: Math.abs(big) };
  };
  const primary = pair(d.axis === 'My' ? d.source.ends.my : d.source.ends.mz);
  const secondary = pair(d.axis === 'My' ? d.source.ends.mz : d.source.ends.my);
  return { ...input, Mu: d.Mu, Vu: d.Vu, Nu: d.Nu, NuShear: d.Nu,
    Muy: input.elementType !== 'beam' ? d.Muy : undefined, VuSecondary: d.VuSecondary, Tu: d.Tu,
    M1: d.source.transverseLoading[d.axis] === false ? input.M1 ?? primary.M1 : undefined,
    M2: d.source.transverseLoading[d.axis] === false ? input.M2 ?? primary.M2 : undefined,
    M1Secondary: d.source.transverseLoading[d.axis === 'My' ? 'Mz' : 'My'] === false ? input.M1Secondary ?? secondary.M1 : undefined,
    M2Secondary: d.source.transverseLoading[d.axis === 'My' ? 'Mz' : 'My'] === false ? input.M2Secondary ?? secondary.M2 : undefined };
}

export function amplifiedDemand(input: ConcurrentVerificationInput): ConcurrentSectionDemand {
  const v = verifySlenderness(verificationCase(input));
  return input.demand.amplified(v.designMu, v.designMuy ?? 0);
}

function verifySlenderness(input: VerificationInput) {
  const params = { fc: input.fc, fy: input.fy, cover: input.cover, b: input.b, h: input.h, stirrupDia: input.stirrupDia };
  const isVertical = input.elementType !== 'beam';
  let slender: SlenderResult | undefined;
  let slenderSecondary: SlenderResult | undefined;
  if (isVertical && input.Lu && input.Lu > 0) {
    slender = checkSlender(params, Math.max(0, input.Nu), input.Mu, input.Lu, input);
    if (input.Muy !== undefined) slenderSecondary = checkSlender({ ...params, b: params.h, h: params.b }, Math.max(0, input.Nu), input.Muy, input.Lu,
      { M1: input.M1Secondary, M2: input.M2Secondary, PuD: input.PuD, PuL: input.PuL });
  }
  return { slender, slenderSecondary, designMu: slender?.isSlender ? slender.Mc : input.Mu,
    designMuy: slenderSecondary?.isSlender ? slenderSecondary.Mc : input.Muy };
}

type FixedVerificationReinforcement = { torsion?: { AlProv: number }; column?: { barCount: number; barDia: number }; flexure?: Pick<FlexureResult, 'AsProv' | 'barDia' | 'barCount' | 'bars' | 'AsComp' | 'barDiaComp' | 'barCountComp' | 'barsComp' | 'isDoublyReinforced'>; shear?: Omit<StirrupDeclaration, 'diameter'> & { diameter?: number } };

function torsionStirrupProvision(shear: Pick<ShearResult, 'stirrupDia' | 'stirrupLegs' | 'spacing'>, spacing = shear.spacing) {
  return providedTorsionStirrups({ diameter: shear.stirrupDia, legs: shear.stirrupLegs, spacing });
}

type CageSizingChecks = Pick<ElementVerification, 'b' | 'h' | 'fc' | 'fy' | 'flexure' | 'shear' | 'shearSecondary' | 'torsion'>;

export function sharedTorsionReinforcement(results: readonly CageSizingChecks[], edition: RegulationEdition) {
  const active = results.flatMap((v, index) => v.torsion && !v.torsion.neglect ? [{ v, index }] : []);
  const requirements = active.reduce<{ AtOverS: number; AlReq: number; index: number }>((a, { v, index }) => ({
    AtOverS: Math.max(a.AtOverS, v.torsion!.AtOverS), AlReq: Math.max(a.AlReq, v.torsion!.AlReq),
    index: v.torsion!.AtOverS > a.AtOverS ? index : a.index,
  }), { AtOverS: 0, AlReq: 0, index: -1 });
  const legs = Math.max(...results.map(v => v.shear.stirrupLegs));
  let spacing = Math.min(...results.flatMap(v => [v.shear.spacing, (v.shearSecondary?.refusal ? Infinity : v.shearSecondary?.spacing ?? Infinity)]));
  for (const { v } of active) {
    const t = v.torsion!;
    if (t.refusal) continue;
    const minimums = torsionTransverseMinimums(edition, v, v.fy);
    if (edition === '2025' && !v.shearSecondary) {
      const secondaryLimit = 2 * torsionStirrupProvision(v.shear, 1).outerLegProvided / minimums.secondary;
      spacing = Math.min(spacing, Math.max(0.05, Math.floor(secondaryLimit * 40) / 40));
    }
    for (const s of [v.shear, ...(v.shearSecondary && !v.shearSecondary.refusal ? [v.shearSecondary] : [])]) {
      const area = torsionStirrupProvision(s, 1).outerLegProvided * 1e4;
      const minimum = (s === v.shear ? minimums.primary : minimums.secondary) * 1e4;
      const combined = Math.max(minimum, torsionShearReserve(s.Vu, s.phiVc, s.d, v.fy) * 1e4 + 2 * t.AtOverS);
      const limit = Math.min(spacing, t.spacingMax!, area / t.AtOverS, (s === v.shear ? legs : s.stirrupLegs) * area / combined);
      spacing = Math.min(spacing, Math.max(0.05, Math.floor(limit * 40) / 40));
    }
  }
  return { shear: { spacing, legs }, requirements };
}

function checkProvidedTorsion(t: TorsionResult, shears: readonly ShearResult[], cage: CageResolution, fixed: boolean,
  refusal: string | undefined, params: ConcreteDesignParams, edition: RegulationEdition): TorsionResult {
  const reason = t.refusal ?? (cage.kind === 'refusal' ? cage.reason : refusal);
  if (!t.neglect && reason) {
    return { ...t, refusal: reason, phiTn: 0, ratio: Infinity, AtOverSProv: 0, reinforcementRatio: Infinity, status: 'fail',
      steps: t.refusal ? t.steps : [...t.steps, reason] };
  }
  const AtOverSProv = Math.min(...shears.map(s => {
    const provision = torsionStirrupProvision(s);
    return Math.max(0, Math.min(provision.outerLegProvided * 1e4,
      (provision.transverseProvided * 1e4 - torsionShearReserve(s.Vu, s.phiVc, s.d, params.fy) * 1e4) / 2));
  }));
  const ratio = (required: number, provided: number) => required === 0 ? 0 : provided > 0 ? required / provided : Infinity;
  const minimum = torsionTransverseMinimums(edition, params, params.fy);
  const outerLeg = torsionStirrupProvision(shears[0]!).outerLegProvided;
  const provision = cage.kind === 'closed-rectangle' ? cage : { primaryLegs: 0, secondaryLegs: 0 };
  const reinforcementRatio = t.neglect ? 0 : Math.max(ratio(t.AtOverS, AtOverSProv),
    ...shears.map(s => s.spacing / t.spacingMax!),
    ratio(minimum.primary, provision.primaryLegs * outerLeg),
    edition === '2025' || shears.length > 1 ? ratio(minimum.secondary, provision.secondaryLegs * outerLeg) : 0);
  if (!t.neglect && fixed) {
    const refusal = 'diag.rcTorsionPerimeter';
    return { ...t, ratio: Infinity, AtOverSProv, reinforcementRatio, longitudinalProvision: 'not-checked',
      status: 'fail', refusal, steps: [...t.steps, refusal] };
  }
  return { ...t, AtOverSProv, AlProv: t.neglect ? 0 : undefined,
    longitudinalProvision: t.neglect ? 'not-required' : 'not-checked', reinforcementRatio,
    status: !(reinforcementRatio <= 1) ? 'fail' : !t.neglect && t.status === 'ok' ? 'warn' : t.status,
    steps: [...t.steps, `At/s,prov = ${AtOverSProv.toFixed(2)} cm²/m (descontando corte)`,
      ...(t.neglect ? [] : ['Armadura longitudinal por torsión no verificada: no se ha declarado Al,prov.']),
      `Armadura de torsión y separación: demanda/provisión = ${reinforcementRatio.toFixed(3)}`] };
}

export function verifyElement(concurrent: ConcurrentVerificationInput, fixed?: FixedVerificationReinforcement): ElementVerification {
  return prepareElementVerification(concurrent)(fixed);
}

export function prepareElementVerification(concurrent: ConcurrentVerificationInput) {
  const input = verificationCase(concurrent);
  const params: ConcreteDesignParams = {
    fc: input.fc,
    fy: input.fy,
    cover: input.cover,
    b: input.b,
    h: input.h,
    stirrupDia: input.stirrupDia,
  };

  // Walls and columns share the same structural checks (flexo-compression)
  const isVertical = input.elementType === 'column' || input.elementType === 'wall';

  const prepared = verifySlenderness(input);
  const { designMu, designMuy } = prepared;

  const edition = input.edition ?? '2025';
  /*
   * A beam's flexure is checked with the axial force acting on it (finding 17): the signed
   * force the shear check uses, which is the tension whenever the member sees any. A column's
   * flexural steel is the column check's business; its beam-style flexure stays axial-free.
   */
  const flexureNu = isVertical ? 0 : (input.NuShear ?? 0);
  const requiredFlexure = checkFlexure(params, designMu, flexureNu, { edition });
  function verify(fixed?: FixedVerificationReinforcement): ElementVerification;
  function verify(fixed: FixedVerificationReinforcement, pass: 'size-cage'): CageSizingChecks;
  function verify(fixed: Omit<FixedVerificationReinforcement, 'torsion'>, pass: 'verify-sized-cage'): ElementVerification;
  function verify(fixed?: FixedVerificationReinforcement, pass?: 'size-cage' | 'verify-sized-cage'): ElementVerification | CageSizingChecks {
    let flexure: FlexureResult;
    if (fixed?.flexure) {
      const f = verificationCheckFields(fixed.flexure);
      const d = effectiveDepth(params.h, params.cover, params.stirrupDia, f.barDia);
      const r = evaluateBeamSection({ edition, fc: params.fc * 1e6, fy: params.fy * 1e6, b: params.b, h: params.h,
        d, As: f.AsProv * 1e-4, AsComp: (f.AsComp ?? 0) * 1e-4,
        dPrime: f.barDiaComp ? params.cover + params.stirrupDia / 1000 + f.barDiaComp / 2000 : 0,
        Ag: params.b * params.h, NuCompression: flexureNu * 1e3 });
      const phiMn = r?.flexureValid ? r.phiMn / 1e3 : 0;
      const ratio = phiMn > 0 ? Math.abs(designMu) / phiMn : Infinity;
      const ductile = input.elementType !== 'beam' || !r || Math.abs(designMu) === 0
        || flexureNu >= 0.1 * params.fc * 1000 * params.b * params.h || r.epsilonT >= r.epsilonTMin;
      const AsMin = minFlexuralSteelCm2(params.fc, params.fy, params.b, d);
      flexure = enforcePracticalFlexureLimit(withDeferredVerificationSteps({ ...verificationCheckFields(requiredFlexure), AsMin, AsReq: Math.max(requiredFlexure.AsFlexural, AsMin), AsProv: f.AsProv, barDia: f.barDia, barCount: f.barCount, bars: f.bars,
        AsComp: f.AsComp, barDiaComp: f.barDiaComp, barCountComp: f.barCountComp, barsComp: f.barsComp,
        isDoublyReinforced: f.isDoublyReinforced, phiMn, ratio, ...providedFlexureState(r, d),
        status: f.AsProv < AsMin || !ductile || !(ratio <= 1) ? 'fail' : ratio > 0.85 ? 'warn' : 'ok',
        steps: [] }, () => [
          `d = ${(d * 100).toFixed(1)} cm`,
          `Mu = ${Math.abs(designMu).toFixed(2)} kN·m${flexureNu !== 0 ? `, Nu = ${flexureNu.toFixed(2)} kN (+ compresión)` : ''}`,
          `As,req (tracción) = ${requiredFlexure.AsReq.toFixed(2)} cm²`,
          `Armadura tracción: ${f.bars} (${f.AsProv.toFixed(2)} cm²)`,
          ...(f.AsComp ? [`Armadura compresión: ${f.barsComp} (${f.AsComp.toFixed(2)} cm²)`] : []),
          ...(r ? flexureEvaluationSteps(r, phiMn) : []),
          `Mu/φMn = ${ratio.toFixed(3)}`,
          ...(!ductile && r ? [`⚠ εt = ${(r.epsilonT * 1000).toFixed(2)} ‰ < εt,mín = ${(r.epsilonTMin * 1000).toFixed(2)} ‰ (${edition === '2005' ? '§10.3.5' : '§9.3.3.1'})`] : []),
        ]));
    } else {
      flexure = copyVerificationCheck(requiredFlexure);
    }
    const NuShear = input.NuShear ?? input.Nu;
    const transverse = { ...params, stirrupDia: fixed?.shear?.diameter ?? params.stirrupDia };
    const primaryOptions = { edition, AsTensionCm2: flexure.AsProv, primaryBeamSpacing: input.elementType !== 'column' };
    let shear = evaluateShear(transverse, input.Vu, NuShear, primaryOptions, fixed?.shear);
    const columnDemand = isVertical ? concurrent.demand.amplified(designMu, designMuy ?? 0) : undefined;
    const column = columnDemand ? checkColumn(params, [columnDemand], { edition, fixed: fixed?.column }) : undefined;

    const cage = resolveCage(transverse, { legs: shear.stirrupLegs, spacing: shear.spacing,
      ...fixed?.shear, diameter: transverse.stirrupDia }, concurrent.rectangularSection);
    const VuSecondary = concurrent.demand.VuSecondary;
    const checkSecondary = hasSecondaryShearDemand(VuSecondary);
    const columnMatches = !fixed?.column || (column?.barCount === fixed.column.barCount && column.barDia === fixed.column.barDia);
    const compressionBars = flexure.isDoublyReinforced || (flexure.AsComp ?? 0) > 0 ? [flexure.barDiaComp ?? NaN] : [];
    let layout: SecondaryLongitudinalLayout | undefined;
    if (input.elementType === 'column') {
      if (column && columnMatches) layout = { kind: 'column', diameters: [column.barDia], totalAreaCm2: column.AsProv };
    } else if (!column || columnMatches) {
      layout = { kind: 'beam-or-wall', diameters: column ? [column.barDia] : [flexure.barDia, ...compressionBars] };
    }
    const face = secondaryShearFace(transverse, cage, layout);
    let secondary: ShearResult | undefined;
    if (checkSecondary || (VuSecondary > 0 && !torsionActivation(transverse, edition, concurrent.demand).neglect)) {
      if (face.kind === 'refusal') {
        secondary = { Vu: VuSecondary, d: 0, phiVc: 0, Vs: 0, AvOverS: 0, AvOverSMin: 0, spacing: 0,
          stirrupDia: transverse.stirrupDia, stirrupLegs: 0, phiVn: 0, ratio: Infinity, status: 'fail',
          steps: [face.reason], refusal: face.reason };
      } else {
        if (!fixed?.shear && isVertical && checkSecondary) {
          const trial = evaluateShear(transverse, VuSecondary, NuShear, { edition }, { secondaryFace: face });
          if (trial.spacing < shear.spacing) {
            shear = evaluateShear(transverse, input.Vu, NuShear, primaryOptions, { legs: shear.stirrupLegs, spacing: trial.spacing });
          }
        }
        secondary = evaluateShear(transverse, VuSecondary, NuShear, { edition }, { secondaryFace: face, spacing: shear.spacing });
      }
    }
    const shearSecondary = checkSecondary ? secondary : undefined;
    const primaryBar = isVertical ? fixed?.column?.barDia ?? column?.barDia : flexure.barDia;
    const torsion = (input.Tu ?? 0) !== 0
      ? checkTorsion(transverse, concurrent.demand, edition, face, {
        evaluatedShear: { primary: shear, secondary },
        primaryDepthLimit: primaryBar === undefined ? undefined : effectiveDepth(params.h, params.cover, transverse.stirrupDia, primaryBar),
      })
      : undefined;
    const hasFixedCage = pass === undefined && !!(fixed?.shear || fixed?.torsion);
    const torsionResult = torsion
      ? checkProvidedTorsion(concurrent.rectangularSection === false ? { ...torsion, neglect: false } : torsion,
        [shear, ...(secondary && !secondary.refusal ? [secondary] : [])], cage, hasFixedCage, secondary?.refusal, params, edition)
      : undefined;

    if (pass === 'size-cage') {
      return { b: input.b, h: input.h, fc: input.fc, fy: input.fy, flexure, shear, shearSecondary, torsion: torsionResult };
    }

    const biaxial = column && columnDemand && designMuy !== undefined && !(Math.abs(designMuy) <= 0.01)
      ? checkBiaxial(params, columnDemand, column.AsProv, { edition, barCount: column.barCount, barDia: column.barDia })
      : undefined;
    const slender = prepared.slender && { ...prepared.slender, steps: [...prepared.slender.steps] };
    const slenderSecondary = prepared.slenderSecondary && { ...prepared.slenderSecondary, steps: [...prepared.slenderSecondary.steps] };
    // Overall status
    let overallStatus: VerifStatus = 'ok';
    const allStatuses = [flexure.status, shear.status, shearSecondary?.status, column?.status, torsionResult?.status, biaxial?.status];
    if (allStatuses.some(s => s === 'fail')) {
      overallStatus = 'fail';
    } else if (allStatuses.some(s => s === 'warn')) {
      overallStatus = 'warn';
    }

    // Build diagnostics from check results
    const diags: SolverDiagnostic[] = [];

    if (flexure.status === 'fail') {
      diags.push({ severity: 'error', code: 'VERIF_FAIL_FLEXURE', message: 'diag.verifFailFlexure', source: 'verification', elementIds: [input.elementId], details: { ratio: flexure.ratio, phiMn: flexure.phiMn, Mu: flexure.Mu } });
    } else if (flexure.status === 'warn') {
      diags.push({ severity: 'warning', code: 'VERIF_WARN_FLEXURE', message: 'diag.verifWarnFlexure', source: 'verification', elementIds: [input.elementId], details: { ratio: flexure.ratio } });
    }

    for (const sh of [shear, shearSecondary]) {
      if (sh?.status === 'fail') {
        diags.push({ severity: 'error', code: 'VERIF_FAIL_SHEAR', message: sh.refusal ?? 'diag.verifFailShear', source: 'verification', elementIds: [input.elementId], details: { ratio: sh.ratio, phiVn: sh.phiVn, Vu: sh.Vu } });
      } else if (sh?.status === 'warn') {
        diags.push({ severity: 'warning', code: 'VERIF_WARN_SHEAR', message: 'diag.verifWarnShear', source: 'verification', elementIds: [input.elementId], details: { ratio: sh.ratio } });
      }
    }

    if (column) {
      if (column.status === 'fail') {
        diags.push({ severity: 'error', code: 'VERIF_FAIL_COLUMN', message: 'diag.verifFailColumn', source: 'verification', elementIds: [input.elementId], details: { ratio: column.ratio, phiPn: column.phiPn, Nu: column.Nu } });
      } else if (column.status === 'warn') {
        diags.push({ severity: 'warning', code: 'VERIF_WARN_COLUMN', message: 'diag.verifWarnColumn', source: 'verification', elementIds: [input.elementId], details: { ratio: column.ratio } });
      }
    }

    if (torsionResult && !torsionResult.neglect) {
      if (torsionResult.longitudinalProvision === 'not-checked' && !torsionResult.refusal) {
        diags.push({ severity: 'warning', code: 'VERIF_TORSION_LONGITUDINAL_NOT_CHECKED',
          message: 'Armadura longitudinal por torsión no verificada: no se ha declarado Al,prov.',
          source: 'verification', elementIds: [input.elementId] });
      }
      if (torsionResult.status === 'fail') {
        diags.push({ severity: 'error', code: 'VERIF_FAIL_TORSION', message: torsionResult.refusal ?? 'diag.verifFailTorsion', source: 'verification', elementIds: [input.elementId], details: { ratio: torsionResult.ratio, Tu: torsionResult.Tu } });
      } else if (torsionResult.status === 'warn') {
        diags.push({ severity: 'warning', code: 'VERIF_WARN_TORSION', message: 'diag.verifWarnTorsion', source: 'verification', elementIds: [input.elementId], details: { ratio: torsionResult.ratio } });
      }
    }

    if (biaxial) {
      if (biaxial.status === 'fail') {
        diags.push({ severity: 'error', code: 'VERIF_FAIL_BIAXIAL', message: 'diag.verifFailBiaxial', source: 'verification', elementIds: [input.elementId], details: { ratio: biaxial.ratio, phiPn: biaxial.phiPn, Nu: biaxial.Nu } });
      } else if (biaxial.status === 'warn') {
        diags.push({ severity: 'warning', code: 'VERIF_WARN_BIAXIAL', message: 'diag.verifWarnBiaxial', source: 'verification', elementIds: [input.elementId], details: { ratio: biaxial.ratio } });
      }
    }

    const amplified = [slender, slenderSecondary].filter((x) => x?.isSlender).sort((p, q) => q!.delta_ns - p!.delta_ns)[0];
    if (amplified && edition === '2025' && amplified.delta_ns > SECOND_ORDER_LIMIT) {
      overallStatus = 'fail';
      diags.push({ severity: 'error', code: 'VERIF_FAIL_SLENDER', message: 'diag.verifFailSlender', source: 'verification', elementIds: [input.elementId], details: { delta_ns: amplified.delta_ns, klu_r: amplified.klu_r, limit: SECOND_ORDER_LIMIT } });
    } else if (amplified && amplified.delta_ns > 2.0) {
      diags.push({ severity: 'warning', code: 'VERIF_WARN_SLENDER', message: 'diag.verifWarnSlender', source: 'verification', elementIds: [input.elementId], details: { delta_ns: amplified.delta_ns, klu_r: amplified.klu_r } });
    }

    return {
      elementId: input.elementId,
      elementType: input.elementType,
      Mu: input.Mu,
      Vu: input.Vu,
      Nu: input.Nu,
      b: input.b,
      h: input.h,
      fc: input.fc,
      fy: input.fy,
      cover: input.cover,
      flexure,
      shear,
      ...(shearSecondary ? { shearSecondary } : {}),
      column,
      torsion: torsionResult,
      biaxial,
      slender,
      slenderSecondary,
      overallStatus,
      diagnostics: diags.length > 0 ? diags : undefined,
      detailing: computeDetailingRules(
        input.fc, input.fy, input.cover, input.stirrupDia,
        column
          ? [column.barDia, flexure.barDia].filter(d => d > 0)
          : [flexure.barDia],
        { isBeam: input.elementType === 'beam', h: input.h },
      ),
    };
  }
  return verify;
}

// ─── Classify element as beam or column ─────────────────────────

/**
 * Heuristic: if a bar is more vertical than horizontal, it's a column; otherwise a beam.
 * Convention: Z is the vertical (gravity) axis — Z-up, matching the project's canonical 3D convention.
 *
 * A bar is never a wall. Walls are modelled with shells and designed by the floor pass; a bar
 * whose section is longer than three times its width (a 20×70 column, common in practice) used
 * to come back 'wall' here and be refused by the design. It is a column, designed with the
 * column rules, and `isElongatedSection` lets the design surface say so.
 * The section arguments are kept for the callers' signature and no longer change the answer.
 */
export function classifyElement(
  x1: number, y1: number, z1: number,
  x2: number, y2: number, z2: number,
  _sectionB?: number, _sectionH?: number,
): 'beam' | 'column' | 'wall' {
  const dx = Math.abs(x2 - x1);
  const dy = Math.abs(y2 - y1);
  const dz = Math.abs(z2 - z1);
  const horizontal = Math.sqrt(dx * dx + dy * dy);
  return dz > horizontal ? 'column' : 'beam';
}

/** A section longer than three times its width: designed as a column, flagged as such. */
export function isElongatedSection(b?: number, h?: number): boolean {
  if (!b || !h) return false;
  return Math.max(b, h) / Math.min(b, h) > 3;
}
