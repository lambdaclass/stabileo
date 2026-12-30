/**
 * Like members of the sheets on one arrangement of bars (`rc-sheets/unify.ts`), on request and in
 * steps. The arrangements proposed are designed with the whole structure, as if adopted: a member
 * that would not verify gets its own back, and where the one failing is another (a joint, the
 * footing under a column) those changed on its storey do. The plan shown is always the last one
 * designed, so what is adopted is what was verified.
 */
import { decimalFor, makeFmt } from '../rc-sheets/format';
import { i18n } from '../i18n';
import { changedItems, DEFAULT_UNIFY_EXTRA, kindsOf, MAX_UNIFY_EXTRA, unifyItems, unifyTypes, UNIFY_FAMILIES, type UnifyFamily, type UnifyItem, type UnifyType } from '../rc-sheets/unify';
import { bendingSchedule } from '../rc-sheets/schedule/schedule';
import { verifies, type Adopted, type RowStatus } from '../rc-sheets/types';
import { designData } from './design-data';
import { nextFrame } from './mesh-progress.svelte';
import { adoptTogether, editedKeys, liveAdopted, rcSheetsData, sheetCode, trialRowsSteps, type SheetRows } from './rc-sheets.svelte';
import { foundationSystem } from './rc-sheets-footings';
import { rowsCode } from './rc-sheets-schedule';
import { verifiedRows } from './rc-sheets-verified';
import { currentSheetRows } from './rc-sheets-view.svelte';

/** The bars of the project: distinct marks to bend, and their weight, kg. */
export interface UnifyCount { kinds: number; marks: number; kg: number }

export interface UnifyPlan {
  /** The rows it was made from: once they change it cannot be adopted. */
  rows: SheetRows;
  types: UnifyType[];
  adopted: Record<string, Adopted>;
  changed: number;
  /** Members given back their own bars because the structure would not verify with the shared ones. */
  givenBack: number;
  rounds: number;
  before: UnifyCount; after: UnifyCount;
}

const MAX_ROUNDS = 8;
const MARGINS = [1, 0.5, 0.2] as const;

class UnifyRun {
  progress = $state<{ round: number; done: number; total: number } | null>(null);
  plan = $state.raw<UnifyPlan | null>(null);
  extra = $state(DEFAULT_UNIFY_EXTRA);
  setExtra(x: number): void { if (Number.isFinite(x)) this.extra = Math.min(MAX_UNIFY_EXTRA, Math.max(0, x)); }
}
export const sheetsUnify = new UnifyRun();

interface Judged { key: string; level?: string | undefined; status: RowStatus }
const judged = (rows: SheetRows): Judged[] =>
  [...rows.line, ...rows.beam, ...rows.column, ...rows.slab, ...rows.wall, ...rows.punching, ...rows.footing, ...rows.stair].map((r) => ({ key: r.key, level: r.level, status: r.status }));

function countOf(rows: SheetRows, items: ReadonlyArray<{ set: string; adopted: Adopted }>): UnifyCount {
  const dd = designData();
  const s = bendingSchedule(verifiedRows(rows), { code: rowsCode(rows), slabCover: dd.covers.slab, endZones: dd.columnEndZones === true, waste: 0, scope: 'project' });
  return { kinds: kindsOf(items), marks: s.rows.length, kg: s.total.kg };
}

/** The members of `changed` to give back, for a row that verified before and would not now. */
export function toGiveBack(broken: readonly Judged[], changed: readonly UnifyItem[]): Set<string> {
  const out = new Set<string>();
  for (const b of broken) {
    const itself = changed.filter((it) => it.key === b.key);
    const near = itself.length ? itself : changed.filter((it) => it.level === b.level);
    for (const it of near.length ? near : changed) out.add(it.key);
  }
  return out;
}

const familiesNow = (): UnifyFamily[] => UNIFY_FAMILIES.filter((f) => f !== 'footing' || foundationSystem(rcSheetsData()) !== null);

type UnifySteps = Generator<{ round: number; done: number; total: number }, UnifyPlan | null, void>;

const better = (a: UnifyPlan | null, b: UnifyPlan | null): UnifyPlan | null => {
  if (!a || !b) return a ?? b;
  return b.after.kinds < a.after.kinds || (b.after.kinds === a.after.kinds && b.after.kg < a.after.kg) ? b : a;
};

