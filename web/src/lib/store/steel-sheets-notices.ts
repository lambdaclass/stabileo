import { t, tp, tpn } from '../i18n';
import { steelLeftOut, type SteelLeftOutReason } from '../steel-sheets/sheet';
import { testingNotice } from '../rc-sheets/sheet-notices';
import { steelSheets } from './steel-sheets.svelte';
import type { SheetNotice } from './sheet-notices.svelte';

/** What the steel sheets have to say beside their rows. Reactive. */
export function currentSteelNotices(): SheetNotice[] {
  void steelSheets.sheet;
  const left = steelLeftOut(), byReason = new Map<SteelLeftOutReason, number[]>();
  for (const x of left) byReason.set(x.reason, [...(byReason.get(x.reason) ?? []), x.elementId]);
  return [
    ...(left.length ? [{
      id: 'leftOut', tone: 'warning' as const, text: tpn('steelSheet.leftOut.summary', left.length), note: t('steelSheet.leftOut.note'),
      lines: [...byReason].map(([reason, ids]) => ({ text: tp(`steelSheet.leftOut.${reason}`, { ids: ids.map((id) => `#${id}`).join(', ') }), data: { 'data-reason': reason } })),
    }] : []),
    testingNotice(t),
  ];
}
