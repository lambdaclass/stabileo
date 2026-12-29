import { t, tp } from '../i18n';
import { localizeEngineText } from '../i18n/engine-text';
import { groupDiagnostics, modelChecks, withoutIssueRef } from '../pro/diagnostics-list';
import { reviewDraft, reviewLines } from '../pro/ai-building/draft-review';
import { magnitudeFindings } from './draft-magnitudes';
import { heldLoadFindings } from './draft-held-loads';

export interface DraftFinding {
  /** `info` says what was not checked: nothing to fix, so it is neither counted nor sent to the AI. */
  severity: 'error' | 'warning' | 'info';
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

/** The compact review of a drafted building: what the engine proves first, as errors; what only looks wrong, as warnings. */
function reviewFindings(): DraftFinding[] {
  const r = reviewDraft();
  const lines = reviewLines(r);
  const found = r.items.map((it, k): DraftFinding => ({ severity: it.proven ? 'error' : 'warning', text: tp(it.proven ? 'ai.draft.reviewProven' : 'ai.draft.reviewSuspected', { what: lines[k]! }), count: 1, elementIds: it.elementIds, nodeIds: it.nodeIds }));
  if (r.omitted) found.push({ severity: 'warning', text: tp('ai.draft.reviewOmitted', { n: r.omitted }), count: r.omitted, elementIds: [], nodeIds: [] });
  if (r.rank === 'unavailable') found.push({ severity: 'info', text: t('ai.draft.reviewNoRank'), count: 1, elementIds: [], nodeIds: [] });
  return found;
}

const ORDER = { error: 0, warning: 1, info: 2 } as const;

/** The model's own checks on a draft before it is applied, for a building what placing it left out, and for any other what is out of any usual size: errors first, each kind of finding once. */
export function draftFindings(building = false): DraftFinding[] {
  const serious = modelChecks().filter((d) => d.severity === 'error' || d.severity === 'warning');
  const left: DraftFinding[] = building && refused.length ? [{ severity: 'warning', text: tp('ai.draft.refused', { n: refused.length, list: refused.join('; ') }), count: refused.length, elementIds: [], nodeIds: [] }] : [];
  if (building && wrong.length) left.unshift({ severity: 'error', text: tp('ai.draft.notAsAsked', { n: wrong.length, list: wrong.join('; ') }), count: wrong.length, elementIds: [], nodeIds: [] });
  if (building && __PUBLIC_FEATURES__.planReading) left.unshift(...reviewFindings());
  const checks = groupDiagnostics(serious).map((g): DraftFinding => ({
    // A stair's load that does not reach the structure is no draft done, however the solver ends.
    severity: g.first.code === 'MODEL_STAIR_LOAD_LOST' ? 'error' : g.first.severity as DraftFinding['severity'],
    text: text(g.first.message),
    count: g.items.length,
    elementIds: [...new Set(g.items.flatMap((d) => d.elementIds ?? []))],
    nodeIds: [...new Set(g.items.flatMap((d) => d.nodeIds ?? []))],
  }));
  return [...left, ...checks, ...(building ? [] : [...magnitudeFindings(), ...heldLoadFindings()])].sort((a, b) => ORDER[a.severity] - ORDER[b.severity]);
}
