/** The app's own notices, in the order they are shown. One at a time: the next waits for the one before it to be answered. */
export const NOTICE_ORDER = ['saveFailed', 'liveCalcFailed', 'disclaimer', 'joints', 'restore', 'whatsNew', 'tokensReceived', 'usage', 'community', 'videos'] as const;
export type AppNotice = typeof NOTICE_ORDER[number];

/** Notices about the work on screen: shown even where the rest would be in the way. */
export const URGENT: readonly AppNotice[] = ['saveFailed', 'liveCalcFailed', 'disclaimer', 'joints', 'restore'];

export function nextNotice(waiting: Partial<Record<AppNotice, boolean>>, onlyUrgent = false): AppNotice | null {
  return NOTICE_ORDER.find((n) => waiting[n] && (!onlyUrgent || URGENT.includes(n))) ?? null;
}
