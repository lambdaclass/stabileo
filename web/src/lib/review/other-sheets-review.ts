import { t } from '../i18n';
import { otherTabLabel, type OtherTab } from '../other-sheets/tabs';
import { floorVibration } from '../store/floor-vibration';
import { jointsReport } from '../store/joint-typology';
import { CHECKED_SHEETS, elementRatio, elementStatus, refreshSheets, sheetElements, type CheckedSheet } from '../store/other-sheets.svelte';
import { usesNbrStability } from '../store/steel-demand-basis';
import { steelSheets } from '../store/steel-sheets.svelte';
import type { MemoriaElement } from '../report/memoria/types';
import type { SeniorItem } from './senior-review';

const NAMES_SHOWN = 6, REASONS_SHOWN = 3;
const list = (names: readonly string[]) => `${names.slice(0, NAMES_SHOWN).join(', ')}${names.length > NAMES_SHOWN ? ` +${names.length - NAMES_SHOWN}` : ''}`;
const sheetName = (s: CheckedSheet) => t(s === 'composite' ? 'mat.scope.composite' : otherTabLabel(s as OtherTab));
const members = (els: readonly MemoriaElement[]) => { const ids = els.flatMap((e) => { const m = /^m(\d+)$/.exec(e.id); return m ? [Number(m[1])] : []; }); return ids.length ? { elementIds: ids } : {}; };
const rowName = (r: MemoriaElement['rows'][number]) => [r.titleKey ? t(r.titleKey) : r.title, [r.code, r.clause].filter(Boolean).join(' ')].filter(Boolean).join(', ');
const reasons = (els: readonly MemoriaElement[], of: (r: MemoriaElement['rows'][number]) => boolean) =>
  [...new Set(els.flatMap((e) => [...e.rows].filter(of).sort((a, b) => (b.ratio ?? 0) - (a.ratio ?? 0)).map(rowName)))].slice(0, REASONS_SHOWN).join(' · ');
const r2 = (v: number) => Math.round(v * 100) / 100;

function sheetItems(sheet: CheckedSheet): SeniorItem[] {
  const all = sheetElements(sheet);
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
function jointItems(): SeniorItem[] {
  const all = jointsReport();
  if (!all.some((j) => j.kind)) return [];
  const fail = all.filter((j) => (j.worst ?? 0) > 1), open = all.filter((j) => !fail.includes(j) && (!j.kind || j.worst === null || j.unresolvedKey)), pass = all.length - fail.length - open.length;
  const name = t('desk.tab.joint'), nodes = (js: typeof all) => ({ nodeIds: js.map((j) => j.nodeId) }), out: SeniorItem[] = [];
  if (fail.length) out.push({ key: 'sheet-joints-fail', status: 'fail', title: `${name}: ${list(fail.map((j) => `N${j.nodeId}`))} · ${t('mat.state.fail')} (${r2(Math.max(...fail.map((j) => j.worst!)))})`, ...nodes(fail) });
  if (open.length) out.push({ key: 'sheet-joints-unread', status: 'pending', title: `${name}: ${list(open.map((j) => `N${j.nodeId}`))} · ${t('mat.state.none')}`, ...nodes(open) });
  if (pass) out.push({ key: 'sheet-joints-ok', status: fail.length || open.length ? 'info' : 'ok', title: `${name}: ${pass}/${all.length} ${t('mat.state.ok')}`, detail: t('rcSheets.testingNotice') });
  return out;
}

function vibrationItems(): SeniorItem[] {
  const sheet = steelSheets.sheet;
  if (!sheet || steelSheets.outOfDate || !usesNbrStability()) return [];
  const fail = floorVibration(sheet.pieces).filter((r) => r.verdict === 'fail');
  if (!fail.length) return [];
  return [{ key: 'sheet-vibration-fail', status: 'fail', title: `${t('vib.title')}: ${list([...new Set(fail.map((r) => r.level))])} · ${t('mat.state.fail')} (${r2(Math.max(...fail.map((r) => r.governing?.ratio ?? 0)))})`, elementIds: fail.flatMap((r) => r.secondaries.flat().flatMap((p) => p.elementIds)) }];
}

/** What the sheets besides the steel members' and the concrete's say of the solved model, as review items; empty when it is not solved. */
export function otherSheetItems(): SeniorItem[] {
  if (!refreshSheets()) return [];
  return [...CHECKED_SHEETS.flatMap(sheetItems), ...jointItems(), ...vibrationItems()];
}
