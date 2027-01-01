/**
 * Shed options side by side, each as it would be built: placed with its loads, solved, sized by the
 * steel sheet in the project's code (its «adopt the proposals» on every group, `adoptEvery`) and
 * weighed. The canvas, its undo history and the steel sheet on screen are put back when it ends; an
 * option starts from the canvas's history and keeps nothing another option read or changed.
 */
import { combinationsHold } from '../store/combination-gaps.svelte';
import { nextTurn } from '../utils/page-turn';
import { modelStore } from '../store/model.svelte';
import { tabManager } from '../store/tabs.svelte';
import { historyStore, type ModelSnapshot } from '../store/history.svelte';
import { uiStore } from '../store/ui.svelte';
import { showGravityCases } from '../store/gravity-cases-view';
import { hydrateProjectProvenance } from '../store/project-provenance';
import { stationDemandBasis } from '../store/active-results';
import { runGlobalSolve } from '../engine/live-calc';
import { placeGenerated } from '../ai/generated-place';
import { deflectionChecks } from '../store/serviceability';
import { proposalCriteria, solveAsCalculate, steelSheetCode, steelSheets } from '../store/steel-sheets.svelte';
import { adoptEvery, type FixStage, type Pace } from '../steel-sheets/fix';
import type { SteelSheetCode } from '../steel-sheets/codes';
import { countsOnStays } from '../engine/steel/flange-bracing';
import { heldOnStaysAlone } from '../steel-sheets/missing';
import { steelCoverage } from './senior-review';
import { plainDeepCopy } from '../utils/plain-deep-copy';
import { t } from '../i18n';
import type { CompareSpec } from '../ai/capabilities/compare';
import type { GeneratedSpec } from '../ai/capabilities/parametric';
import type { TrussParams } from '../engine/generators/truss-topology';
import { hasRoof, roofDeflectionN, wholeDivisor } from './roof-deflection';

/** Why the steel sheet could not size an option: its profiles stay the generator's, unchecked. */
export type Unsized = 'solveFailed' | 'withheld' | 'nothingChecked';

export interface OptionResult {
  label: string;
  summary: string;
  kg: number;
  /** Steel per square metre of plan. */
  perM2: number | null;
  /** The code the steel sheet sized and checked the option to; null where it could not run on it. */
  code: SteelSheetCode | null;
  /** The highest ratio the sheet read, only when it verified every steel member. */
  worst: number | null;
  /** The largest deflection as L/n, and the limit it is read against. */
  deflection: { n: number; limit: number } | null;
  /** A limit was asked for and the deflection could not be read against it. */
  deflectionUnread?: true;
  /** The sheet verified every steel member: none fails and none is left to confirm. */
  converged: boolean;
  /** Sections still failing that no profile of their family makes pass. */
  unresolved: string[];
  /** Steel members the sheet could not verify: data to declare, second order, out of its scope, left out. */
  pending: number;
  /** Joints and distinct profiles of the option sized, for the other objectives; a comparison kept from before has neither. */
  joints?: number;
  profiles?: number;
  unsized?: Unsized;
  /** It counts on stays that are not in its model: whether they are all the sheet leaves to confirm. */
  onStays?: 'only' | 'also';
  /** The option sized, as the canvas would hold it. */
  snapshot: ModelSnapshot;
}

/** What the chat shows of an option: everything but its model. */
export type OptionRow = Omit<OptionResult, 'snapshot'>;

export interface SheetProgress { stage: FixStage; round: number; done: number; total: number }

export interface CompareProgress { option: number; total: number; label: string; sizing: SheetProgress | null }

export function distinctProfiles(s: ModelSnapshot): number {
  const used = new Set(s.elements.map(([, e]) => e.sectionId));
  return new Set(s.sections.filter(([id]) => used.has(id)).map(([, x]) => x.name)).size;
}

