/**
 * «Correct the failing ones»: each failing group takes the lightest profile of its family that
 * passes the analysis on hand, the model is solved again (a new profile moves the forces of an
 * indeterminate structure), and the sheet is read again, round after round, until every group
 * passes, nothing more can be changed, or the rounds run out. Every change is reported with its
 * round, so the user sees the run converge rather than its end alone. The whole run is one undo step.
 */
import { modelStore } from '../store/model.svelte';
import { writeProfile } from '../store/steel-optimise.svelte';
import type { ProfileFamily, SteelProfile } from '../data/steel-profiles';
import { checkerFor } from './checkers';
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

/** Run the rounds. `solve` re-analyses the model as the Calculate button does and says whether it could. */
type Pick = { g: SheetGroup; to: SteelProfile | null };

/** Each failing group's lightest passing profile, read against the analysis on hand. */
const picksOf = (code: SteelSheetCode, sheet: SteelSheet, stuck: ReadonlySet<string>): Pick[] =>
  sheet.groups.filter((g) => g.verdict === 'fail' && g.profile && !stuck.has(g.key))
    .map((g) => ({ g, to: checkerFor(code).lightest(g.elementIds, g.profile!.family as ProfileFamily) }));

/** Run the rounds. `solve` re-analyses the model as the Calculate button does and says whether it could. */
export function fixFailing(code: SteelSheetCode, solve: () => boolean, maxRounds = MAX_FIX_ROUNDS): FixRun {
  const first = buildSheet(code);
  if (first.counts.ok + first.counts.fail === 0) return { changes: [], rounds: 0, stopped: 'nothingChecked', sheet: first, stuck: [] };
  if (first.counts.fail === 0) return { changes: [], rounds: 0, stopped: 'verified', sheet: first, stuck: [] };
  // The first picks are read before the edit opens: opening it retires the results they read.
  const picks = picksOf(code, first, new Set());
  let run: FixRun | undefined;
  modelStore.batch(() => { run = rounds(code, solve, maxRounds, first, picks); });
  return run!;
}

function rounds(code: SteelSheetCode, solve: () => boolean, maxRounds: number, first: SteelSheet, firstPicks: Pick[]): FixRun {
  const changes: FixChange[] = [];
  let sheet = first;
  const stuck = new Set<string>();
  for (let round = 1; round <= maxRounds; round++) {
    const picks = round === 1 ? firstPicks : picksOf(code, sheet, stuck);
    if (picks.length === 0) {
      return { changes, rounds: round - 1, stopped: sheet.counts.fail === 0 ? 'verified' : 'noCandidate', sheet, stuck: [...stuck] };
    }
    for (const p of picks) if (!p.to || p.to.name === p.g.profile!.name) stuck.add(p.g.key);
    const moves = picks.filter((p) => p.to && p.to.name !== p.g.profile!.name);
    if (moves.length === 0) return { changes, rounds: round - 1, stopped: 'noCandidate', sheet, stuck: [...stuck] };
    for (const { g, to } of moves) {
      writeProfile(g.sectionId, g.elementIds, to!, !g.name);
      const length = g.elementIds.reduce((s, id) => s + lengthOf(id), 0);
      changes.push({ round, groupKey: g.key, elementIds: g.elementIds, from: g.profile!.name, to: to!.name, deltaKg: (to!.weight - g.profile!.weight) * length });
    }
    if (!solve()) return { changes, rounds: round, stopped: 'solveFailed', sheet, stuck: [...stuck] };
    sheet = buildSheet(code);
  }
  const left = sheet.groups.some((g) => g.verdict === 'fail' && g.profile && !stuck.has(g.key));
  return { changes, rounds: maxRounds, stopped: left ? 'maxRounds' : sheet.counts.fail === 0 ? 'verified' : 'noCandidate', sheet, stuck: [...stuck] };
}
