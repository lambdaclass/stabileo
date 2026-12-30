import { t } from '../i18n';
import { otherTabLabel, type OtherTab } from '../other-sheets/tabs';
import { floorVibration, type FloorVibrationRow } from '../store/floor-vibration';
import { jointDesignStore } from '../store/joint-design.svelte';
import { jointState, steelJoints } from '../store/joint-typology';
import { materialCheckSteps, otherMaterialMembers } from '../store/material-check.svelte';
import { modelStore } from '../store/model.svelte';
import { CHECKED_SHEETS, elementRatio, elementStatus, sheetElements, type CheckedSheet } from '../store/other-sheets.svelte';
import { resultsStore } from '../store/results.svelte';
import { specialPanelSteps, type SpecialPanel } from '../store/special-floors';
import { usesNbrStability } from '../store/steel-demand-basis';
import { steelSheets } from '../store/steel-sheets.svelte';
import type { MemoriaElement } from '../report/memoria/types';
import type { SheetPiece } from '../steel-sheets/sheet';
import type { StepsDone } from './concrete-review';
import type { SeniorItem } from './senior-review';

const NAMES_SHOWN = 6, REASONS_SHOWN = 3;
/** Each step of members reads the forces of the whole model again, so they are few: this many at most, of this many members at least. */
const MEMBER_STEPS = 12, MEMBERS_A_STEP = 240;
const list = (names: readonly string[]) => `${names.slice(0, NAMES_SHOWN).join(', ')}${names.length > NAMES_SHOWN ? ` +${names.length - NAMES_SHOWN}` : ''}`;
const sheetName = (s: CheckedSheet) => t(s === 'composite' ? 'mat.scope.composite' : otherTabLabel(s as OtherTab));
const members = (els: readonly MemoriaElement[]) => { const ids = els.flatMap((e) => { const m = /^m(\d+)$/.exec(e.id); return m ? [Number(m[1])] : []; }); return ids.length ? { elementIds: ids } : {}; };
const rowName = (r: MemoriaElement['rows'][number]) => [r.titleKey ? t(r.titleKey) : r.title, [r.code, r.clause].filter(Boolean).join(' ')].filter(Boolean).join(', ');
const reasons = (els: readonly MemoriaElement[], of: (r: MemoriaElement['rows'][number]) => boolean) =>
  [...new Set(els.flatMap((e) => [...e.rows].filter(of).sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0)).map(rowName)))].slice(0, REASONS_SHOWN).join(' · ');
const r2 = (v: number) => Math.round(v * 100) / 100;

function sheetItems(sheet: CheckedSheet, panels: readonly SpecialPanel[]): SeniorItem[] {
  const all = sheetElements(sheet, panels);
  if (!all.length) return [];
  const of = (...s: string[]) => all.filter((e) => s.includes(elementStatus(e))), fail = of('fail'), none = of('notVerified', 'unsupported'), pass = of('ok', 'nearLimit').length;
  const name = sheetName(sheet), out: SeniorItem[] = [];
  if (fail.length) {
    const worst = Math.max(...fail.map((e) => elementRatio(e) ?? 0));
    out.push({ key: `sheet-${sheet}-fail`, status: 'fail', title: `${name}: ${list(fail.map((e) => e.name))} · ${t('mat.state.fail')} (${r2(worst)})`, detail: reasons(fail, (r) => r.status === 'fail'), ...members(fail) });
  }
  if (none.length) out.push({ key: `sheet-${sheet}-unread`, status: 'pending', title: `${name}: ${list(none.map((e) => e.name))} · ${t('mat.state.none')}`, detail: reasons(none, (r) => r.status === 'notVerified' || r.status === 'unsupported'), ...members(none) });
  if (pass) out.push({ key: `sheet-${sheet}-ok`, status: fail.length || none.length ? 'info' : 'ok', title: `${name}: ${pass}/${all.length} ${t('mat.state.ok')}`, detail: t('rcSheets.testingNotice') });
  return out;
}

