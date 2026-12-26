/**
 * The steel verification sheet: the code it checks to, the last check, and whether that check still
 * belongs to the model and the results on screen. A profile changed in the sheet is an edit like
 * any other, so the check it showed is out of date until the model is solved and checked again.
 */
import { bindSteelOfSheet } from './design-code-choice';
import { modelStore } from './model.svelte';
import { resultsStore } from './results.svelte';
import { regulationsStore } from './regulations.svelte';
import { verificationStore } from './verification.svelte';
import { designData, patchOwnDesignData, setDesignData, storedDesignData } from './design-data';
import { stationDemandBasis } from './active-results';
import { runGlobalSolve } from '../engine/live-calc';
import { writeProfile } from './steel-optimise.svelte';
import { loadFamilyOf } from '../codes/families';
import { buildSheetSteps, type SheetGroup, type SteelSheet } from '../steel-sheets/sheet';
import { adoptProposals, applyUnify, fixFailing, type FixRun, type FixStage, type Pace } from '../steel-sheets/fix';
import { DEFAULT_UNIFY, unifySteps, type UnifyCriteria, type UnifyPlan, type UnifyProgress } from '../steel-sheets/unify';
import { proposalSteps, worstFirst, type Proposal } from '../steel-sheets/proposals';
import { DEFAULT_CUT_SETTINGS, type CutSettings } from '../steel-sheets/cut-list';
import { VERDICT_RANK, checkerFor, joinTrials, type CheckProgress, type ProposalCriteria, type Trial } from '../steel-sheets/checkers';
import { STEEL_SHEET_CODE_LIST, STEEL_SHEET_CODES, type SteelSheetCode } from '../steel-sheets/codes';
import { familyByWeight } from '../engine/steel/profile-optimise';
import { isEngineError, isEngineUnavailable } from '../engine/engine-unavailable';
import { bracingWrites, pieceRuns, type BracingPatch } from '../steel-sheets/bracing';
import type { ProfileFamily, SteelProfile } from '../data/steel-profiles';
import type { SteelTypicals, TypicalAngles, TypicalConnection } from '../engine/steel/typical-ends';
import type { SteelRole } from '../steel-sheets/groups';

const FROM_FOREIGN: Record<string, SteelSheetCode> = { cirsoc: 'cirsoc301-2018', aisc360: 'aisc360-22', ec3: 'en1993-1-1', 'ec3-uk': 'en1993-1-1' };
const FROM_FAMILY: Record<string, SteelSheetCode> = { cirsoc: 'cirsoc301-2018', eurocode: 'en1993-1-1', 'aci-aisc': 'aisc360-22', colombia: 'nsr10-f2', india: 'is800-2007', brazil: 'nbr8800-2008' };

/** The project's own choice, else the steel code it designs to, else the steel code of its regulations, else the family of its load codes, else CIRSOC 301. */
export function steelSheetCode(): SteelSheetCode {
  const d = designData();
  const own = d.steelSheets?.code;
  if (own && STEEL_SHEET_CODES[own]) return own;
  const bound = (regulationsStore.roles as { steel?: { adapterId?: string | null } } | undefined)?.steel?.adapterId;
  const fromRole = STEEL_SHEET_CODE_LIST.find((c) => STEEL_SHEET_CODES[c].adapterId === bound);
  return FROM_FOREIGN[d.foreignCodes?.steel ?? ''] ?? fromRole ?? FROM_FAMILY[loadFamilyOf(regulationsStore.roles as never) ?? ''] ?? 'cirsoc301-2018';
}

export type SheetError = 'steelSheet.error.needSolve' | 'steelSheet.error.solveFailed' | 'steelSheet.error.stopped' | 'engine.unavailable' | 'steelSheet.error.engine' | NonNullable<ReturnType<typeof stationDemandBasis>['withheld']>;

