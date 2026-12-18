import { ApiError } from '../api/client';
import './spend-i18n';
import { spendApi, type Alternative, type Estimate, type Hold, type ModelTier, type Movement, type SpendOperation, type SpendSummary } from '../api/spend';

export type RunStep = 'idle' | 'confirm' | 'running' | 'done' | 'refused' | 'error';

const CREDIT = 10_000;
const credits = (micros: number) => Math.max(1, Math.ceil(micros / CREDIT));

function newKey(): string {
  const random = globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
  return `spend-${random}`;
}

/**
 * The "Consumo" tab: where credits stand, what an operation is likely to cost, and a sandbox run
 * of it through a hold. One idempotency key per intent: a double click, or a retry after a lost
 * answer, reaches the same hold on the server; changing the operation starts a new intent.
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

  async load(): Promise<void> {
    try {
      [this.summary, this.history] = await Promise.all([spendApi.summary(), spendApi.history()]);
      this.error = null;
    } catch (e) {
      this.error = e;
    }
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

  /** Holds the high estimate, runs a simulated use of the typical one, and releases the rest. */
  async run(confirmed = false): Promise<void> {
    if (this.busy || !this.estimate) return;
    this.busy = true;
    this.intent ??= newKey();
    const estimate = this.estimate;
    try {
      this.step = 'running';
      const hold = await spendApi.reserve({ operation: estimate.operation, credits: credits(estimate.p95_micros), idempotency_key: this.intent, confirmed });
      const used = Math.min(credits(estimate.p50_micros), credits(hold.reserved_micros - hold.consumed_micros));
      const charged = hold.status === 'open' ? await spendApi.consume(hold.id, used, `${this.intent}:1`) : hold;
      const closed = charged.status === 'open' ? await spendApi.release(charged.id) : charged;
      this.result = { hold: closed, used_micros: closed.consumed_micros };
      this.step = 'done';
      this.intent = null;
      await this.load();
      await this.estimateNow();
    } catch (e) {
      if (e instanceof ApiError && e.code === 'confirmation_required') {
        this.step = 'confirm';
      } else if (e instanceof ApiError && e.code === 'spend_refused') {
        const d = e.details as unknown as { reason: string; alternatives: Alternative[] };
        this.refusal = { reason: d.reason, alternatives: d.alternatives ?? [] };
        this.step = 'refused';
        this.intent = null;
      } else {
        this.error = e;
        this.step = 'error';
      }
    } finally {
      this.busy = false;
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
