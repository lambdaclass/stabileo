/**
 * The evidence a joint's analysis gives before its numbers are taken as results, in two states:
 * verified, or a diagnostic. Verified asks for all of these:
 * - the forces on the connection as a whole balance, the moments to the order of the turn when
 *   the plates follow their deflection;
 * - every step was accepted with its out-of-balance force under the tolerance;
 * - the analysis carried the whole of the forces;
 * - the joint's utilization does not depend on the mesh: on the mesh in use and three finer ones
 *   it is verified by the grid convergence index (its order corroborated by the fourth mesh),
 *   bounded within the limit, or the same on every mesh; and on the mesh in use it lies within
 *   the limit of the value the study extrapolates to.
 *
 * The mesh study starts from the mesh the engineer chose and refines it three times by 1.5 (less
 * when that would pass the engine's finest factor), the rings round the bolt holes refined too, so
 * the meshes are systematic. The quantity on the mesh in use is then judged against the value the
 * study extrapolates to. Each quantity is read apart: a stiffness or a bolt's force can converge
 * where a peak strain at the toe of a weld, a singularity, never does.
 */
import { gridConvergenceFe } from '../connection/fe/kernel';
import type { FeCaseResult, FeCheck, FeGridConvergence, FeGridVerdict, FeJointInput } from '../connection/fe/types';

const STEP = 1.5;
const FINEST_FACTOR = 0.25;
/** The index on the finest mesh up to which a quantity is taken as converged, and the error of the mesh in use against the extrapolated value. */
export const GCI_LIMIT = 0.03;
const GMNA_TURN = 0.05;

/** The mesh factor of each mesh of the study, the one in use first and each next one finer, refined by 1.5 or by what keeps the finest at the engine's 0.25. */
export function meshFactors(input: FeJointInput): number[] {
  const base = input.options?.meshFactor ?? 1;
  const step = Math.min(STEP, Math.cbrt(base / FINEST_FACTOR));
  return [0, 1, 2, 3].map((k) => base / step ** k);
}

/** The three finer analyses of one combination of the joint, the mesh in use being the first of the study. */
export function meshStudyInputs(input: FeJointInput, caseId: string): FeJointInput[] {
  const cases = input.cases.filter((c) => c.id === caseId);
  return meshFactors(input).slice(1).map((meshFactor) => ({ ...input, cases, options: { ...input.options, meshFactor } }));
}

/** (area of the plates / their elements)^½, m. */
export function meshSize(result: FeCaseResult): number {
  let area = 0, count = 0;
  for (const p of result.analysis.plates) {
    for (const q of p.quads) {
      const [a, b, c, d] = q.map((n) => p.nodes[n]!);
      const u = [c![0] - a![0], c![1] - a![1], c![2] - a![2]], v = [d![0] - b![0], d![1] - b![1], d![2] - b![2]];
      area += 0.5 * Math.hypot(u[1]! * v[2]! - u[2]! * v[1]!, u[2]! * v[0]! - u[0]! * v[2]!, u[0]! * v[1]! - u[1]! * v[0]!);
      count++;
    }
  }
  return count ? Math.sqrt(area / count) : NaN;
}

export type QuantityKey = 'utilization' | 'limit' | 'turn' | 'plates' | 'platePeak' | 'bolts' | 'welds' | 'bearing' | 'anchors' | 'concrete';

const GROUP: Partial<Record<QuantityKey, FeCheck['kind'][]>> = {
  plates: ['plateStrain'],
  bolts: ['boltTension', 'boltShear', 'boltTensionWithShear', 'slip'],
  welds: ['weldStrain', 'weldStress', 'weldNormal'],
  bearing: ['bearing', 'boltTearOut'],
  anchors: ['anchorFriction', 'anchorBreakout', 'anchorPullout', 'anchorSideBlowout', 'anchorShearBreakout', 'anchorPryout', 'anchorInteraction'],
  concrete: ['concreteCrushing'],
};

/** A quantity of one analysis, or null where it has none (no bolts, no limit looked for). */
export function quantityOf(result: FeCaseResult, key: QuantityKey): number | null {
  if (key === 'utilization') return result.utilization;
  if (key === 'limit') return result.limit?.reached && !result.limit.lost ? result.limit.factor : null;
  if (key === 'platePeak') {
    const peak = Math.max(0, ...result.analysis.plates.map((p) => p.maxPlasticStrain));
    return peak > 0 ? peak : null;
  }
  if (key === 'turn') {
    const turn = Math.max(0, ...result.analysis.ends.map((e) => Math.hypot(...e.rotation)));
    return turn > 0 ? turn : null;
  }
  const kinds = GROUP[key]!;
  const ratios = result.checks.filter((c) => c.decides && kinds.includes(c.kind)).map((c) => c.ratio);
  return ratios.length ? Math.max(...ratios) : null;
}

