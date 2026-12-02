import { ruleLabel } from '../engine/deflection-limits';
import { caseSumRefusalText } from './case-sum';
import type { ServiceabilityRun } from './serviceability';

type Tr = (key: string) => string;

export type DeflectionCell =
  | { kind: 'check'; rule: string; direction: string; ratio: number; status: string; family: string; deltaTotal: number; limit: number }
  | { kind: 'unverified'; reason: string }
  | { kind: 'none' };

/** The check column of a Deflections table row: the member's check, its refusal, or no rule. */
export function deflectionCell(run: ServiceabilityRun, span: readonly number[], cantilever: boolean | undefined, tr: Tr): DeflectionCell {
  for (const id of span) {
    const refusal = run.unverified.get(id);
    if (refusal) return { kind: 'unverified', reason: caseSumRefusalText(refusal, tr) };
  }
  const c = run.rows.get(span[0]!);
  if (!c) return { kind: 'none' };
  return { kind: 'check', rule: ruleLabel(c.rule, cantilever), direction: c.rule.direction, ratio: c.check.ratio, status: c.check.status, family: c.family, deltaTotal: c.check.deltaTotal, limit: c.check.limit };
}

/** The rule, direction and ratio CSV columns of a row. */
export function deflectionCsvCells(cell: DeflectionCell, tr: Tr): Array<string | number> {
  if (cell.kind === 'check') return [cell.rule, cell.direction, cell.ratio];
  if (cell.kind === 'unverified') return ['', '', `${tr('defl.unverified')}: ${cell.reason}`];
  return ['', '', ''];
}
