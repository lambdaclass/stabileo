/**
 * The name of a steel check row on the member's sheet: the clause's own wording when one is written
 * (`steel.sheet.check.F5`, the slender web), else the row's title by its clause or the clause's
 * section (`check.steel.F.7` for F.7.12), else the row's English title.
 */
import type { CheckRow } from '../../design-contract';

export function steelCheckLabel(r: Pick<CheckRow, 'clause' | 'titleKey' | 'title'>, t: (key: string) => string): string {
  const clause = r.clause ?? '';
  const section = clause.match(/^[A-Z]\.\d+/)?.[0];
  const keys = [
    `steel.sheet.check.${clause.replace(/[^A-Za-z0-9]/g, '')}`,
    r.titleKey,
    ...(section && section !== clause ? [`check.steel.${section}`] : []),
  ];
  for (const k of keys) if (k && t(k) !== k) return t(k);
  return r.title;
}
