import type { BarGroup, ColumnAdopted } from '../../../../lib/rc-sheets/types';
import { fixed } from '../kit/units';

/** Bars of the same diameter together, the thickest first: 4 Ø25 + 2 Ø16. */
export function sayBars(groups: readonly BarGroup[]): string {
  const all = new Map<number, number>();
  for (const g of groups) if (g.count > 0) all.set(g.dia, (all.get(g.dia) ?? 0) + g.count);
  return [...all].sort(([a], [b]) => b - a).map(([dia, count]) => `${count} Ø${fixed(dia, 1)}`).join(' + ') || '–';
}

/** Every bar of a column. */
export const sayColumn = (a: ColumnAdopted) => sayBars([
  { count: 4, dia: a.corner }, { count: 2 * a.nx, dia: a.dx }, { count: 2 * a.ny, dia: a.dy },
  ...(a.inner ? [{ count: 2 * Math.max(1, a.inner.rows ?? 1) * (a.inner.nx + a.inner.ny), dia: a.inner.dia }] : []),
]);