/** Steel weight of the model's members, kg. */
export function steelWeightKg(): number {
  let kg = 0;
  for (const e of modelStore.elements.values()) {
    const sec = modelStore.sections.get(e.sectionId), mat = modelStore.materials.get(e.materialId);
    if (!sec?.a || !mat?.fy || mat.fy <= 80) continue;
    const a = modelStore.nodes.get(e.nodeI), b = modelStore.nodes.get(e.nodeJ);
    if (!a || !b) continue;
    kg += (sec.a * (mat.rho ?? 77) * 1000) / 9.80665 * Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0));
  }
  return kg;
}

function planArea(): number | null {
  const nodes = [...modelStore.nodes.values()];
  if (!nodes.length) return null;
  const xs = nodes.map((n) => n.x), ys = nodes.map((n) => n.y);
  const area = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
  return area > 1 ? area : null;
}

/** The roof's between its bearings; for a structure with no roof, the worst member's against its rule. */
function optionDeflection(spec: GeneratedSpec, limit: number): OptionResult['deflection'] {
  try {
    if (hasRoof(spec)) {
      const n = roofDeflectionN(spec);
      return n === null ? null : { n, limit };
    }
    const rows = [...deflectionChecks().rows.values()];
    if (!rows.length) return null;
    const w = rows.reduce((a, b) => (b.check.ratio > a.check.ratio ? b : a));
    return w.check.deltaTotal > 0 ? { n: wholeDivisor(w.check.limitLength / w.check.deltaTotal), limit: w.check.limitDivisor } : null;
  } catch {
    return null;
  }
}

/** Another project was opened while an option was being read: nothing of the comparison may touch it. */
class Replaced extends Error {}

const WORK_MS = 50;

/** The sheet's run on an option, the page drawing between slices; it stops once a project other than the option is loaded. */
function paceFor(epoch: () => number, report: (p: SheetProgress) => void): Pace {
  let at: { stage: FixStage; round: number } = { stage: 'checking', round: 0 };
  const alive = () => { if (modelStore.loadEpoch !== epoch()) throw new Replaced(); };
  return {
    async at(stage, round) {
      alive();
      at = { stage, round };
      report({ ...at, done: 0, total: 0 });
      await nextTurn();
      alive();
    },
    async run(it) {
      let r = it.next();
      for (;;) {
        const until = performance.now() + WORK_MS;
        let seen = r.done ? undefined : r.value;
        while (!r.done && performance.now() < until) { r = it.next(); if (!r.done && r.value) seen = r.value; }
        if (r.done) return r.value;
        if (seen) report({ ...at, done: seen.done, total: seen.total });
        await nextTurn();
        alive();
      }
    },
  };
}

async function sizeOption(pace: Pace): Promise<Pick<OptionResult, 'code' | 'worst' | 'converged' | 'unresolved' | 'pending' | 'unsized' | 'onStays'>> {
  const counts = [...modelStore.elements.values()].some((e) => countsOnStays(e.bracing));
  const none = { code: null, worst: null, converged: false, unresolved: [], pending: 0, ...(counts ? { onStays: 'also' as const } : {}) };
  if (!(await solveAsCalculate())) return { ...none, unsized: stationDemandBasis().withheld ? 'withheld' : 'solveFailed' };
  const code = steelSheetCode();
  const run = await adoptEvery(code, solveAsCalculate, undefined, proposalCriteria(), pace);
  if (run.stopped === 'nothingChecked') return { ...none, code, unsized: 'nothingChecked' };
  if (run.stopped === 'solveFailed') return { ...none, code, unsized: 'solveFailed' };
  const coverage = steelCoverage(run.sheet);
  const failing = run.sheet.groups.filter((g) => g.verdict === 'fail').map((g) => g.sectionName);
  const converged = run.stopped === 'verified' && coverage.fail === 0 && coverage.pending === 0 && !combinationsHold();
  const worst = converged ? Math.max(0, ...run.sheet.groups.map((g) => g.ratio ?? 0)) : null;
  const held = run.sheet.groups.flatMap((g) => g.members).filter((m) => m.verdict !== 'fail' && (m.verdict !== 'ok' || m.ratio === null));
  const alone = held.length === coverage.pending && held.every(heldOnStaysAlone) && !combinationsHold();
  return { code, worst, converged, unresolved: [...new Set(failing)], pending: coverage.pending, ...(counts ? { onStays: alone ? 'only' as const : 'also' as const } : {}) };
}

