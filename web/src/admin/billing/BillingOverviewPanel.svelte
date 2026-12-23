<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../../lib/i18n';
  import InfoTip from '../../components/InfoTip.svelte';
  import { adminBillingApi } from './api';
  import { adminBilling } from './admin-billing.svelte';
  import { credits, money, pct, usd } from './format';

  let m = $state<Record<string, any> | null>(null);

  $effect(() => {
    const period = adminBilling.period;
    untrack(() => void adminBilling.run(() => adminBillingApi.metrics(period)).then((data) => (m = data)));
  });

  const n = (value: number | null | undefined) => (value ?? 0).toLocaleString('en');
</script>

{#if m}
  <div class="ins-cards" data-testid="admin-billing-metrics">
    <div class="ins-card"><span class="ins-card-value" data-testid="admin-billing-mrr">{money(m.mrr)}</span><span class="ins-card-label">{t('adminBilling.mrr')}</span></div>
    <div class="ins-card"><span class="ins-card-value">{money(m.arr)}</span><span class="ins-card-label">{t('adminBilling.arr')}</span></div>
    <div class="ins-card"><span class="ins-card-value" data-testid="admin-billing-paying">{n(m.paying_accounts)}</span><span class="ins-card-label">{t('adminBilling.paying')}</span></div>
    <div class="ins-card"><span class="ins-card-value">{n(m.new_subscribers)}</span><span class="ins-card-label">{t('adminBilling.newSubs')}</span></div>
    <div class="ins-card"><span class="ins-card-value">{n(m.cancellations)}</span><span class="ins-card-label">{t('adminBilling.cancellations')}</span></div>
    <div class="ins-card"><span class="ins-card-value">{pct(m.churn_rate)}</span><span class="ins-card-label">{t('adminBilling.churn')}</span></div>
    <div class="ins-card"><span class="ins-card-value">{pct(m.conversion_rate)}</span><span class="ins-card-label">{t('adminBilling.conversion')}</span></div>
    <div class="ins-card"><span class="ins-card-value">{money(m.arpu)}</span><span class="ins-card-label">{t('adminBilling.arpu')}</span></div>
  </div>

  <div class="ins-table-wrap">
    <table class="ins-table">
      <tbody>
        <tr><td>{t('adminBilling.billed')}</td><td class="num" data-testid="admin-billing-billed">{money(m.money.billed)}</td></tr>
        <tr><td>{t('adminBilling.tax')}</td><td class="num">{money(m.money.tax)}</td></tr>
        <tr><td>{t('adminBilling.sales')}</td><td class="num">{money(m.money.sales)}</td></tr>
        <tr><td>{t('adminBilling.fees')}</td><td class="num">{money(m.money.fees)}</td></tr>
        <tr><td>{t('adminBilling.earnings')}</td><td class="num">{money(m.money.earnings)}</td></tr>
        <tr><td>{t('adminBilling.packs')}</td><td class="num">{money(m.money.pack_net)}</td></tr>
        <tr><td>{t('adminBilling.refunds')} ({n(m.refunds.count)})</td><td class="num">{money(m.refunds.amount)}</td></tr>
        <tr><td>{t('adminBilling.chargebacks')} ({n(m.chargebacks.count)})</td><td class="num">{money(m.chargebacks.amount)}</td></tr>
        <tr><td>{t('adminBilling.failed')}</td><td class="num">{n(m.failed_payments)}</td></tr>
        <tr><td>{t('adminBilling.settled')} <InfoTip text={t('adminBilling.settledTip')} /></td><td class="num">—</td></tr>
        <tr><td>{t('adminBilling.aiCost')}</td><td class="num">{usd(m.ai_cost_real_micros)}</td></tr>
        <tr><td>{t('adminBilling.creditsCost')}</td><td class="num">{usd(m.credits_cost_estimate_micros)}</td></tr>
        <tr><td>{t('adminBilling.margin')} <InfoTip text={t('adminBilling.marginTip')} /></td><td class="num">{money(Object.fromEntries(Object.entries(m.contribution_margin_estimate ?? {}).filter(([, v]) => v !== null)) as Record<string, number>)}</td></tr>
        <tr><td>{t('adminBilling.creditsGranted')}</td><td class="num">{credits(m.credits.granted_micros)}</td></tr>
        <tr><td>{t('adminBilling.creditsUsed')}</td><td class="num">{credits(m.credits.used_micros)}</td></tr>
        <tr><td>{t('adminBilling.creditsExpired')}</td><td class="num">{credits(m.credits.expired_micros)}</td></tr>
        <tr><td>{t('adminBilling.usage')}</td><td class="num">{credits(m.consumption.average_micros)} · {credits(m.consumption.p50_micros)} · {credits(m.consumption.p90_micros)} · {credits(m.consumption.p99_micros)}</td></tr>
      </tbody>
    </table>
  </div>

  <div class="ins-toolbar">
    <button class="ins-btn" disabled={adminBilling.busy} onclick={() => adminBilling.download()} data-testid="admin-billing-export">{t('adminBilling.export')}</button>
  </div>
{/if}
