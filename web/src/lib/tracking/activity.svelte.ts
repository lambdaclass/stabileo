import { request } from '../api/client';
import { accounts } from '../features';
import { authStore } from '../store/auth.svelte';
import { adAttribution } from './attribution';
import { tracking } from './tracking';

/** What the browser reports; `activation` and `returned` are the server's, answered back when they happen. */
export type Milestone = 'first_analysis' | 'first_save' | 'first_export' | 'first_tutorial';
type Recorded = Milestone | 'activation' | 'returned';

const BUENOS_AIRES_OFFSET_MS = 3 * 3600_000;
const SKIP_WINDOW_MS = 30_000;
const pending = new Set<Milestone>();
let skips: number[] = [];
let sending: Promise<void> | null = null;

export function today(now = Date.now()): string {
  return new Date(now - BUENOS_AIRES_OFFSET_MS).toISOString().slice(0, 10);
}

const recordedByAccount = new Map<string, Set<Milestone>>();
let reportedDay: string | null = null;

function recorded(accountId: string): Set<Milestone> {
  return recordedByAccount.get(accountId) ?? new Set();
}

function markRecorded(accountId: string, milestones: readonly Milestone[]): void {
  if (milestones.length > 0) recordedByAccount.set(accountId, new Set([...recorded(accountId), ...milestones]));
}

function reportedToday(accountId: string): boolean {
  return reportedDay === `${accountId}:${today()}`;
}

function markReported(accountId: string): void {
  reportedDay = `${accountId}:${today()}`;
}

async function flush(): Promise<void> {
  const account = authStore.account;
  if (!accounts() || !authStore.isAuthenticated || !account) return;
  const known = recorded(account.id);
  for (const m of known) pending.delete(m);
  if (pending.size === 0 && reportedToday(account.id)) return;
  const milestones = [...pending];
  pending.clear();
  try {
    const answer = await request<{ data: { recorded: Recorded[] } }>('POST', '/api/v1/marketing/activity', {
      auth: true,
      body: { milestones, attribution: adAttribution(), page: location.pathname },
    });
    markReported(account.id);
    markRecorded(account.id, milestones);
    if (answer.data.recorded.includes('first_save')) void tracking.firstSave(account.id);
    if (answer.data.recorded.includes('activation')) void tracking.activation(account.id, answer.data.recorded.includes('first_analysis') ? 'solve' : 'tutorial');
  } catch {
    for (const m of milestones) pending.add(m);
  }
}

export function reportActivity(): Promise<void> {
  sending = (sending ?? Promise.resolve()).then(flush);
  return sending;
}

/** The next solve was started by the app (an example opening, a tab restoring), not by the person. */
export function skipNextAnalysis(now = Date.now()): void {
  skips.push(now + SKIP_WINDOW_MS);
}

/** True when the analysis was the person's own and it worked. `startedAt` is when it began: a long one the app started is still the app's when it ends. */
export function analysisFinished(ok: boolean, startedAt = Date.now()): boolean {
  skips = skips.filter((until) => until > startedAt);
  if (skips.length > 0) {
    skips.shift();
    return false;
  }
  if (ok) milestone('first_analysis');
  return ok;
}

export function milestone(kind: Milestone): void {
  if (!__PUBLIC_FEATURES__.accounts || !accounts()) return;
  pending.add(kind);
  void reportActivity();
}

export function resetActivityForTests(): void {
  recordedByAccount.clear();
  reportedDay = null;
  pending.clear();
  skips = [];
}

export function pendingMilestones(): Milestone[] {
  return [...pending];
}

export function watchActivity(): () => void {
  return $effect.root(() => {
    $effect(() => {
      if (authStore.isAuthenticated) void reportActivity();
    });
  });
}