/** What a long run on the sheet is doing: its stage, how far it has got, and its round when it has rounds. */
export interface SheetProgress { stage: FixStage; done: number; total: number; round: number | null }

/** A profile the user put in a group from the sheet, waiting for the solve that checks it. */
export interface ManualChange { groupKey: string; from: string; to: string; elementIds: number[] }

/** How the project's cut list buys: the waste it adds and the stock length, with the kerf fixed. */
export function cutSettings(): CutSettings {
  const c = designData().steelSheets?.cut;
  return { ...DEFAULT_CUT_SETTINGS, ...(c?.waste !== undefined ? { waste: c.waste } : {}), ...(c?.stock !== undefined ? { stock: c.stock } : {}) };
}

/** What the project asks of a proposed profile besides passing: a target ratio and a depth limit (mm). */
export function proposalCriteria(): ProposalCriteria {
  const c = designData().steelSheets?.criteria;
  return { ...(c?.target !== undefined ? { target: c.target } : {}), ...(c?.maxDepth !== undefined ? { maxDepth: c.maxDepth } : {}), builtUp: (c?.builtUp ?? true) && !!designData().steelSheets?.angles?.connectors && !!designData().steelSheets?.angles?.connector, gapMm: c?.gapMm ?? DEFAULT_GAP_MM };
}

/** The gusset a proposed pair of profiles is set apart by, mm, while the project states none. */
export const DEFAULT_GAP_MM = 10;

/** The project's typical joints (`engine/steel/typical-ends.ts`). */
export function steelTypicals(): SteelTypicals {
  const d = designData().steelSheets;
  return { ...(d?.connections ? { connections: d.connections } : {}), ...(d?.angles ? { angles: d.angles } : {}) };
}

/** How the project unifies its profiles (`steel-sheets/unify.ts`). */
export function unifyCriteria(): UnifyCriteria {
  return { ...DEFAULT_UNIFY, ...designData().steelSheets?.unify };
}

/** How the order to the mill is rounded up per profile, kg; 0 leaves it as the bars come. */
export const orderRounding = (): number => designData().steelSheets?.cut?.round ?? 0;

export function setCutSettings(patch: { waste?: number; stock?: number; round?: number }): void {
  const d = designData().steelSheets;
  patchOwnDesignData({ steelSheets: { ...d, cut: { ...d?.cut, ...patch } } });
}

const nextFrame = () => new Promise<void>((r) => setTimeout(r, 0));

/** The Calculate button's solve; true when it solved and the design can read every combination. */
export async function solveAsCalculate(): Promise<boolean> {
  const o = await runGlobalSolve();
  return o.ok && !!resultsStore.results3D && !stationDemandBasis().withheld;
}
/** How long a run the user asked for works between two frames, ms: short enough that the page still answers. */
const WORK_MS = 50;

class Stopped extends Error {}

/** Let the page draw once: on the next frame, or after a short timer where frames do not come (a hidden tab). */
function drawn(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const go = () => { if (!done) { done = true; setTimeout(resolve, 0); } };
    const raf = (globalThis as { requestAnimationFrame?: (cb: () => void) => number }).requestAnimationFrame;
    if (raf) raf(go);
    setTimeout(go, raf ? 50 : 0);
  });
}

/** How long the background readings (proposals, candidates, the unified plan) work between two frames, ms. */
const SLICE_MS = 8;

/** The next slice the background readings may work in, and until when: a fixed stretch after the page has drawn, so they keep pace while the 3D view draws every frame. */
async function nextSlice(): Promise<number> {
  await drawn();
  return performance.now() + SLICE_MS;
}

/**
 * A profile of the group's family as the picker reads it: not yet; past the plastic resistance of a
 * demand, so it cannot pass (`over`); past 1 on the worst members, where the reading stopped and the
 * ratio is a lower bound (`atLeast`); read over the whole group; or not readable.
 */
export type CandidateReading = { trial: Trial; atLeast?: true } | { over: true } | { none: true };

