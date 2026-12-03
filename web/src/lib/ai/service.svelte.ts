import { aiApi, type AiServiceAccount } from '../api/ai';
import { API_URL, ApiError } from '../api/client';
import { accounts } from '../features';
import { authStore } from '../store/auth.svelte';
import type { AiProviderId } from './keys.svelte';

export { formatBalance } from './balance-format';

export type AiSource = 'stabileo' | 'own';

const SOURCE_KEY = 'stabileo.ai.source';

function readSource(): AiSource | null {
  try {
    const v = globalThis.localStorage?.getItem(SOURCE_KEY);
    return v === 'stabileo' || v === 'own' ? v : null;
  } catch {
    return null;
  }
}

export function serviceBaseUrl(provider: AiProviderId): string {
  const origin = API_URL || globalThis.location?.origin || '';
  if (provider === 'openai') return `${origin}/api/v1/ai/openai/v1`;
  if (provider === 'gemini') return `${origin}/api/v1/ai/gemini/v1`;
  return `${origin}/api/v1/ai/anthropic`;
}

export type PurchaseState = 'idle' | 'starting' | 'pending' | 'paid' | 'failed' | 'blocked' | 'error';

const PURCHASE_POLL_MS = 3000;
const PURCHASE_POLL_LIMIT = 200;

class AiService {
  account = $state<AiServiceAccount | null>(null);
  loading = $state(false);
  failed = $state(false);
  source = $state<AiSource | null>(readSource());
  purchase = $state<PurchaseState>('idle');
  private paymentId: string | null = null;
  private polls = 0;
  private timer: ReturnType<typeof setTimeout> | null = null;

  get offered(): boolean {
    return accounts() && authStore.aiServiceEnabled;
  }

  get ready(): boolean {
    return this.offered && authStore.isAuthenticated && this.account !== null && this.account.providers.length > 0;
  }

  get selected(): boolean {
    return this.source === 'stabileo';
  }

  get active(): boolean {
    return this.ready && this.selected;
  }

  get funded(): boolean {
    return (this.account?.balance_micros ?? 0) > 0;
  }

  get purchasable(): boolean {
    return this.account?.purchases?.enabled === true;
  }

  get amountsCents(): number[] {
    return this.account?.purchases?.amounts_cents ?? [];
  }

  /** Call straight from the click: the payment page opens in a tab the browser would otherwise block. */
  async buy(amountCents: number, win: Window = window): Promise<void> {
    if (this.purchase === 'starting') return;
    const tab = win.open('', '_blank');
    if (!tab) {
      this.purchase = 'blocked';
      return;
    }
    this.stopPolling();
    this.purchase = 'starting';
    try {
      const payment = await aiApi.startPurchase(amountCents);
      tab.opener = null;
      tab.location.href = payment.checkout_url;
      this.paymentId = payment.id;
      this.polls = 0;
      this.purchase = 'pending';
      this.schedule();
    } catch {
      tab.close();
      this.purchase = 'error';
    }
  }

  async checkPurchase(): Promise<void> {
    if (!this.paymentId) return;
    try {
      const payment = await aiApi.refreshPurchase(this.paymentId);
      if (payment.status === 'pending') return;
      this.stopPolling();
      this.paymentId = null;
      this.purchase = payment.status === 'paid' ? 'paid' : 'failed';
      if (payment.status === 'paid') await this.refresh();
    } catch {
      return;
    }
  }

  private schedule(): void {
    this.timer = setTimeout(async () => {
      this.polls += 1;
      await this.checkPurchase();
      if (this.purchase === 'pending' && this.polls < PURCHASE_POLL_LIMIT) this.schedule();
    }, PURCHASE_POLL_MS);
  }

  stopPolling(): void {
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
  }

  offers(provider: AiProviderId): boolean {
    return this.account?.providers.some((p) => p.id === provider) ?? false;
  }

  providerFor(preferred: AiProviderId): AiProviderId | null {
    if (this.offers(preferred)) return preferred;
    return this.account?.providers[0]?.id ?? null;
  }

  setSource(source: AiSource): void {
    this.source = source;
    try {
      globalThis.localStorage?.setItem(SOURCE_KEY, source);
    } catch {
      return;
    }
  }

  async refresh(): Promise<void> {
    if (!this.offered || !authStore.isAuthenticated) {
      this.account = null;
      return;
    }
    this.loading = true;
    try {
      this.account = await aiApi.account();
      this.failed = false;
    } catch (e) {
      if (e instanceof ApiError && (e.status === 401 || e.status === 403)) this.account = null;
      this.failed = true;
    } finally {
      this.loading = false;
    }
  }
}

export const aiService = new AiService();
