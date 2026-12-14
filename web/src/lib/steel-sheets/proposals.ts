/**
 * What the sheet proposes for each design group: the lightest profile of its family under which no
 * member fails against the analysis on hand (within the project's target ratio and depth limit),
 * with the ratio it would have and the steel it adds or saves. A group already in that profile is kept; one that no profile of the family makes pass has
 * no proposal and says so.
 */
import type { ProfileFamily, SteelProfile } from '../data/steel-profiles';
import { modelStore } from '../store/model.svelte';
import { checkerFor, drain, type MemberVerdict, type ProposalCriteria, type SheetMember } from './checkers';
import type { SheetGroup } from './sheet';
import type { SteelSheetCode } from './codes';

export type Proposal =
  | { kind: 'keep'; profile: SteelProfile }
  | { kind: 'change'; profile: SteelProfile; ratio: number | null; verdict: MemberVerdict; deltaKg: number }
  | { kind: 'none' };

const lengthOf = (id: number): number => {
  const e = modelStore.elements.get(id);
  const a = e && modelStore.nodes.get(e.nodeI), b = e && modelStore.nodes.get(e.nodeJ);
  return a && b ? Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) : 0;
};

/** A member with a limit state its own data left unevaluated (an end connection, an angle's E.5 data). */
export const unevaluated = (m: Pick<SheetMember, 'rows'>): boolean => m.rows.some((r) => r.status === 'unsupported' || r.status === 'notVerified');

/**
 * A group with a limit state not evaluated is never made lighter: the profile it has is the one that
 * check was never run against. A hold on the whole model (first-order moments) is not one: it reads
 * every profile alike.
 */
export const floorOf = (g: Pick<SheetGroup, 'members' | 'profile'>): ProposalCriteria =>
  g.profile && g.members.some(unevaluated) ? { minWeight: g.profile.weight } : {};

/** The group's members by their current ratio, highest first. */
export const worstFirst = (g: Pick<SheetGroup, 'members'>): number[] =>
  [...g.members].sort((a, b) => (b.ratio ?? -1) - (a.ratio ?? -1)).map((m) => m.elementId);

/** The group's proposal, or null when the group has no catalogue profile to change or was not checked. */
export function proposalFor(code: SteelSheetCode, g: SheetGroup, criteria?: ProposalCriteria): Proposal | null {
  return drain(proposalSteps(code, g, criteria));
}

/** The same, a step at a time (`SheetChecker.search`). */
export function* proposalSteps(code: SteelSheetCode, g: SheetGroup, criteria?: ProposalCriteria): Generator<void, Proposal | null> {
  if (!g.profile || g.verdict === 'skipped') return null;
  const checker = checkerFor(code);
  const found = yield* checker.search(g.elementIds, g.profile.family as ProfileFamily, worstFirst(g), { ...criteria, ...floorOf(g) });
  if (!found) return { kind: 'none' };
  const { profile: to, trial } = found;
  if (to.name === g.profile.name) return { kind: 'keep', profile: to };
  const length = g.elementIds.reduce((s, id) => s + lengthOf(id), 0);
  return { kind: 'change', profile: to, ratio: trial.ratio, verdict: trial.verdict, deltaKg: (to.weight - g.profile.weight) * length };
}
