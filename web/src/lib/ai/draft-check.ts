import { t } from '../i18n';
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

/** The model's own checks on a draft before it is applied: errors first, each kind of finding once. */
export function draftFindings(): DraftFinding[] {
  const serious = modelChecks().filter((d) => d.severity === 'error' || d.severity === 'warning');
  return groupDiagnostics(serious)
    .map((g) => ({
      severity: g.first.severity as DraftFinding['severity'],
      text: text(g.first.message),
      count: g.items.length,
      elementIds: [...new Set(g.items.flatMap((d) => d.elementIds ?? []))],
      nodeIds: [...new Set(g.items.flatMap((d) => d.nodeIds ?? []))],
    }))
    .sort((a, b) => (a.severity === b.severity ? 0 : a.severity === 'error' ? -1 : 1));
}