/** A family ordered from `name` outwards, the heavier neighbour before the lighter one. */
export function nearestFirst<P extends { name: string }>(family: readonly P[], name: string): P[] {
  const here = Math.max(0, family.findIndex((p) => p.name === name));
  return family.map((p, i) => ({ p, d: Math.abs(i - here) + (i < here ? 0.5 : 0) })).sort((a, b) => a.d - b.d).map((x) => x.p);
}

/** Members tried per step while the picker reads a profile. */
const PICK_CHUNK = 2;

function createSteelSheets() {
  let sheet = $state.raw<SteelSheet | null>(null);
  let stamp = $state<{ epoch: number; version: number; solve: number; limits: string } | null>(null);
  let error = $state<SheetError | null>(null);
  let fix = $state.raw<FixRun | null>(null);
  let manual = $state<ManualChange[]>([]);
  let busy = $state(false);
  let progress = $state<SheetProgress | null>(null);
  let paceRun = 0;
  let declinedAt = $state<number | null>(null);
  let cancelledRun = -1;
  let proposals = $state.raw<ReadonlyMap<string, Proposal | null>>(new Map());
  let proposing = $state<{ done: number; total: number } | null>(null);
  let proposalRun = 0;
  /** What the pickers have read on the sheet on screen, by group; `done` once the whole family is. */
  let unify = $state.raw<{ sheet: SteelSheet; plan: UnifyPlan | null; progress: UnifyProgress | null } | null>(null);
  let unifyRun = 0;

  /** Read the unified plan against the sheet on screen while the page is idle. */
  async function planUnify(of: SteelSheet): Promise<void> {
    const run = ++unifyRun;
    stopProposals();
    unify = { sheet: of, plan: null, progress: { done: 0, total: of.pieces.length } };
    const it = unifySteps(of.code, of, unifyCriteria(), proposalCriteria());
    try {
      let r: IteratorResult<UnifyProgress, UnifyPlan> | null = null;
      while (!r?.done) {
        const until = await nextSlice();
        if (run !== unifyRun || !fresh() || !readable()) { if (run === unifyRun) unify = null; return; }
        do r = it.next(); while (!r.done && performance.now() < until);
        if (!r.done) unify = { sheet: of, plan: null, progress: r.value };
      }
      unify = { sheet: of, plan: r.value, progress: null };
      if (run === unifyRun && fresh() && readable()) void propose(of);
    } catch (err) {
      if (!isEngineError(err)) throw err;
      error = isEngineUnavailable(err) ? 'engine.unavailable' : 'steelSheet.error.engine';
      unify = null;
    }
  }

  let readings = $state.raw<{ sheet: SteelSheet; byGroup: ReadonlyMap<string, { byName: ReadonlyMap<string, CandidateReading>; done: boolean }> } | null>(null);
  let readingGroup: string | null = null;
  let candidateRun = 0;
  let reading = false;

  /**
   * Try each profile of the group's family on it while the page is idle, the ones next to its own
   * first. The group is read once; a profile stops at the first members it fails, its worst first.
   */
  async function readCandidates(of: SteelSheet, group: SheetGroup): Promise<void> {
    const run = ++candidateRun;
    const byName = new Map<string, CandidateReading>();
    readingGroup = group.key;
    const publish = (done: boolean) => {
      const byGroup = new Map(readings?.sheet === of ? readings.byGroup : []);
      byGroup.set(group.key, { byName: new Map(byName), done });
      readings = { sheet: of, byGroup };
    };
    publish(false);
    const live = () => run === candidateRun && fresh() && readable();
    const order = nearestFirst(familyByWeight(group.profile!.family as ProfileFamily), group.profile!.name);
    reading = true;
    try {
      await nextSlice();
      if (!live()) return;
      const g = checkerFor(of.code).prepare(worstFirst(group));
      for (const p of order) {
        let out: CandidateReading;
        if (!g) out = { none: true };
        else if (!g.mayPass(p)) out = { over: true };
        else {
          let acc: Trial | null = null, from = 0, unread = false;
          while (from < g.size && !unread && !(acc && acc.ratio > 1)) {
            const until = await nextSlice();
            if (!live()) return;
            do {
              const t = g.run(p, from, from + PICK_CHUNK);
              from += PICK_CHUNK;
              if (!t) { unread = true; break; }
              acc = acc ? joinTrials(acc, t) : t;
            } while (from < g.size && acc.ratio <= 1 && performance.now() < until);
          }
          out = unread || !acc ? { none: true } : from < g.size ? { trial: acc, atLeast: true } : { trial: acc };
        }
        byName.set(p.name, out);
        if (run === candidateRun) publish(false);
      }
      if (run === candidateRun) publish(true);
    } catch (err) {
      if (!isEngineError(err)) throw err;
    } finally {
      if (run === candidateRun) { reading = false; readingGroup = null; }
    }
  }

  /** Read each group's proposal against the sheet just checked, the failing first, a group at a time so the page keeps drawing. */
  async function propose(of: SteelSheet): Promise<void> {
    const run = ++proposalRun;
    const code = of.code;
    const criteria = proposalCriteria();
    proposals = new Map();
    const groups = of.groups.filter((g) => g.profile)
      .sort((a, b) => VERDICT_RANK[b.verdict] - VERDICT_RANK[a.verdict] || (b.ratio ?? 0) - (a.ratio ?? 0));
    proposing = { done: 0, total: groups.length };
    const out = new Map<string, Proposal | null>();
    for (const g of groups) {
      await nextFrame();
      if (run !== proposalRun) return;
      if (!fresh() || !readable()) { proposing = null; return; }
      try {
        const it = proposalSteps(code, g, criteria);
        let r: IteratorResult<void, Proposal | null> | null = null;
        while (!r?.done) {
          let until = await nextSlice();
          while (reading && run === proposalRun) until = await nextSlice();
          if (run !== proposalRun) return;
          if (!fresh() || !readable()) { proposing = null; return; }
          do r = it.next(); while (!r.done && performance.now() < until);
        }
        out.set(g.key, r.value);
      } catch (err) { if (!isEngineError(err)) throw err; out.set(g.key, null); }
      proposals = new Map(out);
      proposing = { done: out.size, total: groups.length };
    }
    if (run === proposalRun) proposing = null;
  }
  const stopProposals = () => { proposalRun++; proposing = null; };
  /** Take a correction run's result as the sheet on screen; an engine refusal is shown, not thrown. */
  async function finish(run: () => Promise<FixRun>): Promise<void> {
    const limits = limitsNow();
    const r = await run();
    fix = r;
    sheet = r.sheet;
    manual = [];
    // A failed solve hands back the sheet read before the profiles it wrote: never current.
    if (r.stopped === 'solveFailed') { error = 'steelSheet.error.solveFailed'; return; }
    stampNow(limits);
    void propose(r.sheet);
  }

  /**
   * A run's pace: each stage is shown, the page draws between slices of work, and the run stops at
   * the next slice once it is cancelled or the model or its results change under it.
   */
  function pacer(run: number, rounds: boolean): Pace {
    const now = () => ({ epoch: modelStore.loadEpoch, version: modelStore.modelVersion, solve: verificationStore.solveGeneration });
    let at = now();
    // The project the run began on: another one opened between two stages stops it, before it solves or reads the other.
    const began = at.epoch;
    let solving = false;
    const live = () => { const n = now(); return run === paceRun && n.epoch === began && n.epoch === at.epoch && n.version === at.version && n.solve === at.solve; };
    return {
      async at(stage, round) {
        if (run !== paceRun || modelStore.loadEpoch !== began) throw new Stopped();
        // Only the solve's own results may change across it: a model edited meanwhile stops the run.
        if (solving && (modelStore.loadEpoch !== at.epoch || modelStore.modelVersion !== at.version)) throw new Stopped();
        progress = { stage, done: 0, total: 0, round: rounds ? round : null };
        await drawn();
        if (run !== paceRun || modelStore.loadEpoch !== began) throw new Stopped();
        at = now();
        solving = stage === 'solving';
      },
      async run(it) {
        let r = it.next();
        for (;;) {
          const until = performance.now() + WORK_MS;
          let seen: CheckProgress | void = r.done ? undefined : r.value;
          while (!r.done && performance.now() < until) { r = it.next(); if (!r.done && r.value) seen = r.value; }
          if (r.done) { if (run !== paceRun) throw new Stopped(); return r.value; }
          if (seen && progress) progress = { ...progress, done: seen.done, total: seen.total };
          await drawn();
          if (!live()) throw new Stopped();
        }
      },
    };
  }

  /**
   * Run `body` as the one long run on the sheet: busy while it runs, its progress shown. A run that
   * stops after editing the model says so: its changes stay, as one undo step.
   */
  /** A joint or limit declared while a run was busy: the sheet is read again once it ends. */
  let recheck = false;
  async function paced(opts: { rounds: boolean; edits: boolean }, body: (pace: Pace) => Promise<void>): Promise<void> {
    if (busy) return;
    busy = true;
    error = null;
    declinedAt = null;
    stopProposals();
    const run = ++paceRun;
    try {
      await body(pacer(run, opts.rounds));
    } catch (err) {
      // A run cancelled or refused by the engine is not started again on its own on the results it ends on.
      if (err instanceof Stopped) {
        if (opts.edits) error = 'steelSheet.error.stopped';
        if (run === cancelledRun) declinedAt = verificationStore.solveGeneration;
      } else if (isEngineError(err)) {
        error = isEngineUnavailable(err) ? 'engine.unavailable' : 'steelSheet.error.engine';
        declinedAt = verificationStore.solveGeneration;
      } else throw err;
    } finally {
      if (run === paceRun) progress = null;
      busy = false;
      if (recheck) { recheck = false; if (sheet && !fresh() && readable()) void paced({ rounds: false, edits: false }, check); }
    }
  }

  /** Check every steel member against the results on screen, a slice at a time. */
  async function check(pace: Pace): Promise<void> {
    if (!resultsStore.results3D) { error = 'steelSheet.error.needSolve'; return; }
    const withheld = stationDemandBasis().withheld;
    if (withheld) { error = withheld; return; }
    await pace.at('checking', 0);
    const limits = limitsNow();
    const next = await pace.run(buildSheetSteps(steelSheetCode()));
    sheet = next;
    manual = [];
    stampNow(limits);
    void propose(next);
  }

  /** The analysis on screen can still be read: solved, every combination the design reads in and solved, none a magnitude only. */
  const readable = () => !!resultsStore.results3D && !stationDemandBasis().withheld;
  // Deflection limits are edited on the views channel, which leaves modelVersion alone.
  const limitsNow = () => JSON.stringify([modelStore.deflectionLimits ?? null, steelTypicals()]);
  const fresh = () => stamp !== null && stamp.epoch === modelStore.loadEpoch && stamp.version === modelStore.modelVersion && stamp.solve === verificationStore.solveGeneration && stamp.limits === limitsNow() && sheet?.code === steelSheetCode();
  // The limits and joints a run read are those at its start: one edited meanwhile leaves the sheet out of date.
  const stampNow = (limits = limitsNow()) => { stamp = { epoch: modelStore.loadEpoch, version: modelStore.modelVersion, solve: verificationStore.solveGeneration, limits }; };

  return {
    get code() { return steelSheetCode(); },
    /** The last check, while the model and the results it was made on are the ones on screen. */
    get sheet() { return sheet && stamp?.epoch === modelStore.loadEpoch ? sheet : null; },
    get outOfDate() { return sheet !== null && !fresh(); },
    /** The results on screen can be checked: solved, with every combination the design reads. */
    get readable() { return readable(); },
    /** Solved again with no edit since: the check can simply be read again on the new results. */
    get resolvedSince() { return sheet !== null && stamp !== null && stamp.epoch === modelStore.loadEpoch && stamp.version === modelStore.modelVersion && stamp.solve !== verificationStore.solveGeneration && !!resultsStore.results3D; },
    get error() { return error; },
    get fix() { return fix && stamp?.epoch === modelStore.loadEpoch ? fix : null; },
    get manual() { return stamp?.epoch === modelStore.loadEpoch ? manual : []; },
    get busy() { return busy; },
    /** What the long run on the sheet is doing, while one runs. */
    get progress() { return progress; },
    /** Stop the long run at its next slice; what it already changed in the model stays, as one undo step. */
    cancel(): void { if (!progress) return; cancelledRun = paceRun++; progress = null; declinedAt = verificationStore.solveGeneration; },
    /** The sheet on screen was read to another code than the one chosen now. */
    get codeChanged() { return sheet !== null && sheet.code !== steelSheetCode(); },
    /** A run was cancelled or refused on the results on screen: they are not checked again on their own. */
    get declined() { return declinedAt === verificationStore.solveGeneration; },
    /** Each group's proposal, by group key, as far as it has been read for the sheet on screen. */
    get proposals(): ReadonlyMap<string, Proposal | null> { return sheet && fresh() ? proposals : new Map(); },
    /** How far the proposals have got, while they are being read. */
    get proposing() { return proposing; },

    setCode(code: SteelSheetCode): Promise<void> {
      const before = steelSheetCode();
      bindSteelOfSheet(code);
      if (code === before) return Promise.resolve();
      patchOwnDesignData({ steelSheets: { ...designData().steelSheets, code } });
      fix = null;
      return resultsStore.results3D ? this.verify() : Promise.resolve();
    },

    /** Check every steel member against the results on screen, the page drawing the progress meanwhile. */
    verify(): Promise<void> {
      return paced({ rounds: false, edits: false }, check);
    },

    /** Solve the model again as the Calculate button does, then check: what a changed profile needs. */
    recalculate(): Promise<void> {
      return paced({ rounds: false, edits: false }, async (pace) => {
        await pace.at('solving', 0);
        if (!(await solveAsCalculate())) { error = 'steelSheet.error.solveFailed'; return; }
        await check(pace);
      });
    },

    /** Correct the failing groups, round after round, as one undo step (`steel-sheets/fix.ts`). */
    correctFailing(): Promise<void> {
      return paced({ rounds: true, edits: true }, async (pace) => {
        if (!resultsStore.results3D) {
          await pace.at('solving', 0);
          if (!(await solveAsCalculate())) { error = 'steelSheet.error.solveFailed'; return; }
        }
        await finish(() => fixFailing(steelSheetCode(), solveAsCalculate, undefined, proposalCriteria(), pace));
      });
    },

    /** Give the groups `keys` the lightest profile of their family that passes, found here, then correct what the new forces make fail, as one undo step. */
    lighten(keys: Iterable<string>): Promise<void> {
      const wanted = new Map([...keys].map((k) => [k, null] as const));
      return paced({ rounds: true, edits: true }, async (pace) => {
        if (!resultsStore.results3D) {
          await pace.at('solving', 0);
          if (!(await solveAsCalculate())) { error = 'steelSheet.error.solveFailed'; return; }
        }
        await finish(() => adoptProposals(steelSheetCode(), solveAsCalculate, wanted, undefined, proposalCriteria(), pace));
      });
    },

    /**
     * Give the groups `keys` the profiles proposed for them, then correct what the new forces make
     * fail, round after round, as one undo step (`steel-sheets/fix.ts`). A failing group whose
     * proposal has not been read yet has it found then. A group whose proposal is to keep its
     * profile, or that has none, is left as it is.
     */
    async adopt(keys: Iterable<string>): Promise<void> {
      const wanted = new Map<string, import('../data/steel-profiles').SteelProfile | null>();
      const failing = new Set(sheet?.groups.filter((g) => g.verdict === 'fail').map((g) => g.key));
      for (const k of keys) {
        const p = proposals.get(k);
        if (p?.kind === 'change') wanted.set(k, p.profile);
        else if (!proposals.has(k) && failing.has(k)) wanted.set(k, null);
      }
      if (wanted.size === 0 || !fresh() || busy) return;
      await paced({ rounds: true, edits: true }, (pace) => finish(() => adoptProposals(steelSheetCode(), solveAsCalculate, wanted, undefined, proposalCriteria(), pace)));
    },

    /**
     * The group's family, lightest first, each profile with what is read of it so far against the
     * analysis the sheet was checked on (`readCandidates` reads them). Nothing is checked here.
     */
    candidates(group: SheetGroup): Array<{ profile: SteelProfile; reading?: CandidateReading }> {
      if (!group.profile || !sheet || !fresh() || !resultsStore.results3D || stationDemandBasis().withheld) return [];
      const known = readings?.sheet === sheet ? readings.byGroup.get(group.key)?.byName : undefined;
      return familyByWeight(group.profile.family as ProfileFamily).map((profile) => {
        const r = known?.get(profile.name);
        return r ? { profile, reading: r } : { profile };
      });
    },

    /** Start reading the group's candidates while the page is idle, unless they are being read already. */
    readCandidates(group: SheetGroup): void {
      if (!group.profile || !sheet || !fresh() || !readable()) return;
      const had = readings?.sheet === sheet ? readings.byGroup.get(group.key) : undefined;
      if (had?.done || readingGroup === group.key) return;
      void readCandidates(sheet, group);
    },

    /** Stop reading the group's candidates: its picker is gone. What was read of a family not finished is dropped. */
    stopCandidates(groupKey: string): void {
      if (readingGroup !== groupKey) return;
      candidateRun++;
      reading = false;
      readingGroup = null;
      if (readings) { const byGroup = new Map(readings.byGroup); byGroup.delete(groupKey); readings = { sheet: readings.sheet, byGroup }; }
    },

    /** Put `profile` in the group. The sheet is out of date until it is recalculated. */
    changeProfile(group: SheetGroup, profile: SteelProfile): void {
      if (!group.profile || profile.name === group.profile.name) return;
      modelStore.batch(() => writeProfile(group.sectionId, group.elementIds, profile, !group.name));
      manual = [...manual.filter((m) => m.groupKey !== group.key), { groupKey: group.key, from: group.profile.name, to: profile.name, elementIds: group.elementIds }];
    },

    /** The unified plan read for the sheet on screen, or how far it has got. */
    get unify() { return unify && sheet && unify.sheet === sheet && fresh() ? unify : null; },

    /** Read a unified plan for the whole structure (`steel-sheets/unify.ts`). */
    planUnify(): void {
      if (!sheet || !fresh() || !readable() || busy) return;
      void planUnify(sheet);
    },

    discardUnify(): void { unifyRun++; unify = null; if (sheet && fresh() && readable()) void propose(sheet); },

    setUnifyCriteria(patch: Partial<UnifyCriteria>): void {
      const d = designData().steelSheets;
      patchOwnDesignData({ steelSheets: { ...d, unify: { ...d?.unify, ...patch } } });
      if (unify) { unifyRun++; unify = null; }
    },

    /** Put the unified plan in the model and keep it standing round after round, as one undo step. */
    async applyUnify(): Promise<void> {
      const plan = unify?.plan;
      if (!plan || busy || !fresh()) return;
      await paced({ rounds: true, edits: true }, async (pace) => {
        unifyRun++;
        unify = null;
        await finish(() => applyUnify(plan.code, solveAsCalculate, plan, undefined, proposalCriteria(), pace));
      });
    },

    /**
     * Give the members `ids` the catalogue profile `profile`, solve and check again, as one undo
     * step: a bulk change of the pieces picked in the sheet.
     */
    async assignProfile(ids: readonly number[], profile: SteelProfile): Promise<void> {
      if (busy || ids.length === 0) return;
      const live = ids.filter((id) => modelStore.elements.has(id));
      if (live.length === 0) return;
      await paced({ rounds: false, edits: true }, async (pace) => {
        modelStore.batch(() => writeProfile(modelStore.elements.get(live[0]!)!.sectionId, live, profile, false));
        fix = null;
        await pace.at('solving', 0);
        if (!(await solveAsCalculate())) { error = 'steelSheet.error.solveFailed'; return; }
        await check(pace);
      });
    },

    /**
     * Declare a role's typical end connection, or how the project's angles are loaded, as one undo
     * step; null clears it. The analysis does not read it: a sheet that was current is read again at
     * once on the same results.
     */
    setTypical(patch: { role: SteelRole; connection: TypicalConnection | null } | { angles: TypicalAngles | null }): Promise<void> {
      const current = sheet !== null && fresh() && readable();
      const d = { ...storedDesignData().steelSheets };
      if ('role' in patch) {
        const connections = { ...d.connections };
        if (patch.connection) connections[patch.role] = patch.connection; else delete connections[patch.role];
        d.connections = Object.keys(connections).length ? connections : undefined;
      } else d.angles = patch.angles ?? undefined;
      setDesignData({ ...storedDesignData(), steelSheets: d });
      if (busy) { recheck = true; return Promise.resolve(); }
      if (current) return this.verify();
      return Promise.resolve();
    },

    /** Change what a proposal must meet, and read the proposals again against the sheet on screen. */
    setCriteria(patch: { target?: number; maxDepth?: number; builtUp?: boolean; gapMm?: number }): void {
      const d = designData().steelSheets;
      const next = { ...d?.criteria, ...patch };
      if (patch.maxDepth !== undefined && !(patch.maxDepth > 0)) delete next.maxDepth;
      patchOwnDesignData({ steelSheets: { ...d, criteria: next } });
      if (sheet && fresh() && readable()) void propose(sheet);
    },

    /**
     * State how the pieces of `ids` are braced, as one undo step. The analysis does not read it: the
     * solve survives, and a sheet that was current is read again at once on the same results.
     */
    setBracing(ids: readonly number[], patch: BracingPatch): Promise<void> {
      const current = sheet !== null && fresh() && readable();
      const writes = bracingWrites(pieceRuns(modelStore.model as never, ids), (id) => modelStore.elements.get(id)?.bracing, patch);
      if (writes.size === 0) return Promise.resolve();
      modelStore.setSteelBracing(writes);
      return current ? this.verify() : Promise.resolve();
    },

    /** Declare how the cold-formed members `ids` are held and supported (CIRSOC 303), then check again. */
    setColdFormed(ids: readonly number[], d: import('../engine/codes/argentina/cirsoc303').ColdFormedDeclarations): Promise<void> {
      const current = sheet !== null && fresh() && readable();
      modelStore.setSteelCheckData('coldFormed', new Map(ids.map((id) => [id, d])));
      return current ? this.verify() : Promise.resolve();
    },

    clear(): void { paceRun++; progress = null; declinedAt = null; stopProposals(); unifyRun++; unify = null; candidateRun++; reading = false; readingGroup = null; readings = null; sheet = null; stamp = null; fix = null; manual = []; error = null; proposals = new Map(); },
  };
}

export const steelSheets = createSteelSheets();
