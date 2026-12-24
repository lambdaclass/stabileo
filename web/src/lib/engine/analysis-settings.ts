/**
 * The project's analysis rules, one field on the model (`analysis`), carried by the snapshot,
 * undo, the `.ded` and the model code.
 *
 *   selfWeight         the self-weight as a load inside a case: which case, which global
 *                      direction, a factor (−1 along Z is gravity) and the members it covers
 *                      (a list, a group, or every member and shell). Absent means the older
 *                      rule the app ran on, self-weight in every dead-load case, which a PRO
 *                      project is migrated off when it opens.
 *   combinationMethod  with one-way members or lifting supports, a combination is either
 *                      solved on its own factored loads ('solveEach', the default) or summed
 *                      from its cases, each solved with its own active set ('superpose').
 *   perCombination     each combination solved linearly, or with P-Delta on its own factored
 *                      loads.
 *   referenceCases     with P-Delta per combination, the cases (a pretension) whose second-order
 *                      state every other case is solved on, as the increment from it: a cable
 *                      roof or a tensegrity has no stiffness under a case on its own until its
 *                      cables are taut.
 */
import { isCompositeCase } from './loads/combination-cases';

export type GlobalAxis = 'X' | 'Y' | 'Z';

export interface SelfWeightLoad {
  caseId: number;
  direction: GlobalAxis;
  /** Multiplies ρ·A (and ρ·t over a shell) along +direction. Gravity is −1 along Z. */
  factor: number;
  /** Members it covers. Neither this nor `groupId`: every member and shell, but those of `exceptGroupId`. */
  elements?: number[];
  groupId?: number;
  exceptGroupId?: number;
}

export type CombinationMethod = 'solveEach' | 'superpose';
export type PerCombination = 'linear' | 'pdelta';

export interface AnalysisSettings {
  selfWeight?: SelfWeightLoad[];
  standaloneSelfWeight?: 'gravity';
  combinationMethod?: CombinationMethod;
  perCombination?: PerCombination;
  referenceCases?: number[];
  /**
   * `none`: members deform in bending only, whatever shear areas their sections carry. Absent:
   * each section says (`Section.shearAreas`).
   */
  shearDeformation?: 'none';
  /**
   * A factor on the torsion constant J of the concrete beams that set none of their own: the
   * torsional stiffness they keep once cracked (CIRSOC 201-2025 22.7.3.2, R22.7.3). A beam
   * framed into a slab then sheds its compatibility torsion to the slab in the analysis, and the
   * beam and the slab are both designed for the redistributed forces. Absent: J as the section has it.
   */
  beamTorsion?: number;
  /**
   * Elements each straight member is cut into for the analyses that look for modes: modal,
   * buckling, spectral, time history and harmonic. Absent: `EIGEN_DIVISIONS_RECOMMENDED`.
   */
  eigenDivisions?: EigenDivisions;
}

export const EIGEN_DIVISION_CHOICES = [1, 2, 4, 8] as const;
export type EigenDivisions = (typeof EIGEN_DIVISION_CHOICES)[number];
export const EIGEN_DIVISIONS_RECOMMENDED: EigenDivisions = 4;

export function eigenDivisionsOf(a: AnalysisSettings | undefined): EigenDivisions {
  const n = a?.eigenDivisions;
  return n !== undefined && (EIGEN_DIVISION_CHOICES as readonly number[]).includes(n) ? n : EIGEN_DIVISIONS_RECOMMENDED;
}

/** The self-weight rule a gravity case gets when none is written: the whole model, downward. */
export const GRAVITY_SELF_WEIGHT = { direction: 'Z' as const, factor: -1 };

/** The same case, direction and reach: two such rules would count the same weight twice. */
export function sameSelfWeightRule(a: SelfWeightLoad, b: SelfWeightLoad): boolean {
  const reach = (r: SelfWeightLoad) => (r.groupId !== undefined ? `g${r.groupId}`
    : r.elements ? `e${[...new Set(r.elements)].sort((x, y) => x - y).join(',')}` : r.exceptGroupId !== undefined ? `x${r.exceptGroupId}` : 'all');
  return a.caseId === b.caseId && a.direction === b.direction && reach(a) === reach(b);
}

/**
 * The rules with rule `i` changed by `patch` (the load tables' case, direction or factor). A
 * change that makes it the same as another rule makes the two one, in the other's place and with
 * the edited rule's factor, as the Add load card replaces one: never the weight counted twice.
 */
export function editSelfWeightRule(rules: readonly SelfWeightLoad[], i: number, patch: Partial<SelfWeightLoad>): { rules: SelfWeightLoad[]; merged: boolean } {
  const edited = { ...rules[i]!, ...patch };
  const same = rules.findIndex((r, k) => k !== i && sameSelfWeightRule(r, edited));
  if (same < 0) return { rules: rules.map((r, k) => (k === i ? edited : r)), merged: false };
  return { rules: rules.flatMap((r, k) => (k === i ? [] : k === same ? [edited] : [r])), merged: true };
}

/** Whether settings say anything; an empty object is stored as absent. */
export function isEmptyAnalysis(a: AnalysisSettings | undefined): boolean {
  return !a || ((a.selfWeight === undefined) && a.standaloneSelfWeight === undefined && a.combinationMethod === undefined && a.perCombination === undefined && a.referenceCases === undefined && a.shearDeformation === undefined && a.beamTorsion === undefined && a.eigenDivisions === undefined);
}

export interface SelfWeightPlan {
  selfWeight: SelfWeightLoad[];
  /** The dead-load case the weight goes into; `null` when a new one has to be made. */
  caseId: number | null;
  /** How many dead-load cases the older rule would have put it in. */
  deadCases: number;
}

/**
 * The rule a project without one is given: self-weight in its first dead-load case, on the whole
 * model, downward, when the project had self-weight on. With no dead-load case, `caseId` is null
 * and the caller makes one.
 */
export function planSelfWeight(loadCases: ReadonlyArray<{ id: number; type?: string; includes?: ReadonlyArray<unknown> }>, includeSelfWeight: boolean): SelfWeightPlan {
  // A composite case typed D is not a dead-load case (`combination-cases.ts` `isCompositeCase`).
  const dead = loadCases.filter((c) => c.type === 'D' && !isCompositeCase(c));
  if (!includeSelfWeight) return { selfWeight: [], caseId: dead[0]?.id ?? null, deadCases: dead.length };
  const first = dead[0];
  return first
    ? { selfWeight: [{ caseId: first.id, ...GRAVITY_SELF_WEIGHT }], caseId: first.id, deadCases: dead.length }
    : { selfWeight: [], caseId: null, deadCases: 0 };
}
