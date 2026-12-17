<script lang="ts">
  import './billing.css';
  import { t, tp, i18n } from '../../lib/i18n';
  import { errorText } from '../../lib/api/error-text';
  import { ask } from '../../lib/store/ask.svelte';
  import { billingStore } from '../../lib/billing/store.svelte';
  import { formatCredits, formatDate } from '../../lib/billing/format';
  import type { CreditOrigin } from '../../lib/api/billing';
  import InfoTip from '../InfoTip.svelte';

  const account = $derived(billingStore.account!);
  const sub = $derived(account.subscription);
  const credits = $derived(account.credits);
  const origins: CreditOrigin[] = ['subscription', 'purchase', 'welcome', 'promo', 'admin', 'compensation', 'legacy'];
  const tone: Record<string, string> = { active: 'ok', trialing: 'ok', past_due: 'warn', paused: 'warn', canceled: 'err' };
  let note = $state<string | null>(null);

  const c = (micros: number) => formatCredits(micros, i18n.locale);
  const d = (iso: string | null | undefined) => formatDate(iso, i18n.locale);

  async function cancel() {
    if (!(await ask(tp('billing.cancelConfirm', { date: d(sub?.current_period_end) }), { danger: true }))) return;
    await billingStore.cancel();
  }

  async function paymentMethod() {
    note = null;
    try {
      if ((await billingStore.updatePaymentMethod()) === 'simulated') note = t('billing.simulatedNoPayment');
    } catch (e) {
      note = errorText(e);
    }
  }
</script>

<section class="acct" data-testid="billing-account">
  <div class="bl-card">
    <div class="row">
      <h3 class="bl-h3">{t('billing.currentPlan')}: <span data-testid="billing-current-plan">{sub?.plan ? billingStore.products.find((p) => p.key === sub.plan)?.name ?? sub.plan : billingStore.products.find((p) => p.key === 'free')?.name ?? 'Free'}</span></h3>
      {#if sub}<span class="bl-pill {tone[sub.status]}" data-testid="billing-status">{t(`billing.status.${sub.status}`)}</span>{/if}
    </div>
    {#if sub && sub.status !== 'canceled'}
      <p class="bl-sub">{sub.cancel_at_period_end ? tp('billing.ends', { date: d(sub.current_period_end) }) : tp('billing.renews', { date: d(sub.current_period_end) })}</p>
    {/if}
    {#if sub?.status === 'past_due'}<p class="bl-msg warn">{t('billing.pastDueTip')}</p>{/if}
    <div class="bl-actions">
      {#if sub && sub.status !== 'canceled'}
        {#if sub.cancel_at_period_end}
          <button class="bl-btn primary" disabled={billingStore.busy} onclick={() => billingStore.reactivate()} data-testid="billing-reactivate">{t('billing.reactivate')}</button>
        {:else}
          <button class="bl-btn" disabled={billingStore.busy} onclick={cancel} data-testid="billing-cancel">{t('billing.cancel')}</button>
        {/if}
        <button class="bl-btn" disabled={billingStore.busy} onclick={paymentMethod}>{t('billing.paymentMethod')}</button>
        <button class="bl-btn" disabled={billingStore.busy} onclick={() => billingStore.openPortal()}>{t('billing.portal')}</button>
      {:else}
        <button class="bl-btn primary" onclick={() => (billingStore.tab = 'plans')}>{t('billing.tab.plans')}</button>
      {/if}
    </div>
    {#if note}<p class="bl-msg info">{note}</p>{/if}
  </div>

  <h3 class="bl-h4">{t('billing.available')} <InfoTip text={t('billing.creditsTip')} /></h3>
  <div class="total" data-testid="billing-credits-total">{c(credits.balance_micros)}</div>
  {#if credits.balance_micros < 0}
    <p class="bl-msg warn">{tp('billing.owed', { n: c(-credits.balance_micros) })}</p>
  {:else if credits.balance_micros === 0}
    <p class="bl-msg info">{t('billing.outOfCredits')}</p>
  {/if}
  <table class="bl-table">
    <tbody>
      {#each origins.filter((o) => credits.by_origin[o] > 0) as origin (origin)}
        <tr data-testid="billing-origin-{origin}"><td>{t(`billing.origin.${origin}`)}</td><td class="bl-num">{c(credits.by_origin[origin])}</td></tr>
      {/each}
    </tbody>
  </table>

  <h3 class="bl-h4">{t('billing.expiring')}</h3>
  {#if credits.expiring.length}
    <ul class="bl-list">
      {#each credits.expiring as lot, i (i)}
        <li>{tp('billing.expiresOn', { n: c(lot.remaining_micros), date: d(lot.expires_at) })} · {t(`billing.origin.${lot.origin}`)}</li>
      {/each}
    </ul>
  {:else}
    <p class="bl-msg info">{t('billing.noExpiring')}</p>
  {/if}

  {#if account.sandbox}
    {#if account.live_credits}<p class="bl-msg info live">{tp('billing.liveBalance', { n: c(account.live_credits.balance_micros) })}</p>{/if}
    <div class="bl-actions sim">
      <button class="bl-btn" disabled={billingStore.busy || credits.balance_micros <= 0} onclick={() => billingStore.simulateUse(50)} data-testid="billing-simulate-use">{t('billing.simulateUse')}</button>
    </div>
  {/if}
  {#if billingStore.error}<p class="bl-msg err" role="alert">{errorText(billingStore.error)}</p>{/if}
</section>

<style>
  .acct { display: flex; flex-direction: column; gap: 8px; max-width: 640px; }
  .row { display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap; }
  .total { font-size: 1.4rem; font-weight: 600; font-variant-numeric: tabular-nums; }
  .live { margin-top: 10px; }
  .sim { margin-top: 4px; }
</style>
