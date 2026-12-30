/**
 * An AI review's conclusion under the app's own checks: the model's risk level is never lower than
 * what the deterministic review found (a failing check is high risk at least, one to review medium),
 * and the model is told what those checks found before it concludes.
 */
import type { ReviewModelResponse } from './client';
import { isSheetItem, type SeniorItem } from '../review/senior-review';
import { findingLine } from './feedback';

export const RISK_LEVELS = ['low', 'medium', 'high', 'critical'] as const;
export type RiskLevel = (typeof RISK_LEVELS)[number];

const rank = (r: string) => Math.max(0, RISK_LEVELS.indexOf(r as RiskLevel));

/** The least risk the checks allow: high with a failing check, medium with one to review, else low. */
export function riskFloor(items: readonly SeniorItem[]): RiskLevel {
  return items.some((i) => i.status === 'fail') ? 'high' : items.some((i) => i.status === 'warn') ? 'medium' : 'low';
}

/** The checks that could not be completed: what was not evaluated, which no risk level makes up for. */
export function incompleteChecks(items: readonly SeniorItem[]): SeniorItem[] {
  return items.filter((i) => i.status === 'pending');
}

/** What the checks found and what they could not check, for the model to read before it concludes; empty when there is neither. */
export function checksContext(items: readonly SeniorItem[]): string {
  const line = (i: SeniorItem) => `${i.status.toUpperCase()}: ${findingLine({ text: i.detail ? `${i.title} (${i.detail})` : i.title, elementIds: i.elementIds, nodeIds: i.nodeIds })}`;
  const found = items.filter((i) => i.status === 'fail' || i.status === 'warn').map(line);
  const open = incompleteChecks(items).map(line);
  return [
    ...(found.length ? [`The app's deterministic checks found the following; your risk level must not be lower than they imply (a FAIL is at least high):\n${found.join('\n')}`] : []),
    ...(open.length ? [`These checks could not be completed (PENDING): the evaluation is incomplete. Say so in your summary, keep these limitations in your conclusion, and never state that the structure is verified:\n${open.join('\n')}`] : []),
    ...(items.some(isSheetItem) ? ['The steel, concrete and other design sheets that read the members are a module in testing: what passes in them is to be checked independently. Say so, and do not call those members verified.'] : []),
  ].join('\n\n');
}

/** The review with its risk raised to the checks' floor where the model put it lower, saying from what. */
export function underChecks(r: ReviewModelResponse, items: readonly SeniorItem[]): ReviewModelResponse & { raisedFrom?: string } {
  const floor = riskFloor(items);
  if (rank(r.riskLevel) >= rank(floor)) return r;
  return { ...r, riskLevel: floor, raisedFrom: r.riskLevel };
}
