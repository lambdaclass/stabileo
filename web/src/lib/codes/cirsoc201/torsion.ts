/**
 * Torsion of a solid rectangular beam with closed stirrups, CIRSOC 201-2025 §22.7, with θ = 45°:
 * the threshold below which it may be neglected (§22.7.4.1), the limit of the cross-section under
 * shear and torsion together (§22.7.7.1), the transverse steel for both (§22.7.6.1, §9.6.4.2) and
 * the longitudinal steel torsion adds (§22.7.6.1, §9.6.4.3), with the stirrup spacing limit of
 * §9.7.6.3.3. kN, m, MPa.
 *
 * Material limits, §22.7.2: √f'c ≤ 8,3 MPa in Tth (22.7.2.1) and in Vc (22.5.3.1); fy and fyt
 * ≤ 420 MPa in the transverse and longitudinal steel for torsion and in Vs (22.7.2.2, 22.5.3.3,
 * through 20.2.1.3). The section limit's 0,66·√f'c and the minimums of 9.6.4 read √f'c as is:
 * the text limits only Tth, Tcr and Vc.
 */
import type { ConcurrentSectionDemand } from '../../engine/concurrent-demand';
import type { RegulationEdition } from '../regulation';
import type { StirrupDef } from '../../design-contract/reinforcement';
import { hookAnchorageIsSupported } from './transverse-cage';
import { requiredVsWithConcrete, transverseSpacingLimits } from './transverse-spacing';
import { rebarSpec } from '../../engine/codes/argentina/cirsoc201-rebar';
import { evaluateBeamSection } from '../../engine/codes/argentina/cirsoc201-beam-kernel';
import { shearFy, shearSqrtFc } from '../../engine/codes/argentina/cirsoc201-basis';

export type StirrupDeclaration = StirrupDef & {
  shape?: 'rectangular' | 'unknown';
  closed?: boolean | null;
  secondaryLegs?: number | null;
};

type SectionGeometry = { b: number; h: number; cover: number };

const checkedCage: unique symbol = Symbol();

interface ClosedRectangularCage {
  [checkedCage]: true;
  kind: 'closed-rectangle';
  diameter: number;
  spacing: number;
  primaryLegs: number;
  secondaryLegs: number;
}

type CageRefusal = { kind: 'refusal'; reason: string; missing?: true };

export type CageResolution = ClosedRectangularCage | CageRefusal;

export function resolveCage(section: SectionGeometry, stirrup: StirrupDeclaration | undefined, rectangular = true): CageResolution {
  if (!rectangular) return { kind: 'refusal', reason: 'Requires a rectangular section' };
  if (!stirrup) return { kind: 'refusal', reason: 'No complete member stirrup cage', missing: true };
  const { diameter, spacing, legs } = stirrup;
  if (!(Number.isFinite(diameter) && diameter > 0 && Number.isFinite(spacing) && spacing > 0)) {
    return { kind: 'refusal', reason: 'Invalid stirrup diameter or spacing' };
  }
  if ((stirrup.shape !== undefined && stirrup.shape !== 'rectangular')
      || (stirrup.closed !== undefined && stirrup.closed !== true) || !hookAnchorageIsSupported(diameter)
      || !(Number.isFinite(section.b) && Number.isFinite(section.h) && section.cover >= 0
        && Math.min(section.b, section.h) > Math.max(2 * section.cover, section.cover + 0.008) + diameter / 1000)) {
    return { kind: 'refusal', reason: 'Requires a closed rectangular cage' };
  }
  const secondaryLegs = stirrup.secondaryLegs === undefined ? 2 : stirrup.secondaryLegs;
  if (!Number.isSafeInteger(legs) || legs < 2 || secondaryLegs === null
      || !Number.isSafeInteger(secondaryLegs) || secondaryLegs < 2) {
    return { kind: 'refusal', reason: 'Unknown secondary stirrup legs' };
  }
  return { [checkedCage]: true, kind: 'closed-rectangle', diameter, spacing, primaryLegs: legs, secondaryLegs };
}

