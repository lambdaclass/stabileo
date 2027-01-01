/**
 * What the design sheets have to say beside their rows, one list for the panel and the workspace of
 * each material: closing it in one closes it in the other, and a notice comes back only when what it
 * says changes.
 */
export type SheetNoticeTone = 'danger' | 'warning' | 'info';

export interface SheetNoticeLine { text: string; data?: Record<string, string> }

export interface SheetNotice {
  /** What it is about, also the end of its test id. */
  id: string;
  tone: SheetNoticeTone;
  text: string;
  lines?: readonly SheetNoticeLine[];
  note?: string;
  action?: { id: string; label: string; run: () => void };
  /** Closed once, it stays closed in this browser: it says the same every time. */
  once?: boolean;
}

export const CLOSED_SHEET_NOTICES_KEY = 'stabileo-sheet-notices-closed';
const RANK: Record<SheetNoticeTone, number> = { danger: 0, warning: 1, info: 2 };

export const byTone = (notices: readonly SheetNotice[]): SheetNotice[] => [...notices].sort((p, q) => RANK[p.tone] - RANK[q.tone]);

const said = (n: SheetNotice): string => (n.once ? n.id : JSON.stringify([n.id, n.text, n.lines?.map((l) => l.text)]));

function kept(): string[] {
  try {
    const raw = JSON.parse(globalThis.localStorage?.getItem(CLOSED_SHEET_NOTICES_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  } catch { return []; }
}

function keep(ids: readonly string[]): void {
  try { globalThis.localStorage?.setItem(CLOSED_SHEET_NOTICES_KEY, JSON.stringify(ids)); } catch { return; }
}

function createSheetNotices() {
  let closed = $state<string[]>(kept());
  return {
    open: (notices: readonly SheetNotice[]): SheetNotice[] => byTone(notices.filter((n) => !closed.includes(said(n)))),
    close(notices: readonly SheetNotice[]): void {
      closed = [...new Set([...closed, ...notices.map(said)])];
      const once = notices.filter((n) => n.once).map((n) => n.id);
      if (once.length) keep([...new Set([...kept(), ...once])]);
    },
    reopen(notices: readonly SheetNotice[]): void {
      const back = new Set(notices.map(said));
      closed = closed.filter((x) => !back.has(x));
      if (notices.some((n) => n.once)) keep(kept().filter((id) => !back.has(id)));
    },
    reload(): void { closed = kept(); },
  };
}

export const sheetNotices = createSheetNotices();