/**
 * The plan, a step at a time; null where no two members can share their bars. Joining all that `extra`
 * allows can leave members that do not verify and go back to their own bars, fewer shared than a
 * smaller extra gives: those are tried too and the best is kept.
 */
export function* unifyPlanSteps(rows: SheetRows, extra: number): UnifySteps {
  let best: UnifyPlan | null = null, round = 0;
  for (const share of MARGINS) {
    const steps = planAt(rows, extra * share);
    let plan: UnifyPlan | null;
    try {
      for (;;) {
        const r = steps.next();
        if (r.done) { plan = r.value; break; }
        yield { ...r.value, round: round + r.value.round };
      }
    } finally {
      steps.return(null);
    }
    best = better(best, plan);
    if (plan && !plan.givenBack) break;
    round += plan ? plan.rounds : 1;
  }
  return best;
}

function* planAt(rows: SheetRows, extra: number): UnifySteps {
  const fmt = makeFmt(decimalFor(i18n.locale));
  const items = unifyItems(rows, editedKeys(), familiesNow());
  const own = new Map(items.map((it) => [it.key, it.own]));
  const live = liveAdopted(rcSheetsData(), sheetCode());
  const stood = new Set(judged(rows).filter((r) => verifies(r.status)).map((r) => r.key));
  const back = new Set<string>();
  for (let round = 1; round <= MAX_ROUNDS; round++) {
    const free = items.filter((it) => !back.has(it.key));
    const types = unifyTypes(free, extra);
    const changed = changedItems(types);
    if (!changed.length) return null;
    const adopted = { ...Object.fromEntries(own), ...Object.fromEntries(types.flatMap((x) => x.items.map((it) => [it.key, x.adopted]))) };
    const steps = trialRowsSteps(fmt, { ...live, ...adopted });
    let after: SheetRows;
    try {
      for (;;) {
        const r = steps.next();
        if (r.done) { after = r.value; break; }
        yield { round, done: r.value.done, total: r.value.total };
      }
    } finally {
      steps.return(undefined as never);
    }
    const broken = judged(after).filter((r) => stood.has(r.key) && !verifies(r.status));
    if (!broken.length) {
      const held = items.filter((it) => back.has(it.key));
      return {
        rows, types, adopted, changed: changed.length, givenBack: back.size, rounds: round,
        before: countOf(rows, items.map((it) => ({ set: it.set, adopted: it.own }))),
        after: countOf(after, [...types.flatMap((x) => x.items.map((it) => ({ set: it.set, adopted: x.adopted }))), ...held.map((it) => ({ set: it.set, adopted: it.own }))]),
      };
    }
    for (const key of toGiveBack(broken, changed)) back.add(key);
  }
  return null;
}

let runId = 0;

/** Make the plan, letting the page draw between steps; the newest run wins. */
export async function planUnify(rows: SheetRows): Promise<'done' | 'nothing' | 'stopped'> {
  if (!currentSheetRows(rows)) return 'stopped';
  const id = ++runId;
  sheetsUnify.plan = null;
  sheetsUnify.progress = { round: 1, done: 0, total: 1 };
  const steps = unifyPlanSteps(rows, sheetsUnify.extra);
  try {
    await nextFrame();
    let last = performance.now();
    for (;;) {
      if (id !== runId || !currentSheetRows(rows)) return 'stopped';
      const r = steps.next();
      if (r.done) { sheetsUnify.plan = r.value; return r.value ? 'done' : 'nothing'; }
      if (performance.now() - last > 30) {
        sheetsUnify.progress = r.value;
        await nextFrame();
        last = performance.now();
      }
    }
  } finally {
    steps.return(null);
    if (id === runId) sheetsUnify.progress = null;
  }
}

/** Stop the run in course and let the plan go. */
export function dropUnify(): void {
  runId++;
  sheetsUnify.progress = null;
  sheetsUnify.plan = null;
}

/** Adopt the plan, one undo step; false where the rows it was made from are no longer those shown. */
export function applyUnify(): boolean {
  const plan = sheetsUnify.plan;
  if (!plan || !currentSheetRows(plan.rows)) return false;
  adoptTogether(plan.adopted);
  dropUnify();
  return true;
}
