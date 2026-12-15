export interface FamilyStat { n: number; fail: number }

export function familyCountText(s: FamilyStat, notAdopted: boolean, w: { t: (k: string) => string; tpn: (k: string, n: number) => string }): string {
  if (!s.n) return '—';
  const counts = `${w.tpn('rcSheets.countMembers', s.n)} · ${w.tpn('rcSheets.countFailing', s.fail)}`;
  return notAdopted ? `${counts} · ${w.t('rcSheets.countNotAdopted')}` : counts;
}