export function weakestMemberCages(section: SectionGeometry, stirrups: readonly (StirrupDeclaration | undefined)[], rectangular: boolean): CageResolution[] {
  const cages: ClosedRectangularCage[] = [];
  for (const stirrup of stirrups) {
    const cage = resolveCage(section, stirrup, rectangular);
    if (cage.kind === 'refusal') return [cage];
    cages.push(cage);
  }
  if (cages.length === 0) return [resolveCage(section, undefined, rectangular)];
  const spacing = Math.max(...cages.map(cage => cage.spacing));
  const primaryLegs = Math.min(...cages.map(cage => cage.primaryLegs));
  const secondaryLegs = Math.min(...cages.map(cage => cage.secondaryLegs));
  return [...new Set(cages.map(cage => cage.diameter))].map(diameter => ({
    [checkedCage]: true, kind: 'closed-rectangle', diameter, spacing, primaryLegs, secondaryLegs,
  }));
}

const checkedSecondaryFace: unique symbol = Symbol();

export interface SecondaryShearFace {
  [checkedSecondaryFace]: true;
  kind: 'secondary-face';
  member: SecondaryLongitudinalLayout['kind'];
  b: number;
  h: number;
  d: number;
  stirrupDia: number;
  legs: number;
  spacing: number;
  rhoW: number;
}

export type SecondaryShearResolution = SecondaryShearFace | CageRefusal;

export type SecondaryLongitudinalLayout =
  | { kind: 'column'; diameters: readonly number[]; totalAreaCm2: number }
  | { kind: 'beam-or-wall'; diameters: readonly number[] };

export function columnShearTensionRatio(section: SectionGeometry, totalAreaCm2: number) {
  return totalAreaCm2 * 1e-4 / (3 * section.b * section.h);
}

export function secondaryShearFace(
  section: SectionGeometry, cage: CageResolution, layout: SecondaryLongitudinalLayout | undefined,
): SecondaryShearResolution {
  if (cage.kind === 'refusal') return cage;
  if (!layout || layout.diameters.length === 0 || !layout.diameters.every(d => Number.isFinite(d) && d > 0)) {
    return { kind: 'refusal', reason: 'Unknown longitudinal bar diameter' };
  }
  if (layout.kind === 'column' && !(Number.isFinite(layout.totalAreaCm2) && layout.totalAreaCm2 > 0)) {
    return { kind: 'refusal', reason: 'Unknown longitudinal steel area' };
  }
  const d = section.b - section.cover - cage.diameter / 1000 - Math.max(...layout.diameters) / 2000;
  if (!(d > 0)) return { kind: 'refusal', reason: 'Invalid secondary effective depth' };
  return { [checkedSecondaryFace]: true, kind: 'secondary-face', member: layout.kind, b: section.h, h: section.b, d,
    stirrupDia: cage.diameter, legs: cage.secondaryLegs, spacing: cage.spacing,
    rhoW: layout.kind === 'column' ? columnShearTensionRatio(section, layout.totalAreaCm2) : 0 };
}

export function secondaryShearMinimumThreshold(edition: RegulationEdition, face: Pick<SecondaryShearFace, 'b' | 'd' | 'member'>, fc: number, phiVc: number) {
  return edition === '2005' || face.member === 'column' ? phiVc / 2 : PHI * 0.085 * shearSqrtFc(fc) * face.b * face.d * 1000;
}

export function secondaryShearSpacingShortfall(
  edition: RegulationEdition, face: SecondaryShearFace, cover: number,
  fc: number, Vu: number, phiVc: number,
): string | undefined {
  if (edition !== '2025') return undefined;
  const { requiredLegs, alongMax } = transverseSpacingLimits(edition, {
    VsRequired: requiredVsWithConcrete(Vu, phiVc), bw: face.b, d: face.d, fc, cover, stirrupDiaMm: face.stirrupDia,
  });
  if (face.member !== 'column' && face.legs < requiredLegs) return `${face.legs} stirrup legs provided, ${requiredLegs} required (Table 9.7.6.2.2)`;
  const table = face.member === 'column' ? '10.7.6.5.2' : '9.7.6.2.2';
  return face.spacing > alongMax ? `Stirrup spacing exceeds ${(alongMax * 1000).toFixed(1)} mm (Table ${table})` : undefined;
}

