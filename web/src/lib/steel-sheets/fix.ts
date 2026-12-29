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
import { checkerFor, drain, fits, targetOf, trialOn, type CheckProgress, type ProposalCriteria } from './checkers';
import { familyByWeight } from '../engine/steel/profile-optimise';
import type { UnifyPlan } from './unify';
import { floorOf, worstFirst } from './proposals';
import { buildSheetSteps, kgPerMetre, type SheetGroup, type SteelSheet } from './sheet';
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

export type FixStage = 'solving' | 'checking' | 'searching';

/**
 * How a run tells what it is doing and lets the page draw: `at` names the stage (and may throw to
 * stop the run), `run` drives a piece of work to its end a slice at a time, reporting its progress.
 */
export interface Pace {
  at(stage: FixStage, round: number): Promise<void>;
  run<T>(it: Generator<CheckProgress | void, T>): Promise<T>;
}

/** No pacing: every piece of work runs to its end at once. */
export const STRAIGHT: Pace = { at: async () => {}, run: async (it) => drain(it) };

/** The members a run may change: a group is in it when one of its members is (a written profile can rename the group). */
type Scope = ReadonlySet<number> | undefined;
const inScope = (g: SheetGroup, scope: Scope) => !scope || g.elementIds.some((id) => scope.has(id));

/** Each group's lightest passing profile of its family, read against the analysis on hand; `given` where it is already known. */
function* lightestSteps(code: SteelSheetCode, groups: readonly SheetGroup[], criteria?: ProposalCriteria, given?: ReadonlyMap<string, SteelProfile | null>): Generator<CheckProgress | void, Pick[]> {
  const out: Pick[] = [];
  for (const [i, g] of groups.entries()) {
    yield { done: i, total: groups.length };
    const known = given?.get(g.key);
    const found = known ? null : yield* checkerFor(code).search(g.elementIds, g.profile!.family as ProfileFamily, worstFirst(g), { ...criteria, ...floorOf(g) });
    out.push({ g, to: known ?? found?.profile ?? null });
  }
  return out;
}

/** Each failing group's lightest passing profile. */
async function picksOf(code: SteelSheetCode, sheet: SteelSheet, stuck: ReadonlySet<string>, pace: Pace, round: number, scope?: Scope, criteria?: ProposalCriteria): Promise<Pick[]> {
  const groups = sheet.groups.filter((g) => g.verdict === 'fail' && g.profile && !stuck.has(g.key) && inScope(g, scope));
  if (groups.length === 0) return [];
  await pace.at('searching', round);
  return pace.run(lightestSteps(code, groups, criteria));
}

async function sheetNow(code: SteelSheetCode, pace: Pace, round: number): Promise<SteelSheet> {
  await pace.at('checking', round);
  return pace.run(buildSheetSteps(code));
}

const failingIn = (sheet: SteelSheet, scope?: Scope) => sheet.groups.some((g) => g.verdict === 'fail' && inScope(g, scope));

/** What re-analyses the model as the Calculate button does, and says whether it could. */
export type Solve = () => Promise<boolean>;

/** Correct the failing groups, round after round. */
export async function fixFailing(code: SteelSheetCode, solve: Solve, maxRounds = MAX_FIX_ROUNDS, criteria?: ProposalCriteria, pace: Pace = STRAIGHT): Promise<FixRun> {
  const first = await sheetNow(code, pace, 0);
  if (first.counts.ok + first.counts.fail === 0) return { changes: [], rounds: 0, stopped: 'nothingChecked', sheet: first, stuck: [] };
  if (first.counts.fail === 0) return { changes: [], rounds: 0, stopped: 'verified', sheet: first, stuck: [] };
  // The first picks are read before the edit opens: opening it retires the results they read.
  const picks = await picksOf(code, first, new Set(), pace, 1, undefined, criteria);
  return rounds(code, solve, maxRounds, first, picks, pace, undefined, criteria);
}

