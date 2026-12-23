/**
 * Joints sized by the program for the engineer to take or leave: one study at a time from its
 * workspace, or every study of the project at once and then brought to a few sizes. Nothing is
 * written into a study until the engineer applies it.
 */
import { modelStore } from './model.svelte';
import { jointStudies } from './joint-studies.svelte';
import { PoolUnavailableError, jointCasesInWorkers } from '../engine/solver-pool';
import { analyzeJointFe, jointFeJson } from '../connection/fe/kernel';
import type { FeCaseResult, FeJointResult } from '../connection/fe/types';
import { buildJoint } from '../joint-study/build';
import type { JointStudy } from '../joint-study/study';
import { designJoint, roundInput, type DesignOutcome, type DesignRound, type QuickRound } from '../joint-study/design/size';
import { carriedTo, typicalGroups, underAll, type Typical } from '../joint-study/design/typical';
import { readPreferences, type JointPreferences } from '../joint-study/design/preferences';
import { chooseSizes, needsOf, unify, type UnifyChange } from '../joint-study/design/unify';

export interface SizingRun {
  status: 'running' | 'done' | 'stopped' | 'failed';
  before: JointStudy;
  rounds: DesignRound[];
  outcome: DesignOutcome | null;
  startedAt: number;
  seconds: number;
  message?: string;
}

export interface ProjectSizing {
  status: 'running' | 'done' | 'stopped' | 'failed';
  ids: number[];
  startedAt: number;
  /** The study being sized, and how many are behind. */
  at: number | null;
  done: number;
  outcomes: Map<number, DesignOutcome>;
  before: Map<number, JointStudy>;
  /** The sizes the project was brought to, and what changed for it. */
  sizes: { bolts: number[]; plates: number[] } | null;
  unified: UnifyChange[];
  /** Connections that could not take a kept size and keep their own. */
  kept: UnifyChange[];
  /** Each study sized as another typical joint of the structure, by the study it was sized with. */
  typical: Map<number, number>;
  /** The studies that do not hold in the kept sizes and keep the sizes they were given alone. */
  apart: number[];
  message?: string;
}

let runs = $state.raw(new Map<number, SizingRun>());
let project = $state.raw<ProjectSizing | null>(null);
let issued = 0;
const live = new Map<number, number>();
let projectIssued = 0;

const builds = (s: JointStudy) => 'input' in buildJoint(s);
/** Whether a study was changed in what its design depends on: its members, connections or forces. */
const edited = (before: JointStudy, now: JointStudy) => JSON.stringify([before.members, before.connections, before.cases]) !== JSON.stringify([now.members, now.connections, now.cases]);
const text = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Analyses each joint of a project may take to be sized: fewer than one alone, as there are many. */
const PROJECT_ANALYSES = 12;