export function combinedTransverseMinimum(edition: RegulationEdition, bw: number, fc: number, fyt: number): number {
  const root = Math.sqrt(fc);
  const coefficient = edition === '2005' ? Math.max(root / 16, 0.33) : Math.max(0.062 * root, 0.35);
  return coefficient * bw / shearFy(fyt);
}

export function torsionTransverseMinimums(edition: RegulationEdition, section: { b: number; h: number; fc: number }, fyt: number) {
  return {
    primary: combinedTransverseMinimum(edition, section.b, section.fc, fyt),
    secondary: combinedTransverseMinimum(edition, section.h, section.fc, fyt),
  };
}

export interface TorsionSectionEvidence {
  evaluatedShear?: { primary: EvaluatedTorsionShear; secondary?: EvaluatedTorsionShear };
  primaryDepthLimit?: number;
}

export interface TorsionInput extends TorsionSectionEvidence {
  b: number; h: number; d: number; dSecondary?: SecondaryShearResolution;
  /** Clear cover to the stirrup, m, and the stirrup's diameter, mm. */
  cover: number; stirrupDiaMm: number;
  fc: number; fy: number; fyt: number;
  demand: ConcurrentSectionDemand;
  edition?: RegulationEdition;
  sectionOnly?: true;
  primarySteelAreaM2?: number;
  /** The stirrups there are: diameter, mm; legs; spacing, m. */
  stirrup?: StirrupDeclaration | CageResolution;
}

type EvaluatedTorsionShear = { phiVc: number; d: number };

export interface TorsionCheck {
  /** φ·Tth, kN·m: below it torsion may be neglected. */
  phiTth: number;
  neglect: boolean;
  primaryDepth: number;
  /** Cross-section limit: demand / capacity under V and T together. */
  sectionRatio: number;
  sectionTorqueCapacity: number;
  /** (Av + 2At)/s needed for shear and torsion together, with its minimum, m²/m. */
  transverseRequired: number;
  /** At/s needed for torsion, m²/m: what one outer leg must carry. */
  AtOverS: number;
  /** What the stirrups give: all legs, and one outer leg, m²/m. */
  transverseProvided: number; outerLegProvided: number;
  /** Longitudinal steel torsion adds, and its minimum, m². */
  Al: number; AlMin: number;
  /** Stirrup spacing limit, m. */
  sMax: number;
  /** The worst of the cross-section, transverse, outer leg and spacing ratios. */
  ratio: number;
  refusal?: string;
}

const PHI = 0.75;

export function torsionShearReserve(Vu: number, phiVc: number, d: number, fyt: number): number {
  return Math.max(0, (Vu - phiVc) / PHI) / (shearFy(fyt) * 1000 * d);
}

export function torsionActivation(section: { b: number; h: number; fc: number }, edition: RegulationEdition, demand: Pick<ConcurrentSectionDemand, 'Nu' | 'Tu'>) {
  const { Nu, Tu } = demand;
  const root = edition === '2005' ? Math.sqrt(section.fc) : shearSqrtFc(section.fc);
  const coefficient = edition === '2005' ? 1 / 12 : 0.083;
  const axialCoefficient = edition === '2005' ? 1 / 3 : 0.33;
  const area = section.b * section.h;
  const axialScale = axialCoefficient * area * root * 1000;
  const axialFactor = Math.sqrt(Math.max(0, 1 + Nu / axialScale));
  const threshold = PHI * coefficient * root * 1000 * area ** 2 / (2 * (section.b + section.h)) * axialFactor;
  const phiTth = Number.isFinite(threshold) ? threshold : 0;
  if (Tu === 0) return { phiTth, neglect: true };
  const refusal = !Number.isFinite(Nu) ? 'Invalid axial force for torsion'
    : !Number.isFinite(Tu) ? 'Invalid torsion demand'
      : !(axialScale > 0 && Number.isFinite(threshold)) ? 'Invalid torsion threshold' : undefined;
  return { phiTth, neglect: !refusal && Tu < phiTth, refusal };
}

export function providedTorsionStirrups(stirrup: StirrupDef) {
  const Ab = (Math.PI * (stirrup.diameter / 1000) ** 2) / 4;
  return { transverseProvided: (stirrup.legs * Ab) / stirrup.spacing, outerLegProvided: Ab / stirrup.spacing };
}

