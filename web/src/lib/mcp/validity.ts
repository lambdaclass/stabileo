/** Whether a static result is an equilibrium of the model, read once here and carried by every tool that reports, compares or keeps it. */
import type { AnalysisResults3D } from '../engine/types-3d';

export type Validity =
  | { valid: true }
  | { valid: false; reason: string; members?: number[]; supports?: number[] };

export function validityOf(r: AnalysisResults3D): Validity {
  const nl = r.nonlinear;
  if (!nl) return { valid: true };
  if (!nl.converged || nl.cablesConverged === false) {
    return { valid: false, reason: `the tension-only or compression-only iteration did not converge in ${nl.iterations} iterations: these are its last iteration's numbers, not an equilibrium of the model`, ...(nl.oscillating?.length ? { members: nl.oscillating.slice(0, 40) } : {}) };
  }
  const sv = nl.signViolations;
  if (sv && (sv.members.length || sv.supports.length)) {
    return { valid: false, reason: 'this combination adds cases whose one-way members or lifting supports settled differently: the sum leaves some of them with the sign they cannot take, so it is not an equilibrium of the model', members: sv.members.slice(0, 40), supports: sv.supports.slice(0, 40) };
  }
  return { valid: true };
}

/** The fields every answer about one result carries for its validity. */
export function validityFields(v: Validity): { valid: boolean; warning?: string; affected_members?: number[]; affected_supports?: number[] } {
  return v.valid ? { valid: true } : { valid: false, warning: v.reason, ...(v.members ? { affected_members: v.members } : {}), ...(v.supports ? { affected_supports: v.supports } : {}) };
}