/** The steel joints, once some have a typology: the ones that fail, the ones with none or unresolved, and how many pass. */
function jointItems(all: ReadonlyArray<ReturnType<typeof jointState>>): SeniorItem[] {
  if (!all.some((j) => j.kind)) return [];
  const fail = all.filter((j) => (j.worst ?? 0) > 1), open = all.filter((j) => !fail.includes(j) && (!j.kind || j.worst === null || j.unresolvedKey)), pass = all.length - fail.length - open.length;
  const name = t('desk.tab.joint'), nodes = (js: typeof all) => ({ nodeIds: js.map((j) => j.nodeId) }), out: SeniorItem[] = [];
  if (fail.length) out.push({ key: 'sheet-joints-fail', status: 'fail', title: `${name}: ${list(fail.map((j) => `N${j.nodeId}`))} · ${t('mat.state.fail')} (${r2(Math.max(...fail.map((j) => j.worst!)))})`, ...nodes(fail) });
  if (open.length) out.push({ key: 'sheet-joints-unread', status: 'pending', title: `${name}: ${list(open.map((j) => `N${j.nodeId}`))} · ${t('mat.state.none')}`, ...nodes(open) });
  if (pass) out.push({ key: 'sheet-joints-ok', status: fail.length || open.length ? 'info' : 'ok', title: `${name}: ${pass}/${all.length} ${t('mat.state.ok')}`, detail: t('rcSheets.testingNotice') });
  return out;
}

/** The steel floors to read for walking, a level each with the columns its bays stand on; none when the sheet is not read or its code is not NBR. */
function floorsToRead(): SheetPiece[][] {
  const sheet = steelSheets.sheet;
  if (!sheet || steelSheets.outOfDate || !usesNbrStability()) return [];
  const beams = sheet.pieces.filter((p) => p.role === 'beam'), rest = sheet.pieces.filter((p) => p.role !== 'beam');
  return [...new Set(beams.map((p) => p.level ?? ''))].map((level) => [...rest, ...beams.filter((p) => (p.level ?? '') === level)]);
}

function vibrationItems(rows: readonly FloorVibrationRow[]): SeniorItem[] {
  const fail = rows.filter((r) => r.verdict === 'fail');
  if (!fail.length) return [];
  return [{ key: 'sheet-vibration-fail', status: 'fail', title: `${t('vib.title')}: ${list([...new Set(fail.map((r) => r.level))])} · ${t('mat.state.fail')} (${r2(Math.max(...fail.map((r) => r.governing?.ratio ?? 0)))})`, elementIds: fail.flatMap((r) => r.secondaries.flat().flatMap((p) => p.elementIds)) }];
}

/**
 * What the sheets besides the steel members' and the concrete's say of the solved model, as review
 * items, read a few members, a sheet, a joint or a floor a step; empty when it is not solved, null
 * when the model or its results changed between two steps.
 */
export function* otherSheetSteps(): Generator<StepsDone, SeniorItem[] | null> {
  const solved = resultsStore.results3D, epoch = modelStore.loadEpoch;
  if (!solved) return [];
  const gone = () => resultsStore.results3D !== solved || modelStore.loadEpoch !== epoch;
  const typed = typedJoints(), floors = floorsToRead(), after = CHECKED_SHEETS.length + typed.length + floors.length;
  let members = 0;
  const checks = materialCheckSteps(Math.max(MEMBERS_A_STEP, Math.ceil(otherMaterialMembers().length / MEMBER_STEPS)));
  for (;;) {
    const r = checks.next();
    if (r.done) { if ('refused' in r.value) return []; break; }
    members = r.value.total;
    yield { done: r.value.done, total: members + after };
    if (gone()) return null;
  }
  let done = members;
  const total = members + after, items: SeniorItem[] = [], states: Array<ReturnType<typeof jointState>> = [], rows: FloorVibrationRow[] = [];
  const slabs = specialPanelSteps();
  let panels: SpecialPanel[] = [];
  for (;;) {
    const r = slabs.next();
    if (r.done) { panels = r.value; break; }
    yield { done, total };
    if (gone()) return null;
  }
  for (const sheet of CHECKED_SHEETS) { yield { done: done++, total }; if (gone()) return null; items.push(...sheetItems(sheet, panels)); }
  for (const j of typed) { yield { done: done++, total }; if (gone()) return null; states.push(jointState(j)); }
  for (const floor of floors) { yield { done: done++, total }; if (gone()) return null; rows.push(...floorVibration(floor)); }
  return [...items, ...jointItems(states), ...vibrationItems(rows)];
}

const typedJoints = () => { const joints = steelJoints(); return joints.some((j) => jointDesignStore.choicesFor(j.nodeId).typology) ? joints : []; };

/** Whether those sheets have members, joints or steel floors of this model to read, told without reading them. */
export function otherSheetsToRead(): boolean {
  return !!resultsStore.results3D && (otherMaterialMembers().length > 0 || typedJoints().length > 0 || floorsToRead().length > 0);
}

/** `otherSheetSteps` in one go. */
export function otherSheetItems(): SeniorItem[] {
  const steps = otherSheetSteps();
  for (;;) { const r = steps.next(); if (r.done) return r.value ?? []; }
}