/** Every combination of the study analysed as a design round sees it, on the workers where they run. */
async function analyseRound(study: JointStudy, target: number, stopped: () => boolean, quick?: QuickRound): Promise<FeCaseResult[] | null> {
  const input = roundInput(study, target);
  if (!input) return null;
  const rank = (id: string) => { const k = quick?.first.indexOf(id) ?? -1; return k < 0 ? Infinity : k; };
  const cases = quick ? [...input.cases].sort((a, b) => rank(a.id) - rank(b.id)) : input.cases;
  const results: (FeCaseResult | null)[] = cases.map(() => null);
  let broke = false;
  const take = (index: number, result: FeCaseResult | null) => { results[index] = result; if (quick && result && !quick.holds(result)) broke = true; };
  const done = () => stopped() || broke;
  try {
    await jointCasesInWorkers(cases.map((one) => jointFeJson({ ...input, cases: [one] })), (index, json) => take(index, (JSON.parse(json) as FeJointResult).cases[0] ?? null), done, 3);
  } catch (e) {
    if (!(e instanceof PoolUnavailableError)) throw e;
    for (let index = 0; index < cases.length && !done(); index++) {
      take(index, analyzeJointFe({ ...input, cases: [cases[index]!] }).cases[0] ?? null);
      await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
  }
  if (broke && !stopped()) return results.filter((r): r is FeCaseResult => r !== null);
  return results.every((r): r is FeCaseResult => r !== null) ? results : null;
}

function publish(id: number, run: SizingRun): void {
  const next = new Map(runs);
  next.set(id, run);
  runs = next;
}

function drop(id: number): void {
  if (!runs.has(id)) return;
  const next = new Map(runs);
  next.delete(id);
  runs = next;
}

export const jointSizing = {
  preferences(): JointPreferences { return readPreferences(modelStore.model.jointStudies?.preferences); },
  setPreferences(preferences: JointPreferences): void {
    const stored = modelStore.model.jointStudies;
    if (stored) modelStore.model.jointStudies = { ...stored, preferences };
  },

  of(id: number): SizingRun | null { return runs.get(id) ?? null; },
  project(): ProjectSizing | null { return project; },

  /** Size one study; what comes out waits for `apply`. */
  async size(id: number): Promise<void> {
    const study = jointStudies.get(id);
    if (!study) return;
    const mine = ++issued;
    live.set(id, mine);
    const current = () => live.get(id) === mine;
    const prefs = this.preferences();
    const started = performance.now();
    const run: SizingRun = { status: 'running', before: study, rounds: [], outcome: null, startedAt: started, seconds: 0 };
    const tell = (patch: Partial<SizingRun> = {}) => { if (current()) publish(id, { ...run, ...patch, rounds: [...run.rounds], seconds: (performance.now() - started) / 1000 }); };
    tell();
    try {
      const outcome = await designJoint(study, prefs, {
        builds,
        analyse: (s, quick) => analyseRound(s, prefs.target, () => !current(), quick),
        stopped: () => !current(),
        onRound: (r) => { run.rounds.push(r); tell(); },
      });
      if (!current()) return;
      run.outcome = outcome;
      run.status = outcome.verdict === 'stopped' ? 'stopped' : 'done';
      tell();
    } catch (e) {
      run.status = 'failed';
      tell({ message: text(e) });
    }
    if (current()) live.delete(id);
  },

  stop(id: number): void { live.delete(id); const run = runs.get(id); if (run?.status === 'running') publish(id, { ...run, status: 'stopped' }); },

  /** Write the sized connections into the study and analyse it as the engineer analyses it. */
  async apply(id: number): Promise<void> {
    const run = runs.get(id);
    const now = jointStudies.get(id);
    if (!run?.outcome || !now || edited(run.before, now)) return;
    jointStudies.update(id, { connections: run.outcome.study.connections });
    drop(id);
    await jointStudies.analyze(id);
  },
  discard(id: number): void { live.delete(id); drop(id); },

  /**
   * Size every study given, one after another, and bring them to the number of bolt diameters and
   * plate thicknesses the preferences allow; a study a kept size changed is sized again in the
   * kept sizes, so what comes out holds. Nothing is written until `applyProject`.
   */
  async sizeProject(ids: readonly number[]): Promise<void> {
    const mine = ++projectIssued;
    const current = () => projectIssued === mine;
    const prefs = this.preferences();
    const state: ProjectSizing = { status: 'running', ids: [...ids], startedAt: performance.now(), at: null, done: 0, outcomes: new Map(), before: new Map(), sizes: null, unified: [], kept: [], typical: new Map(), apart: [] };
    const tell = (patch: Partial<ProjectSizing> = {}) => { if (current()) project = { ...state, ...patch, outcomes: new Map(state.outcomes) }; };
    tell();
    try {
      const size = async (study: JointStudy, stock: JointPreferences) => designJoint(study, stock, { builds, analyse: (s, quick) => analyseRound(s, stock.target, () => !current(), quick), stopped: () => !current(), maxAnalyses: PROJECT_ANALYSES });
      const studies = ids.map((id) => jointStudies.get(id)).filter((s): s is JointStudy => !!s);
      const groups = typicalGroups(studies);
      for (const g of groups) for (const x of g.studies) { state.before.set(x.study.id, x.study); if (x.study !== g.lead) state.typical.set(x.study.id, g.lead.id); }
      /** One group sized from `lead` under every combination of its joints, and what came out carried to each joint. */
      const sizeGroup = async (g: Typical, lead: JointStudy, stock: JointPreferences) => {
        const outcome = await size(underAll({ ...g, lead }), stock);
        return new Map(g.studies.map((x) => [x.study.id, { ...outcome, study: { ...x.study, connections: carriedTo(outcome.study.connections, g, x) } }]));
      };
      for (const g of groups) {
        if (!current()) return;
        state.at = g.lead.id;
        tell();
        for (const [id, o] of await sizeGroup(g, g.lead, prefs)) state.outcomes.set(id, o);
        state.done += g.studies.length;
        tell();
      }
      const sized = [...state.outcomes.values()].filter((o) => o.verdict === 'ok').map((o) => o.study);
      const wanted = needsOf(sized);
      const needs = { bolts: wanted.bolts.filter((n) => prefs.diameters.includes(n.size)), plates: wanted.plates.filter((n) => prefs.thicknesses.includes(n.size)) };
      const bolts = chooseSizes(needs.bolts, prefs.maxDiameters, (d) => d * d);
      const plates = chooseSizes(needs.plates, prefs.maxThicknesses, (t) => t);
      state.sizes = { bolts, plates };
      const brought = unify(sized, bolts, plates, builds);
      state.unified = brought.changes;
      state.kept = brought.kept;
      const touched = new Set(brought.changes.map((c) => c.study));
      const stock = { ...prefs, diameters: bolts.length ? bolts : prefs.diameters, thicknesses: plates.length ? plates : prefs.thicknesses };
      for (const g of groups) {
        if (!current()) return;
        const lead = brought.studies.find((s) => s.id === g.lead.id);
        if (!lead || !touched.has(lead.id)) continue;
        state.at = lead.id;
        tell();
        const again = await sizeGroup(g, { ...lead, cases: g.lead.cases }, stock);
        if ([...again.values()].every((o) => o.verdict === 'ok')) for (const [id, o] of again) state.outcomes.set(id, o);
        else state.apart.push(...g.studies.map((x) => x.study.id));
        tell();
      }
      state.at = null;
      state.status = 'done';
      tell();
    } catch (e) {
      state.status = 'failed';
      tell({ message: text(e) });
    }
  },

  stopProject(): void { projectIssued++; if (project?.status === 'running') project = { ...project, status: 'stopped' }; },

  /** The studies of the project's sizing that were edited after it began: applying it would undo the edit. */
  staleInProject(): number[] {
    const p = project;
    if (!p) return [];
    return [...p.before.entries()].filter(([id, before]) => { const now = jointStudies.get(id); return !now || edited(before, now); }).map(([id]) => id);
  },

  /** Write every study sized within the target, and not edited since, into the project and analyse them again. */
  async applyProject(): Promise<void> {
    const p = project;
    if (!p) return;
    const ids: number[] = [];
    const stale = new Set(this.staleInProject());
    for (const [id, outcome] of p.outcomes) {
      if (outcome.verdict !== 'ok' || stale.has(id)) continue;
      jointStudies.update(id, { connections: outcome.study.connections });
      ids.push(id);
    }
    project = null;
    await jointStudies.analyzeAll(ids);
  },
  discardProject(): void { projectIssued++; project = null; },

  clear(): void { live.clear(); runs = new Map(); projectIssued++; project = null; },
};