export function checkTorsion2025(input: TorsionInput): TorsionCheck {
  const i = { ...input, fy: shearFy(input.fy), fyt: shearFy(input.fyt) };
  const sq = Math.sqrt(i.fc), sqLim = shearSqrtFc(i.fc);
  const Acp = i.b * i.h;
  const cage = i.stirrup && 'kind' in i.stirrup ? i.stirrup : resolveCage(i, i.stirrup);
  const diameter = cage.kind === 'closed-rectangle' ? cage.diameter : i.stirrupDiaMm;
  const depthCorrection = (i.stirrupDiaMm - diameter) / 1000;
  const d = i.d + depthCorrection;
  const secondaryFace = i.dSecondary;
  const resolvedSecondary = secondaryFace?.kind === 'secondary-face' && secondaryFace[checkedSecondaryFace] && secondaryFace.member === 'column'
    && secondaryFace.b === i.h && secondaryFace.h === i.b && secondaryFace.stirrupDia === diameter
    && (cage.kind !== 'closed-rectangle' || secondaryFace.legs === cage.secondaryLegs && secondaryFace.spacing === cage.spacing)
    ? secondaryFace : undefined;
  const dSecondary = resolvedSecondary?.d ?? 0;
  const inset = 2 * i.cover + diameter / 1000;
  const x1 = i.b - inset, y1 = i.h - inset;
  const Aoh = x1 * y1, ph = 2 * (x1 + y1), Ao = 0.85 * Aoh;
  const edition = i.edition ?? '2025';
  const { phiTth, neglect, refusal: activationRefusal } = torsionActivation(i, edition, i.demand);
  const { Tu, Vu, VuSecondary } = i.demand;
  const missingSecondaryFace = VuSecondary > 0 && !resolvedSecondary;
  const vc = 0.17 * sqLim * 1000; // Vc / (bw·d), kN/m²
  const torsionStress = (Tu * ph) / (1.7 * Aoh * Aoh);
  const limit = (concreteStress: number) => PHI * (concreteStress + 0.66 * sq * 1000);
  const sectionAt = (shearStress: number, stressLimit: number) => {
    const shearRatio = Math.hypot(shearStress, 0) / stressLimit;
    const ratio = Math.hypot(shearStress, torsionStress) / stressLimit;
    const torqueCapacity = shearRatio >= 1 ? 0
      : Tu * Math.sqrt(1 - shearRatio ** 2) / Math.sqrt(Math.max(ratio ** 2 - shearRatio ** 2, 1e-30));
    return { ratio, torqueCapacity };
  };
  const nominal = sectionAt(Math.max(Vu / (i.b * d), VuSecondary === 0 ? 0 : VuSecondary / (i.h * dSecondary)), limit(vc));
  const AtOverS = Tu / (PHI * 2 * Ao * i.fyt * 1000);
  const outerLegProvided = cage.kind === 'closed-rectangle'
    ? providedTorsionStirrups({ ...cage, legs: cage.primaryLegs }).outerLegProvided : 0;
  const minimum = torsionTransverseMinimums(edition, i, input.fyt);
  const face = (width: number, height: number, depth: number, shear: number, legs: number, minimumSteel: number,
    evaluateConcrete: boolean, steelArea = 0) => {
    const needsConcrete = !neglect && !activationRefusal && !missingSecondaryFace && cage.kind === 'closed-rectangle' && evaluateConcrete;
    const concrete = needsConcrete ? evaluateBeamSection({
        edition, fc: i.fc * 1e6, fy: input.fy * 1e6, fyt: input.fyt * 1e6,
        b: width, h: height, d: depth, Ag: Acp, As: steelArea,
        Av: legs * rebarSpec(diameter).area * 1e-4, s: cage.spacing, NuCompression: i.demand.Nu * 1000,
      }) : undefined;
    const reserve = shear === 0 || neglect ? 0 : concrete?.shearValid
      ? torsionShearReserve(shear, PHI * concrete.Vc / 1000, depth, i.fyt) : Infinity;
    const required = Math.max(reserve + 2 * AtOverS, minimumSteel);
    const provided = legs * outerLegProvided;
    return { required, provided, ratio: provided > 0 ? required / provided : Infinity,
      evaluated: needsConcrete ? { phiVc: concrete?.shearValid ? PHI * concrete.Vc / 1000 : NaN, d: depth } : undefined };
  };
  const primary = face(i.b, i.h, d, Vu, cage.kind === 'closed-rectangle' ? cage.primaryLegs : 0, minimum.primary,
    true, i.primarySteelAreaM2);
  const secondary = edition === '2025' || VuSecondary > 0
    ? face(i.h, i.b, dSecondary, VuSecondary, cage.kind === 'closed-rectangle' ? cage.secondaryLegs : 0,
      minimum.secondary, VuSecondary > 0 && !!resolvedSecondary, (resolvedSecondary?.rhoW ?? 0) * i.h * dSecondary)
    : undefined;
  const governing = secondary && (secondary.ratio > primary.ratio
    || (secondary.ratio === primary.ratio && secondary.required > primary.required)) ? secondary : primary;
  const { required: transverseRequired, provided: transverseProvided } = governing;
  const Al = AtOverS * ph * (i.fyt / i.fy);
  const AlMin = Math.max(0, (0.42 * sq * Acp) / i.fy - Math.max(AtOverS, (0.175 * i.b) / i.fyt) * ph * (i.fyt / i.fy));
  const sMax = Math.min(ph / 8, 0.3);
  const evaluatedSectionAt = (width: number, shear: number, evaluated: EvaluatedTorsionShear | undefined) => {
    if (!evaluated) return [];
    const actual = evaluated.phiVc / (PHI * width * evaluated.d);
    if (!Number.isFinite(actual)) return [{ ratio: Infinity, torqueCapacity: 0 }];
    if (actual >= vc) return [];
    return [sectionAt(shear / (width * evaluated.d), limit(actual))];
  };
  const evaluatedSections = neglect || missingSecondaryFace ? [] : [
    ...evaluatedSectionAt(i.b, Vu, i.evaluatedShear?.primary ?? primary.evaluated),
    ...(VuSecondary > 0 ? evaluatedSectionAt(i.h, VuSecondary, i.evaluatedShear?.secondary ?? secondary?.evaluated) : []),
  ];
  const sectionRatio = Math.max(nominal.ratio, ...evaluatedSections.map(result => result.ratio));
  const sectionTorqueCapacity = Math.min(nominal.torqueCapacity, ...evaluatedSections.map(result => result.torqueCapacity));
  const concreteRefusal = nominal.ratio <= 1 + 1e-6 && evaluatedSections.some(result => result.ratio > 1);
  const invalidGeometry = ![d, x1, y1].every(v => Number.isFinite(v) && v > 0)
    || (VuSecondary !== 0 && !(Number.isFinite(dSecondary) && dSecondary > 0));
  const sectionRefusal = Vu !== 0 && i.primaryDepthLimit !== undefined && d > i.primaryDepthLimit + depthCorrection
    ? 'diag.rcTorsionDepth' : concreteRefusal ? 'diag.rcTorsionConcrete' : undefined;
  const cageRefusal = cage.kind === 'refusal' && (i.stirrup || !i.sectionOnly && !i.evaluatedShear) ? cage.reason : undefined;
  const refusal = activationRefusal ?? cageRefusal ?? (missingSecondaryFace
    ? (secondaryFace?.kind === 'refusal' ? secondaryFace.reason : 'diag.rcTorsionSecondaryFace')
    : invalidGeometry ? 'Invalid stirrup cage geometry' : sectionRefusal);
  const ratios = neglect ? [0] : [
    sectionRatio,
    governing.ratio,
    outerLegProvided > 0 ? AtOverS / outerLegProvided : Number.POSITIVE_INFINITY,
    cage.kind === 'closed-rectangle' ? cage.spacing / sMax : Number.POSITIVE_INFINITY,
  ];
  const ratio = Math.max(...ratios);
  return { phiTth, neglect, primaryDepth: d, sectionRatio, sectionTorqueCapacity, transverseRequired, AtOverS, transverseProvided, outerLegProvided, Al, AlMin, sMax,
    ratio: (!neglect && refusal !== undefined) || Number.isNaN(ratio) ? Infinity : ratio,
    ...(!neglect && refusal ? { refusal } : {}) };
}
