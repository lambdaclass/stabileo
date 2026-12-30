/**
 * What the person has selected, for the AI: each member as it is (section, length, ends), as it
 * works (its forces), and what the steel sheet read of it, only while that sheet is current on the
 * model and results on screen. Nothing is checked here: a member the sheet has not read is not
 * verified, and the AI is told so.
 */
import { combinationsHold } from '../store/combination-gaps.svelte';
import { modelStore } from '../store/model.svelte';
import { resultsStore } from '../store/results.svelte';
import { uiStore } from '../store/ui.svelte';
import { steelSheets } from '../store/steel-sheets.svelte';
import { steelLeftOut, type SteelSheet } from '../steel-sheets/sheet';
import { pendingKind } from '../steel-sheets/missing';
import { materialFamilyOf } from '../model/material-family';
import { catalogueGradeFamily } from '../engine/steel/grade-family';
import { MAX_SELECTED, type SelectedMember, type SelectedSteel, type SelectionContext } from './selection-prompt';

export { selectionSection, type SelectionContext } from './selection-prompt';

/** What the selection reads of the steel sheet store. */
export interface SheetReading { readonly sheet: SteelSheet | null; readonly outOfDate: boolean }

const r = (v: number, d = 2) => Math.round(v * 10 ** d) / 10 ** d;

const LEFT_OUT: Record<string, string> = { composite: 'composite member', variable: 'variable section', notDesigned: 'not a designed member' };

function familyOf(id: number): 'steel' | 'concrete' | null {
  const e = modelStore.elements.get(id);
  const m = e && modelStore.materials.get(e.materialId);
  if (!m) return null;
  const f = materialFamilyOf(m as never, catalogueGradeFamily).family;
  if (f === 'steel' && (m.fy ?? 0) > 80) return 'steel';
  return f === 'concrete' ? 'concrete' : null;
}

function steelOf(id: number, read: SheetReading, leftOut: () => ReadonlyMap<number, string>): SelectedSteel {
  const sheet = read.sheet && !read.outOfDate ? read.sheet : null;
  const m = sheet?.groups.flatMap((g) => g.members).find((x) => x.elementId === id);
  if (sheet && m) {
    if (m.verdict === 'ok' && combinationsHold()) return { state: 'pending', code: sheet.code, reason: 'other' };
    if ((m.verdict === 'ok' || m.verdict === 'fail') && m.ratio !== null) {
      const g = m.governing;
      return { state: 'checked', code: sheet.code, verdict: m.verdict, ratio: r(m.ratio, 3), governs: g ? `${g.title}${g.clause ? ` (${g.clause})` : ''}` : 'the largest ratio' };
    }
    const kind = pendingKind(m);
    return { state: 'pending', code: sheet.code, reason: kind === 'stability' ? 'other' : kind };
  }
  const why = leftOut().get(id);
  if (why) return { state: 'leftOut', reason: LEFT_OUT[why] ?? why };
  return { state: 'unchecked', outOfDate: !!read.sheet && read.outOfDate };
}

/** The selection, or null when nothing is selected. */
export function selectionContext(read: SheetReading = steelSheets): SelectionContext | null {
  const ids = [...uiStore.selectedElements].filter((id) => modelStore.elements.has(id));
  const nodes = [...uiStore.selectedNodes].filter((id) => modelStore.nodes.has(id));
  if (!ids.length && !nodes.length) return null;
  const forces = new Map((resultsStore.results3D?.elementForces ?? []).map((f) => [f.elementId, f]));
  let leftOut: Map<number, string> | null = null;
  const leftOutNow = () => (leftOut ??= new Map(steelLeftOut().map((x) => [x.elementId, x.reason])));
  const members = ids.slice(0, MAX_SELECTED).map((id): SelectedMember => {
    const e = modelStore.elements.get(id)!;
    const a = modelStore.nodes.get(e.nodeI)!, b = modelStore.nodes.get(e.nodeJ)!;
    const f = forces.get(id);
    const family = familyOf(id);
    return {
      id, section: modelStore.sections.get(e.sectionId)?.name ?? '?', type: e.type,
      length: r(Math.hypot(b.x - a.x, b.y - a.y, (b.z ?? 0) - (a.z ?? 0))), nodes: [e.nodeI, e.nodeJ],
      ...(e.behaviour ? { behaviour: e.behaviour } : {}),
      ...(f ? { forces: {
        nMax: r(Math.max(f.nStart, f.nEnd)), nMin: r(Math.min(f.nStart, f.nEnd)),
        my: r(Math.max(Math.abs(f.myStart), Math.abs(f.myEnd))), mz: r(Math.max(Math.abs(f.mzStart), Math.abs(f.mzEnd))),
        v: r(Math.max(Math.abs(f.vyStart), Math.abs(f.vyEnd), Math.abs(f.vzStart), Math.abs(f.vzEnd))),
      } } : {}),
      ...(family === 'steel' ? { steel: steelOf(id, read, leftOutNow) } : family === 'concrete' ? { concrete: true as const } : {}),
    };
  });
  return { members, nodes: nodes.slice(0, 40), more: Math.max(0, ids.length - MAX_SELECTED) };
}
