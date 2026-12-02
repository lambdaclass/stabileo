import { ruleLabel } from '../engine/deflection-limits';
import { caseSumRefusalText } from './case-sum';
import type { LocaleTranslate } from '../i18n/engine-text';
import type { ServiceabilityRun } from './serviceability';
import type { MemberDeflection } from './service-deflection';

type Tr = LocaleTranslate;

export type DeflectionCell =
  | { kind: 'check'; rule: string; direction: string; ratio: number; status: string; family: string; deltaTotal: number; limit: number }
  | { kind: 'unverified'; reason: string }
  | { kind: 'none' };

export function deflectionCell(run: ServiceabilityRun, span: readonly number[], cantilever: boolean | undefined, tr: Tr): DeflectionCell {
  for (const id of span) {
    const refusal = run.unverified.get(id);
    if (refusal) return { kind: 'unverified', reason: caseSumRefusalText(refusal, tr) };
  }
  const c = run.rows.get(span[0]!);
  if (!c) return { kind: 'none' };
  return { kind: 'check', rule: ruleLabel(c.rule, cantilever), direction: c.rule.direction, ratio: c.check.ratio, status: c.check.status, family: c.family, deltaTotal: c.check.deltaTotal, limit: c.check.limit };
}

export function deflectionCsvCells(cell: DeflectionCell, tr: Tr): Array<string | number> {
  if (cell.kind === 'check') return [cell.rule, cell.direction, cell.ratio];
  if (cell.kind === 'unverified') return ['', '', `${tr('defl.unverified')}: ${cell.reason}`];
  return ['', '', ''];
}

export interface DeflectionTableRow { id: number; span: number[]; d?: MemberDeflection & { span: number[] } }

export function deflectionTableRows(deflections: Iterable<MemberDeflection>, run: ServiceabilityRun | null, spansOf: (ids: number[]) => number[][]): DeflectionTableRow[] {
  const seen = new Set<number>();
  const rows: DeflectionTableRow[] = [];
  for (const d of deflections) {
    if (seen.has(d.span[0]!)) continue;
    for (const id of d.span) seen.add(id);
    rows.push({ id: d.span[0]!, span: d.span, d });
  }
  rows.sort((a, b) => b.d!.max / b.d!.L - a.d!.max / a.d!.L);
  const missing = [...(run?.unverified.keys() ?? [])].filter((id) => !seen.has(id));
  for (const span of spansOf(missing)) rows.push({ id: span[0]!, span });
  return rows;
}

export function deflectionCsvRow(r: DeflectionTableRow, cell: DeflectionCell, tr: Tr): Array<string | number> {
  const d = r.d;
  const numbers = d ? [d.L, d.max * 1000, d.x, d.max > 0 ? d.L / d.max : '', d.maxV * 1000, d.maxW * 1000, d.setName, d.cantilever ? 1 : 0] : ['', '', '', '', '', '', '', ''];
  return [r.span.join(' '), ...numbers, ...deflectionCsvCells(cell, tr)];
}
