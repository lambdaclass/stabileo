import { i18n, t, tp } from '../../i18n';
import type { Phrase, RequestCheck, Row } from './compare';

const shown = (v: number) => (Math.round(v * 1000) / 1000 + 0).toLocaleString(i18n.locale, { maximumFractionDigits: 3, useGrouping: false });

function phraseSaid(p: Phrase): string {
  if ('amount' in p) return `${shown(p.amount)} ${p.unit}${p.arrow ? ` ${t(`ai.req.${p.arrow}`)}` : ''}`;
  if (!p.with) return t(p.say);
  return tp(p.say, Object.fromEntries(Object.entries(p.with).map(([k, v]) => [k, typeof v === 'number' ? shown(v) : t(v.say)])));
}

export function sideSaid(side: readonly Phrase[]): string {
  const key = (p: Phrase | undefined) => (p && 'say' in p ? p.say : null);
  return side.reduce((all, p, k) => all + (k === 0 ? '' : key(p) !== null && key(p) === key(side[k - 1]) ? ', ' : ' ') + phraseSaid(p), '');
}

export const rowLabel = (row: Row) => t(`ai.req.row.${row.key}`);

function rowSaid(row: Row): string {
  const drafted = sideSaid(row.drafted);
  if (row.state !== 'differs') return `${rowLabel(row)}: ${drafted}`;
  const asked = sideSaid(row.asked.filter((p) => !('say' in p) || p.say !== 'ai.req.assumedDown'));
  return `${rowLabel(row)}: ${row.asked.length ? tp('ai.req.was', { drafted, asked }) : tp('ai.req.unasked', { drafted })}`;
}

/** The rows that differ; with none, the rows that are as written. */
export function appliedSaid(check: RequestCheck): string {
  const rows = check.rows.filter((r) => r.state === (check.differs ? 'differs' : 'same'));
  return tp(check.differs ? 'ai.req.appliedDiffers' : 'ai.req.appliedSame', { what: rows.map(rowSaid).join('; ') });
}

export function appliedLine(check: RequestCheck | null): Array<{ role: 'system'; tone: 'warning' | 'info'; text: string; check: 'request' }> {
  return check ? [{ role: 'system', tone: check.differs ? 'warning' : 'info', text: appliedSaid(check), check: 'request' }] : [];
}