export async function runComparison(spec: CompareSpec, onProgress: (p: CompareProgress) => void, onOption?: (r: OptionResult) => void): Promise<OptionResult[]> {
  if (steelSheets.busy) throw new Error(t('ai.steel.busy'));
  const saved = plainDeepCopy(modelStore.snapshot()) as ModelSnapshot;
  const stacks = historyStore.getStacks();
  // Placing an option shows its gravity cases: the canvas's own choice comes back with its model.
  const visible = uiStore.visibleLoadCases3D;
  const hadModel = modelStore.elements.size > 0;
  const out: OptionResult[] = [];
  const release = tabManager.holdActiveTab();
  let own = modelStore.loadEpoch;
  let replaced = false;
  try {
    for (const [k, o] of spec.options.entries()) {
      onProgress({ option: k + 1, total: spec.options.length, label: o.label, sizing: null });
      if (modelStore.loadEpoch !== own) throw new Replaced();
      historyStore.setStacks([...stacks.undo], [...stacks.redo], [...stacks.undoKinds], [...stacks.redoKinds]);
      placeGenerated(o.spec, new Date().toISOString());
      own = modelStore.loadEpoch;
      const sized = await sizeOption(paceFor(() => own, (g) => onProgress({ option: k + 1, total: spec.options.length, label: o.label, sizing: g })));
      const kg = steelWeightKg();
      const area = planArea() ?? (o.spec.spacingM ? (o.spec.params as TrussParams).spanM * o.spec.spacingM : null);
      const limit = spec.deflectionLimit ?? 0, deflection = sized.unsized ? null : optionDeflection(o.spec, limit);
      const snapshot = plainDeepCopy(modelStore.snapshot()) as ModelSnapshot;
      out.push({
        label: o.label, summary: o.summary, kg, perM2: area ? kg / area : null,
        ...sized, joints: snapshot.nodes.length, profiles: distinctProfiles(snapshot),
        deflection, ...(limit > 0 && !deflection ? { deflectionUnread: true as const } : {}),
        snapshot,
      });
      onOption?.(out.at(-1)!);
    }
  } catch (e) {
    if (!(e instanceof Replaced)) throw e;
    replaced = true;
  } finally {
    if (!replaced) {
      modelStore.restore(saved);
      // Placing an option starts a new project, which forgets the canvas's hand-edit marks and exports: `restore` leaves them to this.
      hydrateProjectProvenance(saved);
      historyStore.setStacks(stacks.undo, stacks.redo, stacks.undoKinds, stacks.redoKinds);
      uiStore.visibleLoadCases3D = visible;
    }
    release();
    if (!replaced && hadModel) await runGlobalSolve();
  }
  if (replaced) throw new Error(t('compare.replaced'));
  return out;
}

export const overDeflection = (r: Pick<OptionRow, 'deflection'>): boolean => !!r.deflection?.limit && r.deflection.n < r.deflection.limit;

export const passes = (r: OptionRow): boolean => r.converged && !r.unresolved.length && !r.unsized && !r.pending && !r.deflectionUnread && !overDeflection(r);

/** The lightest option that passes: the one to recommend. */
export function lightestSound(results: readonly OptionResult[]): number {
  let best = -1;
  results.forEach((r, k) => {
    if (passes(r) && (best < 0 || r.kg < results[best]!.kg)) best = k;
  });
  return best;
}

/** Take an option onto the canvas, in one undo step, and solve it. */
export async function takeOption(r: OptionResult): Promise<void> {
  modelStore.batch(() => modelStore.restore(plainDeepCopy(r.snapshot) as ModelSnapshot));
  showGravityCases();
  await runGlobalSolve();
}
