import type { AdminAiSummaryRow } from '../lib/api/admin';

export interface AiTotals {
  requests: number;
  failed: number;
  inputTokens: number;
  outputTokens: number;
  costMicros: number;
  chargedMicros: number;
}

export interface AiModelTotals extends AiTotals {
  provider: string;
  model: string;
}

const zero = (): AiTotals => ({ requests: 0, failed: 0, inputTokens: 0, outputTokens: 0, costMicros: 0, chargedMicros: 0 });

function add(into: AiTotals, row: AdminAiSummaryRow): void {
  into.requests += row.requests;
  into.failed += row.failed;
  into.inputTokens += row.input_tokens;
  into.outputTokens += row.output_tokens;
  into.costMicros += row.provider_cost_micros;
  into.chargedMicros += row.charged_micros;
}

export function aiTotals(rows: AdminAiSummaryRow[]): AiTotals {
  const total = zero();
  for (const row of rows) add(total, row);
  return total;
}

export function aiTotalsByModel(rows: AdminAiSummaryRow[]): AiModelTotals[] {
  const byModel = new Map<string, AiModelTotals>();
  for (const row of rows) {
    const key = `${row.provider} ${row.model}`;
    const entry = byModel.get(key) ?? { ...zero(), provider: row.provider, model: row.model };
    add(entry, row);
    byModel.set(key, entry);
  }
  return [...byModel.values()].sort((a, b) => b.requests - a.requests || a.model.localeCompare(b.model));
}

export const perMillionTokens = (micros: number): string => `$${(micros / 1_000_000).toFixed(2)}`;
