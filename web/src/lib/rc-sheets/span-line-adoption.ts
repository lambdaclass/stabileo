import { sideBarsPlaced } from './side-bars';
import { check, type BarGroup, type BeamAdopted, type CheckLine, type RowStatus } from './types';

const SECTIONS = ['start', 'span', 'end'] as const;

const groups = (g: readonly BarGroup[]) => g.filter((x) => x.count > 0).map((x) => `${x.count}x${x.dia}`).join('+');

const barsOf = (a: BeamAdopted) => JSON.stringify({
  at: SECTIONS.map((s) => [groups(a.at?.[s]?.top ?? a.top), groups(a.at?.[s]?.bottom ?? a.bottom)]),
  stirrups: [a.stirrups.dia, a.stirrups.legs, a.stirrups.spacing],
  sides: (({ perSide, dia }) => [perSide, dia])(sideBarsPlaced(a)),
});

export const sameSpanBars = (a: BeamAdopted, b: BeamAdopted): boolean => barsOf(a) === barsOf(b);

/** The line's checks (integrity, continuity, cutoffs, anchorage) ran on `line`'s bars only: a span adopted with other bars is not verified by them. */
export function spanLineCheck(own: BeamAdopted, line: BeamAdopted | undefined): CheckLine | null {
  return line && !sameSpanBars(own, line) ? check('rcSheets.v.spanLineUnchecked', false) : null;
}

export function withSpanLineCheck<R extends { adopted: BeamAdopted; verifications: CheckLine[]; status: RowStatus }>(row: R, own: boolean, line: BeamAdopted | undefined): R {
  const reason = own ? spanLineCheck(row.adopted, line) : null;
  if (!reason) return row;
  const checks = (row as { checks?: { ok: boolean } }).checks;
  return { ...row, verifications: [reason, ...row.verifications], status: 'fail', ...(checks ? { checks: { ...checks, ok: false } } : {}) };
}
