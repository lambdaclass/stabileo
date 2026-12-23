export const DONE_KEY = 'stabileo-tutorials-done';

function read(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(DONE_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

let done = $state<string[]>(read());

/** The walkthroughs this browser has been through to their last card. */
export const tutorialProgress = {
  has(id: string): boolean {
    return done.includes(id);
  },
  get count(): number {
    return done.length;
  },
  markDone(id: string): void {
    if (done.includes(id)) return;
    done = [...done, id];
    try { localStorage.setItem(DONE_KEY, JSON.stringify(done)); } catch { /* private mode: kept for this session */ }
  },
};
