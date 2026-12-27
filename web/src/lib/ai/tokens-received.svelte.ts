import { aiApi } from '../api/ai';
import { authStore } from '../store/auth.svelte';
import { aiService } from './service.svelte';
import { receivedTokens, type ReceivedTokens } from './received-tokens';

export const SEEN_KEY = 'stabileo.ai.tokens-seen';
export const RECHECK_MS = 10 * 60_000;

function seenGrants(): Record<string, string> {
  try {
    const stored: unknown = JSON.parse(globalThis.localStorage?.getItem(SEEN_KEY) ?? '{}');
    return stored && typeof stored === 'object' && !Array.isArray(stored) ? (stored as Record<string, string>) : {};
  } catch {
    return {};
  }
}

class TokensReceived {
  private found = $state.raw<(ReceivedTokens & { accountId: string }) | null>(null);
  private asked: { accountId: string; at: number } | null = null;

  get micros(): number | null {
    return this.found && this.found.accountId === authStore.account?.id ? this.found.micros : null;
  }

  watch(accountId: string): () => void {
    const ask = () => {
      if (document.visibilityState === 'visible') void this.check(accountId);
    };
    ask();
    document.addEventListener('visibilitychange', ask);
    return () => document.removeEventListener('visibilitychange', ask);
  }

  async check(accountId: string, now = Date.now()): Promise<void> {
    if (this.asked?.accountId === accountId && now - this.asked.at < RECHECK_MS) return;
    this.asked = { accountId, at: now };
    try {
      const { data } = await aiApi.usage();
      if (authStore.account?.id !== accountId) return;
      const received = receivedTokens(data, seenGrants()[accountId] ?? null);
      this.found = received && { ...received, accountId };
      if (received && aiService.account) void aiService.refresh();
    } catch {
      if (this.asked?.accountId === accountId) this.asked = null;
    }
  }

  close(): void {
    const seen = this.found;
    this.found = null;
    if (!seen) return;
    try {
      globalThis.localStorage?.setItem(SEEN_KEY, JSON.stringify({ ...seenGrants(), [seen.accountId]: seen.grantId }));
    } catch {
      return;
    }
  }
}

export const tokensReceived = new TokensReceived();
