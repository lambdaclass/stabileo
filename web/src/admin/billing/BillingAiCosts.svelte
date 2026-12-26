<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../../lib/i18n';
  import { adminBillingApi } from './api';
  import { adminBilling } from './admin-billing.svelte';
  import { usd } from './format';

  let report = $state<Record<string, any> | null>(null);

  $effect(() => {
    const period = { from: adminBilling.from, to: adminBilling.to };
    untrack(() => void adminBilling.run(() => adminBillingApi.aiCosts(period)).then((r) => (report = r)));
  });

  const rows = $derived(report ? Object.entries(report.by_operation as Record<string, any>).sort((a, b) => b[1].cost_reported_micros - a[1].cost_reported_micros) : []);
  const n = (v: number | null | undefined) => (v ?? 0).toLocaleString('en');
  const ms = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${(v / 1000).toFixed(1)} s`);
</script>

{#if report}
  <p class="ins-muted">{t('adminBilling.byokNote')}</p>
  <div class="ins-table-wrap">
    <table class="ins-table" data-testid="admin-billing-ai-costs">
      <thead>
        <tr>
          <th>{t('adminBilling.operation')}</th><th class="num">{t('adminBilling.requests')}</th><th class="num">{t('adminBilling.retries')}</th>
          <th class="num">{t('adminBilling.failedRequests')}</th><th class="num">{t('adminBilling.tokensIn')}</th><th class="num">{t('adminBilling.tokensOut')}</th>
          <th class="num">{t('adminBilling.costReported')}</th><th class="num">{t('adminBilling.costEstimated')}</th>
          <th class="num">{t('adminBilling.costP')}</th><th class="num">{t('adminBilling.durationP')}</th>
        </tr>
      </thead>
      <tbody>
        {#each [...rows, ['Σ', report.totals]] as [op, r] (op)}
          <tr class:total={op === 'Σ'}>
            <td class="ins-mono">{op}</td><td class="num">{n(r.requests)}</td><td class="num">{n(r.retries)}</td><td class="num">{n(r.failed)}</td>
            <td class="num">{n(r.input_tokens)}</td><td class="num">{n(r.output_tokens)}</td><td class="num">{usd(r.cost_reported_micros)}</td>
            <td class="num">{r.cost_missing_requests ? `${usd(r.cost_estimated_micros)} (${n(r.cost_missing_requests)})` : '—'}</td>
            <td class="num">{usd(r.cost_p50_micros)} · {usd(r.cost_p90_micros)} · {usd(r.cost_p95_micros)} · {usd(r.cost_p99_micros)}</td>
            <td class="num">{ms(r.duration_p50_ms)} · {ms(r.duration_p95_ms)}</td>
          </tr>
        {/each}
      </tbody>
    </table>
  </div>
  <p class="ins-muted">{t('adminBilling.sessions')}: {n(report.sessions.sessions)} · {t('adminBilling.costP')} {usd(report.sessions.cost_p50_micros)} · {usd(report.sessions.cost_p90_micros)} · {usd(report.sessions.cost_p95_micros)} · {usd(report.sessions.cost_p99_micros)}</p>
{/if}

<style>
  .total td { font-weight: 600; }
</style>
