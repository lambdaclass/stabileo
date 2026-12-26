export interface FamilyStat { n: number; fail: number; none?: number }

export function familyCountText(s: FamilyStat, notAdopted: boolean, w: { t: (k: string) => string; tpn: (k: string, n: number) => string }): string {
  if (!s.n) return '—';
  const none = s.none ?? 0;
  const counts = [w.tpn('rcSheets.countMembers', s.n), ...(s.fail || !none ? [w.tpn('rcSheets.countFailing', s.fail)] : []), ...(none ? [w.tpn('rcSheets.countNoData', none)] : [])].join(' · ');
  return notAdopted ? `${counts} · ${w.t('rcSheets.countNotAdopted')}` : counts;
}
