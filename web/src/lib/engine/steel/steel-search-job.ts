/**
 * One sizing search, as a pool worker runs it (`solver-worker.ts`): plain data in, the result out.
 * The members' demands are built here from the data (`member-inputs.ts`), by their own producers.
 */
import { lightestPassing, verdictFor, type CandidateVerdict, type OptimiseCriteria, type OptimiseResult } from './profile-optimise';
import { candidateSection } from './candidate-section';
import { membersFrom, type MemberInputs } from './member-inputs';
import type { ProfileFamily, SteelProfile } from '../../data/steel-profiles';

export type SteelSearchJob = {
  inputs: MemberInputs;
  material: { fy?: number; e?: number; fu?: number };
  /** The section's rotation, which each candidate is resolved at. */
  rotation: number;
  criteria: Omit<OptimiseCriteria, 'sectionOf'>;
} & (
  | { kind: 'search'; family: ProfileFamily }
  | { kind: 'verdict'; profile: SteelProfile; screen: boolean }
);

/** Null when the group has no member the checks can read. */
export function runSteelSearch(job: SteelSearchJob): OptimiseResult | CandidateVerdict | null {
  const { members } = membersFrom(job.inputs);
  if (!members.length) return null;
  const criteria: OptimiseCriteria = { ...job.criteria, sectionOf: (p) => candidateSection(p, job.rotation) as never };
  return job.kind === 'search'
    ? lightestPassing(job.family, members, job.material, criteria)
    : verdictFor(job.profile, members, job.material, criteria, job.screen);
}
