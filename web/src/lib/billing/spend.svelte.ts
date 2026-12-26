import { ApiError } from '../api/client';
import { authStore } from '../store/auth.svelte';
import './spend-i18n';
import { spendApi, type Alternative, type Estimate, type Hold, type ModelTier, type Movement, type SpendOperation, type SpendSummary } from '../api/spend';

export type RunStep = 'idle' | 'confirm' | 'running' | 'done' | 'refused' | 'stale' | 'error';

function newKey(): string {
  const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `spend-${random}`;
}

/**
 * The "Consumo" tab: where credits stand, what an operation is likely to cost, and a sandbox run
 * of it through a hold, priced by the server's quote and run by its simulated AI. One idempotency
 * key per intent: a double click, or a retry after a lost answer, reaches the same hold on the
 * server; changing the operation starts a new intent.
 */
class SpendStore {
  summary = $state<SpendSummary | null>(null);
  history = $state<Movement[]>([]);
  operation = $state<SpendOperation>('build_model');
  tier = $state<ModelTier>('intermedio');
  sheets = $state(1);
  estimate = $state<Estimate | null>(null);
  step = $state<RunStep>('idle');
  result = $state<{ hold: Hold; used_micros: number } | null>(null);
  refusal = $state<{ reason: string; alternatives: Alternative[] } | null>(null);
  busy = $state(false);
  error = $state<unknown>(null);
  private intent: string | null = null;
  private loadTicket = 0;
  private syncing: Promise<void> | null = null;

  async load(): Promise<void> {
    const ticket = ++this.loadTicket;
    const owner = authStore.account?.id ?? null;
    try {
      const [summary, history] = await Promise.all([spendApi.summary(), spendApi.history()]);
      if (ticket !== this.loadTicket || (authStore.account?.id ?? null) !== owner) return;
      [this.summary, this.history] = [summary, history];
      this.error = null;
    } catch (e) {
      if (ticket === this.loadTicket) this.error = e;
    }
  }

  /** A background refresh of the tab: one at a time. */
  sync(): Promise<void> {
    this.syncing ??= this.load().finally(() => {
      this.syncing = null;
    });
    return this.syncing;
  }

  async choose(change: { operation?: SpendOperation; tier?: ModelTier; sheets?: number }): Promise<void> {
    if (change.operation) this.operation = change.operation;
    if (change.tier) this.tier = change.tier;
    if (change.sheets) this.sheets = change.sheets;
    this.intent = null;
    this.step = 'idle';
    this.refusal = null;
    await this.estimateNow();
  }

  async useAlternative(alt: Alternative): Promise<void> {
    await this.choose({ operation: alt.operation, tier: alt.tier, sheets: alt.sheets });
  }

  async estimateNow(): Promise<void> {
    try {
      this.estimate = await spendApi.estimate({ operation: this.operation, tier: this.tier, sheets: this.operation === 'read_plan' ? this.sheets : undefined });
      this.error = null;
    } catch (e) {
      this.error = e;
    }
  }

  /** Reserves the quote, runs the operation on the server's simulated AI, and shows what it used. */
  async run(confirmed = false): Promise<void> {
    if (this.busy || !this.estimate?.quote_id) return;
    this.busy = true;
    this.intent ??= newKey();
    const quote = this.estimate.quote_id;
    try {
      this.step = 'running';
      const hold = await spendApi.reserve({ quote_id: quote, idempotency_key: this.intent, confirm: confirmed ? quote : undefined });
      const closed = hold.status === 'open' ? await spendApi.simulate(hold.id) : hold;
      this.result = { hold: closed, used_micros: closed.consumed_micros };
      this.step = 'done';
      this.intent = null;
      await this.load();
      await this.estimateNow();
    } catch (e) {
      await this.failed(e);
    } finally {
      this.busy = false;
    }
  }

  private async failed(e: unknown): Promise<void> {
    const code = e instanceof ApiError ? e.code : null;
    if (code === 'confirmation_required') {
      this.step = 'confirm';
    } else if (code === 'spend_refused') {
      const d = (e as ApiError).details as unknown as { reason: string; alternatives: Alternative[] };
      this.refusal = { reason: d.reason, alternatives: d.alternatives ?? [] };
      this.step = 'refused';
      this.intent = null;
    } else if (code === 'quote_stale' || code === 'quote_expired' || code === 'quote_used' || code === 'idempotency_key_reused') {
      this.intent = null;
      await this.estimateNow();
      this.step = 'stale';
    } else {
      this.error = e;
      this.step = 'error';
    }
  }

  confirm(): Promise<void> {
    return this.run(true);
  }

  cancel(): void {
    this.step = 'idle';
    this.intent = null;
  }

  async saveLimits(values: { confirm_above_credits: number | null; per_operation_cap_credits: number | null; monthly_cap_credits: number | null }): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      this.summary = await spendApi.setLimits(values);
      this.error = null;
      await this.estimateNow();
    } catch (e) {
      this.error = e;
    } finally {
      this.busy = false;
    }
  }

  reset(): void {
    this.operation = 'build_model';
    this.tier = 'intermedio';
    this.sheets = 1;
    this.summary = null;
    this.history = [];
    this.estimate = null;
    this.step = 'idle';
    this.result = null;
    this.refusal = null;
    this.intent = null;
  }
}

export const spendStore = new SpendStore();