/**
 * Give each group in `proposals` the profile it was proposed (`to`, the lightest of its family that
 * passed when the proposal was read; null: not read yet, so it is found here), then correct what
 * fails, round after round.
 */
export async function adoptProposals(code: SteelSheetCode, solve: Solve, proposals: ReadonlyMap<string, SteelProfile | null>, maxRounds = MAX_FIX_ROUNDS, criteria?: ProposalCriteria, pace: Pace = STRAIGHT): Promise<FixRun> {
  const first = await sheetNow(code, pace, 0);
  return adoptOn(code, solve, first, first.groups.filter((g) => g.profile && proposals.has(g.key)), proposals, maxRounds, criteria, pace);
}

/** «Adopt the proposals» of every group with a catalogue profile, each found here: a model sized by the sheet alone. */
export async function adoptEvery(code: SteelSheetCode, solve: Solve, maxRounds = MAX_FIX_ROUNDS, criteria?: ProposalCriteria, pace: Pace = STRAIGHT): Promise<FixRun> {
  const first = await sheetNow(code, pace, 0);
  const wanted = first.groups.filter((g) => g.profile);
  if (wanted.length === 0) return { changes: [], rounds: 0, stopped: 'nothingChecked', sheet: first, stuck: [] };
  return adoptOn(code, solve, first, wanted, undefined, maxRounds, criteria, pace);
}

async function adoptOn(code: SteelSheetCode, solve: Solve, first: SteelSheet, wanted: SheetGroup[], proposals: ReadonlyMap<string, SteelProfile | null> | undefined, maxRounds: number, criteria: ProposalCriteria | undefined, pace: Pace): Promise<FixRun> {
  // Read before the edit opens: opening it retires the results the search reads.
  if (wanted.some((g) => !proposals?.get(g.key))) await pace.at('searching', 1);
  const picks = await pace.run(lightestSteps(code, wanted, criteria, proposals));
  const unresolved = picks.filter((p) => !p.to);
  if (unresolved.length === picks.length) return { changes: [], rounds: 0, stopped: 'noCandidate', sheet: first, stuck: unresolved.map((p) => p.g.key) };
  const scope = new Set(picks.flatMap((p) => p.g.elementIds));
  if (picks.every((p) => !p.to || p.to.name === p.g.profile!.name)) return { changes: [], rounds: 0, stopped: failingIn(first, scope) ? 'noCandidate' : 'verified', sheet: first, stuck: [] };
  return rounds(code, solve, maxRounds, first, picks, pace, scope, criteria);
}

/**
 * The rounds. The first round's profiles open one undo step and every later round's are folded into
 * it (`amendLastStep`), so the whole run is undone at once although the solves between rounds are
 * the Calculate button's, which are asynchronous.
 */
async function rounds(code: SteelSheetCode, solve: Solve, maxRounds: number, first: SteelSheet, firstPicks: Pick[], pace: Pace, scope?: Scope, criteria?: ProposalCriteria): Promise<FixRun> {
  const changes: FixChange[] = [];
  let sheet = first;
  const stuck = new Set<string>();
  let opened = false;
  const edit = (fn: () => void) => { if (opened) modelStore.amendLastStep(fn); else { modelStore.batch(fn); opened = true; } };
  for (let round = 1; round <= maxRounds; round++) {
    const picks = round === 1 ? firstPicks : await picksOf(code, sheet, stuck, pace, round, scope, criteria);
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
    await pace.at('solving', round);
    if (!(await solve())) return { changes, rounds: round, stopped: 'solveFailed', sheet, stuck: [...stuck] };
    sheet = await sheetNow(code, pace, round);
  }
  const left = sheet.groups.some((g) => g.verdict === 'fail' && g.profile && !stuck.has(g.key) && inScope(g, scope));
  return { changes, rounds: maxRounds, stopped: left ? 'maxRounds' : failingIn(sheet, scope) ? 'noCandidate' : 'verified', sheet, stuck: [...stuck] };
}

/**
 * Put a unified plan in the model and keep it standing: each set of pieces that shares a profile is
 * written, the model is solved, and a set with a failing member moves up its family as a whole, so
 * the unification survives the new forces. Round after round, as one undo step.
 */