export const QUANTITIES: QuantityKey[] = ['utilization', 'limit', 'turn', 'plates', 'platePeak', 'bolts', 'welds', 'bearing', 'anchors', 'concrete'];

export interface QuantityStudy {
  key: QuantityKey;
  /** Size and value on each mesh, the one in use first. */
  grids: { size: number; value: number }[];
  study: FeGridConvergence | null;
  /** |value in use − extrapolated| / |extrapolated|, or the spread of a bounded quantity: the error of the mesh in use. */
  inUseError: number | null;
  /** Why there is no study: a mesh the quantity is missing on, or the engine refused it. */
  missing?: string;
}

/** Each quantity on every mesh, the one in use first, its convergence and the error of the mesh in use. */
export function studyQuantities(results: FeCaseResult[]): QuantityStudy[] {
  const sizes = results.map(meshSize);
  return QUANTITIES.flatMap((key): QuantityStudy[] => {
    const values = results.map((r) => quantityOf(r, key));
    if (values.every((v) => v === null)) return [];
    const grids = values.flatMap((v, i) => (v === null || !Number.isFinite(v) || !Number.isFinite(sizes[i]!) ? [] : [{ size: sizes[i]!, value: v }]));
    const inUse = values[0];
    const sorted = [...grids].sort((a, b) => a.size - b.size);
    const distinct = sorted.filter((g, i) => i === 0 || g.size > sorted[i - 1]!.size * (1 + 1e-6));
    if (distinct.length < 3 || inUse === null || inUse === undefined) return [{ key, grids, study: null, inUseError: null, missing: 'meshes' }];
    try {
      const study = gridConvergenceFe({ grids: distinct, limit: GCI_LIMIT });
      const inUseError = study.verdict === 'insensitive' ? 0
        : study.verdict === 'bounded' ? study.spread
        : study.extrapolated !== null && study.extrapolated !== 0 ? Math.abs(inUse - study.extrapolated) / Math.abs(study.extrapolated) : null;
      return [{ key, grids, study, inUseError }];
    } catch (e) {
      return [{ key, grids, study: null, inUseError: null, missing: e instanceof Error ? e.message : String(e) }];
    }
  });
}

export const SETTLED: FeGridVerdict[] = ['verified', 'bounded', 'insensitive'];

/** Whether every member of a joint is in its analysis: none without a section it can build, none of those `left` with nothing joining them. */
export const isWhole = (study: { members: readonly { section?: unknown }[] }, left: readonly number[]): boolean => !left.length && study.members.every((m) => !!m.section);

export type Concern = 'balance' | 'residual' | 'short' | 'mesh' | 'meshNotStudied' | 'turn' | 'leftOut';

export interface Evidence {
  state: 'verified' | 'diagnostic';
  concerns: Concern[];
  balance: { force: number; moment: number; turn: number; passes: boolean } | null;
  residual: { largest: number; tolerance: number } | null;
}

/** Whether a joint's result is verified, and why not. `mesh` is the study of its utilization, when one was run; `whole` is false when the analysis leaves a member of the joint out. */
export function evidenceOf(result: FeCaseResult, tolerance: number, geometric: boolean, mesh: QuantityStudy | null, whole = true): Evidence {
  const concerns: Concern[] = [];
  if (!whole) concerns.push('leftOut');
  const b = result.analysis.balance;
  if (!b?.passes) concerns.push('balance');
  const residuals = result.analysis.steps.map((s) => s.residual).filter((r): r is number => typeof r === 'number');
  const largest = residuals.length ? Math.max(...residuals) : NaN;
  if (!(largest <= tolerance)) concerns.push('residual');
  if (result.analysis.loadFactor < 1 - 1e-9) concerns.push('short');
  if (geometric && b && b.turn > GMNA_TURN) concerns.push('turn');
  if (!mesh) concerns.push('meshNotStudied');
  else if (!mesh.study || !SETTLED.includes(mesh.study.verdict) || !(mesh.inUseError !== null && mesh.inUseError <= GCI_LIMIT)) concerns.push('mesh');
  return {
    state: concerns.length ? 'diagnostic' : 'verified',
    concerns,
    balance: b ? { force: b.forceError, moment: b.momentError, turn: b.turn, passes: b.passes } : null,
    residual: residuals.length ? { largest, tolerance } : null,
  };
}
