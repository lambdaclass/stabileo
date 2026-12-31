<script lang="ts">
  import './billing.css';
  import { t, tp, i18n } from '../../lib/i18n';
  import { OFFER } from '../../lib/offer/offer';
  import { billingStore } from '../../lib/billing/store.svelte';
  import { formatMoney, formatCredits } from '../../lib/billing/format';
  import type { BillingProduct } from '../../lib/api/billing';
  import InfoTip from '../InfoTip.svelte';

  const account = $derived(billingStore.account);

  function priceLine(p: BillingProduct): string {
    if (!p.price || p.price.unit_amount === 0) return t('billing.free');
    const price = formatMoney(p.price.unit_amount, p.price.currency, i18n.locale);
    if (p.price.interval === 'month') return tp('billing.perMonth', { price });
    if (p.price.interval === 'year') return tp('billing.perYear', { price });
    return tp('billing.oneTime', { price });
  }

  function isCurrent(p: BillingProduct): boolean {
    return (account?.plan ?? 'free') === p.key;
  }

  const n = (value: number) => value.toLocaleString(i18n.locale);
  const closed = $derived(account?.can_buy === false);
  const topUp = $derived(account?.top_up ?? null);
  const proName = $derived(billingStore.plans.find((p) => p.price && p.price.unit_amount > 0)?.name ?? OFFER.plan.name);
  const topUpReason = $derived(
    !topUp || topUp.allowed
      ? null
      : topUp.reason === 'included_credits_left'
        ? tp('billing.topUp.includedLeft', { n: formatCredits(topUp.quota.left_micros, i18n.locale) })
        : tp('billing.topUp.planRequired', { plan: proName }),
  );
</script>

{#if closed}<p class="bl-msg info closed" role="status" data-testid="billing-sales-closed">{t('billing.salesClosed')}</p>{/if}

<div class="bl-grid" data-testid="billing-plans">
  {#each billingStore.plans as plan (plan.id)}
    <article class="bl-card" class:current={isCurrent(plan)} data-testid="billing-plan-{plan.key}">
      <div class="head">
        <h3 class="bl-h3">{plan.name}</h3>
        {#if isCurrent(plan)}<span class="bl-pill ok">{t('billing.currentPlan')}</span>{/if}
      </div>
      <div class="bl-price">{priceLine(plan)}</div>
      <ul class="bl-list">
        {#if !plan.price}<li>{t('billing.feature.free')}</li>{/if}
        {#if plan.entitlements.ai_service}<li>{t('billing.feature.ai')}</li>{/if}
        {#if plan.price && plan.price.credits > 0}
          <li>{tp('billing.creditsPerPeriod', { n: n(plan.price.credits) })} <InfoTip text={t('billing.creditsTip')} /></li>
        {/if}
      </ul>
      {#if plan.price && !isCurrent(plan) && account && !closed}
        <button class="bl-btn primary" onclick={() => billingStore.choose(plan)} data-testid="billing-choose-{plan.key}">
          {account.subscription ? t('billing.switch') : t('billing.choose')}
        </button>
      {/if}
    </article>
  {/each}
</div>

{#if billingStore.packs.length}
  <h3 class="bl-h4">{t('billing.packsTitle')} <InfoTip text={t('billing.packsTip')} /></h3>
  <div class="bl-grid">
    {#each billingStore.packs as pack (pack.id)}
      <article class="bl-card" data-testid="billing-pack-{pack.key}">
        <h3 class="bl-h3">{tp('billing.creditsPack', { n: n(pack.price?.credits ?? 0) })}</h3>
        <div class="bl-price">{priceLine(pack)}</div>
        {#if account && !topUpReason && !closed}
          <button class="bl-btn" onclick={() => billingStore.choose(pack)} data-testid="billing-buy-{pack.key}">{t('billing.buy')}</button>
        {/if}
      </article>
    {/each}
  </div>
  {#if topUpReason && !closed}<p class="bl-msg info topup" data-testid="billing-topup-reason">{topUpReason}</p>{/if}
{/if}

{#if !account}<p class="bl-msg info signin">{t('billing.signIn')}</p>{/if}

<style>
  .head { display: flex; align-items: center; justify-content: space-between; gap: 6px; }
  .signin, .topup { margin-top: 12px; }
  .closed { margin-bottom: 12px; }
</style>