export async function applyUnify(code: SteelSheetCode, solve: Solve, plan: UnifyPlan, maxRounds = MAX_FIX_ROUNDS, criteria?: ProposalCriteria, pace: Pace = STRAIGHT): Promise<FixRun> {
  const target = targetOf(criteria);
  const changes: FixChange[] = [];
  const bins = plan.sets.flatMap((set) => set.bins.map((b, i) => ({ key: `${set.key}#${i}`, family: set.family, elementIds: b.elementIds, profile: b.profile })));
  let opened = false;
  const edit = (fn: () => void) => { if (opened) modelStore.amendLastStep(fn); else { modelStore.batch(fn); opened = true; } };
  const write = (round: number, bin: (typeof bins)[number], to: SteelProfile) => {
    const byFrom = new Map<string, number[]>();
    for (const id of bin.elementIds) {
      const name = modelStore.sections.get(modelStore.elements.get(id)?.sectionId ?? -1)?.name ?? '—';
      byFrom.set(name, [...(byFrom.get(name) ?? []), id]);
    }
    for (const [from, ids] of byFrom) {
      if (from === to.name) continue;
      const e0 = modelStore.elements.get(ids[0]!)!;
      const fromKg = kgPerMetre(e0.sectionId, e0.materialId);
      writeProfile(modelStore.elements.get(ids[0]!)!.sectionId, ids, to, false);
      const length = ids.reduce((s, id) => s + lengthOf(id), 0);
      changes.push({ round, groupKey: bin.key, elementIds: ids, from, to: to.name, deltaKg: (to.weight - fromKg) * length });
    }
  };
  if (bins.length === 0) return { changes, rounds: 0, stopped: 'noCandidate', sheet: await sheetNow(code, pace, 0), stuck: [] };
  const stuck = new Set<string>();
  let sheet = await sheetNow(code, pace, 0);
  edit(() => { for (const b of bins) write(1, b, b.profile); });
  for (let round = 1; ; round++) {
    await pace.at('solving', round);
    if (!(await solve())) return { changes, rounds: round, stopped: 'solveFailed', sheet, stuck: [...stuck] };
    sheet = await sheetNow(code, pace, round);
    const verdict = new Map(sheet.groups.flatMap((g) => g.members.map((m) => [m.elementId, m.verdict] as const)));
    const failing = bins.filter((b) => !stuck.has(b.key) && b.elementIds.some((id) => verdict.get(id) === 'fail'));
    if (failing.length === 0) return { changes, rounds: round, stopped: stuck.size ? 'noCandidate' : 'verified', sheet, stuck: [...stuck] };
    if (round >= maxRounds) return { changes, rounds: round, stopped: 'maxRounds', sheet, stuck: [...stuck] };
    await pace.at('searching', round + 1);
    const moves = await pace.run((function* (): Generator<CheckProgress | void, Array<{ bin: (typeof bins)[number]; to: SteelProfile }>> {
      const out: Array<{ bin: (typeof bins)[number]; to: SteelProfile }> = [];
      for (const [i, bin] of failing.entries()) {
        yield { done: i, total: failing.length };
        const g = checkerFor(code).prepare(bin.elementIds);
        const rungs = familyByWeight(bin.family).filter((p) => fits(p, criteria));
        let to: SteelProfile | undefined;
        if (g) for (const p of rungs.slice(rungs.findIndex((x) => x.name === bin.profile.name) + 1)) {
          const t = trialOn(g, p);
          if (t && t.verdict !== 'fail' && t.ratio <= target) { to = p; break; }
          yield;
        }
        if (to) out.push({ bin, to }); else stuck.add(bin.key);
      }
      return out;
    })());
    if (moves.length === 0) return { changes, rounds: round, stopped: 'noCandidate', sheet, stuck: [...stuck] };
    edit(() => { for (const m of moves) { write(round + 1, m.bin, m.to); m.bin.profile = m.to; } });
  }
}
