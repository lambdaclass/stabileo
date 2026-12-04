/**
 * «Adopt the proposals»: each group in scope takes the lightest profile of its family that passes
 * the analysis on hand, the model is solved again (a new profile moves the forces of an
 * indeterminate structure), and the sheet is read again. From the second round on only the groups
 * that fail move, and only heavier, so a lighter profile that the new forces overload is corrected
 * rather than lightened again. It runs until every group in scope passes, nothing more can be
 * changed, or the rounds run out. Every change is reported with its round. The whole run is one
 * undo step. «Correct the failing ones» is the same run with only the failing groups in scope.
 */
import { modelStore } from '../store/model.svelte';
import { writeProfile } from '../store/steel-optimise.svelte';
import type { ProfileFamily, SteelProfile } from '../data/steel-profiles';
import { checkerFor, type ProposalCriteria } from './checkers';
import { worstFirst } from './proposals';
import { buildSheet, type SheetGroup, type SteelSheet } from './sheet';
import type { SteelSheetCode } from './codes';

export interface FixChange {
  round: number;
  groupKey: string;
  elementIds: number[];
  from: string;
  to: string;
  /** The steel the change adds (negative: saves), kg over the group's members. */
  deltaKg: number;
}

export type FixStop = 'verified' | 'noCandidate' | 'maxRounds' | 'solveFailed' | 'nothingChecked';

export interface FixRun {
  changes: FixChange[];
  rounds: number;
  stopped: FixStop;
  /** The sheet after the last solve. */
  sheet: SteelSheet;
  /** Groups still failing that no profile of their family makes pass. */
  stuck: string[];
}

export const MAX_FIX_ROUNDS = 5;

const lengthOf = (id: number): number => {
  const e = modelStore.elements.get(id);
  const a = e && modelStore.nodes.get(e.nodeI), b = e && modelStore.nodes.get(e.nodeJ);
  return a && b ? Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0)) : 0;
};

type Pick = { g: SheetGroup; to: SteelProfile | null };

/** Each failing group's lightest passing profile, read against the analysis on hand. */
/** The members a run may change: a group is in it when one of its members is (a written profile can rename the group). */
type Scope = ReadonlySet<number> | undefined;
const inScope = (g: SheetGroup, scope: Scope) => !scope || g.elementIds.some((id) => scope.has(id));

const picksOf = (code: SteelSheetCode, sheet: SteelSheet, stuck: ReadonlySet<string>, scope?: Scope, criteria?: ProposalCriteria): Pick[] =>
  sheet.groups.filter((g) => g.verdict === 'fail' && g.profile && !stuck.has(g.key) && inScope(g, scope))
    .map((g) => ({ g, to: checkerFor(code).lightest(g.elementIds, g.profile!.family as ProfileFamily, worstFirst(g), criteria) }));

const failingIn = (sheet: SteelSheet, scope?: Scope) => sheet.groups.some((g) => g.verdict === 'fail' && inScope(g, scope));

/** What re-analyses the model as the Calculate button does, and says whether it could. */
export type Solve = () => Promise<boolean>;

/** Correct the failing groups, round after round. */
export async function fixFailing(code: SteelSheetCode, solve: Solve, maxRounds = MAX_FIX_ROUNDS, criteria?: ProposalCriteria): Promise<FixRun> {
  const first = buildSheet(code);
  if (first.counts.ok + first.counts.fail === 0) return { changes: [], rounds: 0, stopped: 'nothingChecked', sheet: first, stuck: [] };
  if (first.counts.fail === 0) return { changes: [], rounds: 0, stopped: 'verified', sheet: first, stuck: [] };
  // The first picks are read before the edit opens: opening it retires the results they read.
  const picks = picksOf(code, first, new Set(), undefined, criteria);
  return rounds(code, solve, maxRounds, first, picks, undefined, criteria);
}

/**
 * Give each group in `proposals` the profile it was proposed (`to`, the lightest of its family that
 * passed when the proposal was read; null: not read yet, so it is found here), then correct what
 * fails, round after round.
 */
export async function adoptProposals(code: SteelSheetCode, solve: Solve, proposals: ReadonlyMap<string, SteelProfile | null>, maxRounds = MAX_FIX_ROUNDS, criteria?: ProposalCriteria): Promise<FixRun> {
  const first = buildSheet(code);
  // Read before the edit opens: opening it retires the results the search reads.
  const picks: Pick[] = first.groups.filter((g) => g.profile && proposals.has(g.key))
    .map((g) => ({ g, to: proposals.get(g.key) ?? checkerFor(code).lightest(g.elementIds, g.profile!.family as ProfileFamily, worstFirst(g), criteria) }));
  const unresolved = picks.filter((p) => !p.to);
  if (unresolved.length === picks.length) return { changes: [], rounds: 0, stopped: 'noCandidate', sheet: first, stuck: unresolved.map((p) => p.g.key) };
  const scope = new Set(picks.flatMap((p) => p.g.elementIds));
  if (picks.every((p) => !p.to || p.to.name === p.g.profile!.name)) return { changes: [], rounds: 0, stopped: failingIn(first, scope) ? 'noCandidate' : 'verified', sheet: first, stuck: [] };
  return rounds(code, solve, maxRounds, first, picks, scope, criteria);
}

/**
 * The rounds. The first round's profiles open one undo step and every later round's are folded into
 * it (`amendLastStep`), so the whole run is undone at once although the solves between rounds are
 * the Calculate button's, which are asynchronous.
 */
async function rounds(code: SteelSheetCode, solve: Solve, maxRounds: number, first: SteelSheet, firstPicks: Pick[], scope?: Scope, criteria?: ProposalCriteria): Promise<FixRun> {
  const changes: FixChange[] = [];
  let sheet = first;
  const stuck = new Set<string>();
  let opened = false;
  const edit = (fn: () => void) => { if (opened) modelStore.amendLastStep(fn); else { modelStore.batch(fn); opened = true; } };
  for (let round = 1; round <= maxRounds; round++) {
    const picks = round === 1 ? firstPicks : picksOf(code, sheet, stuck, scope, criteria);
    if (picks.length === 0) {
      return { changes, rounds: round - 1, stopped: failingIn(sheet, scope) ? 'noCandidate' : 'verified', sheet, stuck: [...stuck] };
    }
    for (const p of picks) if (!p.to || (p.to.name === p.g.profile!.name && p.g.verdict === 'fail')) stuck.add(p.g.key);
    const moves = picks.filter((p) => p.to && p.to.name !== p.g.profile!.name);
    if (moves.length === 0) return { changes, rounds: round - 1, stopped: failingIn(sheet, scope) ? 'noCandidate' : 'verified', sheet, stuck: [...stuck] };
    edit(() => {
      for (const { g, to } of moves) {
        writeProfile(g.sectionId, g.elementIds, to!, !g.name);
        const length = g.elementIds.reduce((s, id) => s + lengthOf(id), 0);
        changes.push({ round, groupKey: g.key, elementIds: g.elementIds, from: g.profile!.name, to: to!.name, deltaKg: (to!.weight - g.profile!.weight) * length });
      }
    });
    if (!(await solve())) return { changes, rounds: round, stopped: 'solveFailed', sheet, stuck: [...stuck] };
    sheet = buildSheet(code);
  }
  const left = sheet.groups.some((g) => g.verdict === 'fail' && g.profile && !stuck.has(g.key) && inScope(g, scope));
  return { changes, rounds: maxRounds, stopped: left ? 'maxRounds' : failingIn(sheet, scope) ? 'noCandidate' : 'verified', sheet, stuck: [...stuck] };
}
