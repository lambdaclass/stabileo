/**
 * What fails in PRO's sheets, for the bar at the foot of the screen. Each sheet registers how it
 * reads its own counts when it loads, so the bar never pulls the sheets' code into the page.
 */
export interface FailingFamily { tab: string; label: string; fail: number }
export interface FailingSource {
  /** Null while the sheet has no rows. Reactive. */
  read(): { families: FailingFamily[]; stale: boolean } | null;
  open(tab: string): void;
}

let sources = $state.raw<ReadonlyMap<string, FailingSource>>(new Map());

export function registerFailing(id: string, source: FailingSource): void {
  sources = new Map(sources).set(id, source);
}

export interface FailingChip extends FailingFamily { source: string; stale: boolean; open: () => void }

/** The families of every sheet with a member that fails, and whether any sheet, failing or not, was read from results no longer the model's; null when no sheet has rows. */
export function failingNow(): { chips: FailingChip[]; stale: boolean } | null {
  const read = [...sources].flatMap(([source, s]) => { const now = s.read(); return now ? [{ source, s, now }] : []; });
  if (!read.length) return null;
  return {
    stale: read.some(({ now }) => now.stale),
    chips: read.flatMap(({ source, s, now }) => now.families.filter((f) => f.fail > 0).map((f) => ({ ...f, source, stale: now.stale, open: () => s.open(f.tab) }))),
  };
}
