import { request } from '../api/client';
import { accounts } from '../features';
import { usageConsent } from '../telemetry/consent.svelte';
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
let inFlight: AbortController | null = null;

export function today(now = Date.now()): string {
  return new Date(now - BUENOS_AIRES_OFFSET_MS).toISOString().slice(0, 10);
}

const recorded = new Set<Milestone>();
let reportedDay: string | null = null;
let consentEpoch = 0;
let scope: string | null = null;

/**
 * Whose activity may be noted right now: the account, its session and an unbroken permission, or
 * nobody. Nothing is noted, kept or sent for anybody else, so what was done before signing in or
 * accepting is never recovered.
 */
function currentScope(): string | null {
  if (!accounts()) return null;
  const account = authStore.account;
  if (!authStore.isAuthenticated || !account) return null;
  if (!usageConsent.granted || account.consents?.usage_analytics !== true) return null;
  return `${account.id}:${authStore.epoch}:${consentEpoch}`;
}

/** Drops the queue, what is known and any request under way as soon as they stop being this scope's. */
function enterScope(): string | null {
  const now = currentScope();
  if (now !== scope) {
    scope = now;
    pending.clear();
    recorded.clear();
    reportedDay = null;
    inFlight?.abort();
    inFlight = null;
  }
  return now;
}

usageConsent.onChange((choice) => {
  if (choice !== 'granted') consentEpoch++;
  enterScope();
});

async function flush(): Promise<void> {
  const mine = enterScope();
  const accountId = authStore.account?.id;
  if (!mine || !accountId) return;
  for (const m of recorded) pending.delete(m);
  if (pending.size === 0 && reportedDay === today()) return;
  const milestones = [...pending];
  pending.clear();
  const controller = new AbortController();
  inFlight = controller;
  const still = () => enterScope() === mine;
  try {
    const answer = await request<{ data: { recorded: Recorded[] } }>('POST', '/api/v1/marketing/activity', {
      auth: true,
      body: { milestones, attribution: adAttribution(), page: location.pathname },
      signal: controller.signal,
      resend: still,
    });
    if (!still()) return;
    reportedDay = today();
    for (const m of milestones) recorded.add(m);
    if (answer.data.recorded.includes('first_save')) void tracking.firstSave(accountId);
    if (answer.data.recorded.includes('activation')) void tracking.activation(accountId, answer.data.recorded.includes('first_analysis') ? 'solve' : 'tutorial');
  } catch {
    if (still()) for (const m of milestones) pending.add(m);
  } finally {
    if (inFlight === controller) inFlight = null;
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
  if (!__PUBLIC_FEATURES__.accounts || !enterScope()) return;
  pending.add(kind);
  void reportActivity();
}

export function resetActivityForTests(): void {
  scope = null;
  recorded.clear();
  reportedDay = null;
  pending.clear();
  sending = null;
  skips = [];
}

export function pendingMilestones(): Milestone[] {
  return [...pending];
}

export function watchActivity(): () => void {
  return $effect.root(() => {
    $effect(() => {
      if (enterScope()) void reportActivity();
    });
  });
}
