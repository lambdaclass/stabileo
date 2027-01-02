import { i18n, t, tp } from '../../../lib/i18n';
import type { CopyState } from '../../../lib/building/revisions/issue';
import { dateSaid } from '../../../lib/building/works/records';

/** Whether to build with a copy in hand, in words. */
export function verdictOf(c: CopyState, n: string, k: string): string {
  if (c.state === 'inForce') return t('works.sheets.yes');
  if (c.state === 'replaced') return tp('works.sheets.no', { c: c.by.code, d: dateSaid(c.by.date, i18n.locale), r: c.by.reason });
  if (c.state === 'retired') return tp('works.sheets.retired', { c: c.by.code });
  if (c.state === 'withdrawn') return `${tp('works.sheets.void', { c: c.issue.code, r: c.issue.withdrawn!.reason })}${c.now ? ` ${tp('works.sheets.now', { c: c.now.issue.code })}` : ''}`;
  return tp('works.sheets.unknown', { n, c: k.trim() });
}
