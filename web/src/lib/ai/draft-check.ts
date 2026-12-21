import { t, tp } from '../i18n';
import { localizeEngineText } from '../i18n/engine-text';
import { groupDiagnostics, modelChecks, withoutIssueRef } from '../pro/diagnostics-list';

export interface DraftFinding {
  severity: 'error' | 'warning';
  text: string;
  count: number;
  elementIds: number[];
  nodeIds: number[];
}

const text = (message: string) => withoutIssueRef(t(message) !== message ? t(message) : localizeEngineText(message));

let refused: readonly string[] = [];
let wrong: readonly string[] = [];

/** What placing the last draft left out or changed (a slab with no panel, a stair put as loads), as its placer said it; `problems`, where the building is other than asked. */
export function noteRefused(list: readonly string[], problems: readonly string[] = []): void { refused = list; wrong = problems; }

/** The model's own checks on a draft before it is applied, and for a building what placing it left out: errors first, each kind of finding once. */
export function draftFindings(building = false): DraftFinding[] {
  const serious = modelChecks().filter((d) => d.severity === 'error' || d.severity === 'warning');
  const left: DraftFinding[] = building && refused.length ? [{ severity: 'warning', text: tp('ai.draft.refused', { n: refused.length, list: refused.join('; ') }), count: refused.length, elementIds: [], nodeIds: [] }] : [];
  if (building && wrong.length) left.unshift({ severity: 'error', text: tp('ai.draft.notAsAsked', { n: wrong.length, list: wrong.join('; ') }), count: wrong.length, elementIds: [], nodeIds: [] });
  const checks = groupDiagnostics(serious).map((g): DraftFinding => ({
    severity: g.first.severity as DraftFinding['severity'],
    text: text(g.first.message),
    count: g.items.length,
    elementIds: [...new Set(g.items.flatMap((d) => d.elementIds ?? []))],
    nodeIds: [...new Set(g.items.flatMap((d) => d.nodeIds ?? []))],
  }));
  return [...left, ...checks].sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1));
}
