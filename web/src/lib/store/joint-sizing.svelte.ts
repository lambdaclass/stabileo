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
import { designJoint, roundInput, type DesignOutcome, type DesignRound } from '../joint-study/design/size';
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
  message?: string;
}

let runs = $state.raw(new Map<number, SizingRun>());
let project = $state.raw<ProjectSizing | null>(null);
let issued = 0;
const live = new Map<number, number>();
let projectIssued = 0;

const builds = (s: JointStudy) => 'input' in buildJoint(s);
const text = (e: unknown) => (e instanceof Error ? e.message : String(e));

/** Every combination of the study analysed as a design round sees it, on the workers where they run. */
/** Analyses each joint of a project may take to be sized: fewer than one alone, as there are many. */
const PROJECT_ANALYSES = 12;

async function analyseRound(study: JointStudy, target: number, stopped: () => boolean): Promise<FeCaseResult[] | null> {
  const input = roundInput(study, target);
  if (!input) return null;
  const results: (FeCaseResult | null)[] = input.cases.map(() => null);
  try {
    await jointCasesInWorkers(input.cases.map((one) => jointFeJson({ ...input, cases: [one] })), (index, json) => { results[index] = (JSON.parse(json) as FeJointResult).cases[0] ?? null; }, stopped, 3);
  } catch (e) {
    if (!(e instanceof PoolUnavailableError)) throw e;
    for (let index = 0; index < input.cases.length && !stopped(); index++) {
      results[index] = analyzeJointFe({ ...input, cases: [input.cases[index]!] }).cases[0] ?? null;
      await new Promise<void>((done) => setTimeout(done, 0));
    }
  }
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
        analyse: (s) => analyseRound(s, prefs.target, () => !current()),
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
    if (!run?.outcome) return;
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
    const state: ProjectSizing = { status: 'running', ids: [...ids], startedAt: performance.now(), at: null, done: 0, outcomes: new Map(), before: new Map(), sizes: null, unified: [], kept: [] };
    const tell = (patch: Partial<ProjectSizing> = {}) => { if (current()) project = { ...state, ...patch, outcomes: new Map(state.outcomes) }; };
    tell();
    try {
      const size = async (study: JointStudy, stock: JointPreferences) => designJoint(study, stock, { builds, analyse: (s) => analyseRound(s, stock.target, () => !current()), stopped: () => !current(), maxAnalyses: PROJECT_ANALYSES });
      for (const id of ids) {
        if (!current()) return;
        const study = jointStudies.get(id);
        if (!study) continue;
        state.before.set(id, study);
        state.at = id;
        tell();
        state.outcomes.set(id, await size(study, prefs));
        state.done++;
        tell();
      }
      const sized = [...state.outcomes.values()].filter((o) => o.verdict === 'ok').map((o) => o.study);
      const needs = needsOf(sized);
      const bolts = chooseSizes(needs.bolts, prefs.maxDiameters, (d) => d * d);
      const plates = chooseSizes(needs.plates, prefs.maxThicknesses, (t) => t);
      state.sizes = { bolts, plates };
      const brought = unify(sized, bolts, plates, builds);
      state.unified = brought.changes;
      state.kept = brought.kept;
      const touched = new Set(brought.changes.map((c) => c.study));
      const stock = { ...prefs, diameters: bolts.length ? bolts : prefs.diameters, thicknesses: plates.length ? plates : prefs.thicknesses };
      for (const study of brought.studies) {
        if (!current()) return;
        if (!touched.has(study.id)) continue;
        state.at = study.id;
        tell();
        state.outcomes.set(study.id, await size(study, stock));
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

  /** Write every study sized within the target into the project and analyse them again. */
  async applyProject(): Promise<void> {
    const p = project;
    if (!p) return;
    const ids: number[] = [];
    for (const [id, outcome] of p.outcomes) {
      if (outcome.verdict !== 'ok') continue;
      jointStudies.update(id, { connections: outcome.study.connections });
      ids.push(id);
    }
    project = null;
    await jointStudies.analyzeAll(ids);
  },
  discardProject(): void { projectIssued++; project = null; },

  clear(): void { live.clear(); runs = new Map(); projectIssued++; project = null; },
};
