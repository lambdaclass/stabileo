import { testingNotice } from '../rc-sheets/sheet-notices';
import type { SheetNotice } from '../store/sheet-notices.svelte';

type T = (key: string) => string;

/** What the masonry sheets have to say beside their rows. */
export function masonryNotices(reading: { kind: string; unread?: readonly string[] }, t: T, tp: (key: string, params: Record<string, string>) => string): SheetNotice[] {
  const unread = reading.unread ?? [];
  return [
    ...(unread.length ? [{ id: 'unread', tone: 'warning' as const, text: tp('masonrySheet.unread', { names: unread.join(', ') }) }] : []),
    testingNotice(t),
  ];
}
