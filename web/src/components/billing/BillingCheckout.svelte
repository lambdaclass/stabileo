<script lang="ts">
  import './billing.css';
  import { t, tp, i18n } from '../../lib/i18n';
  import { errorText } from '../../lib/api/error-text';
  import { ApiError } from '../../lib/api/client';
  import { billingStore } from '../../lib/billing/store.svelte';
  import { formatMoney } from '../../lib/billing/format';
  import { publicHref } from '../../lib/i18n/public-routes';
  import { publishedLocale } from '../../lib/i18n/published';
  import { OFFER_PUBLISHED } from '../../lib/offer/published';

  const NOT_SOLD = ['billing_sales_closed', 'billing_policy_undecided', 'billing_price_mismatch'];
  const notSold = (e: unknown) => e instanceof ApiError && NOT_SOLD.includes(e.code);

  const flow = $derived(billingStore.flow);
  const product = $derived('product' in flow ? flow.product : null);
  const price = $derived(product?.price ?? null);
  const recurring = $derived(!!price?.interval);
  const credits = $derived((price?.credits ?? 0).toLocaleString(i18n.locale));

  const cards = [
    { number: '4242 4242 4242 4242', label: 'billing.simCard.ok' },
    { number: '4000 0000 0000 0002', label: 'billing.simCard.declined' },
    { number: '4000 0027 6000 3184', label: 'billing.simCard.later' },
  ];
  const countries = ['US', 'AR', 'MX', 'BR', 'ES', 'DE', 'GB'];
  let card = $state(cards[0].number);
  let country = $state('US');

  const priceText = $derived(price ? formatMoney(price.unit_amount, price.currency, i18n.locale) : '');
  const countryName = (code: string) => new Intl.DisplayNames([i18n.locale], { type: 'region' }).of(code) ?? code;
</script>

<section class="co" aria-live="polite" data-testid="billing-checkout">
  {#if product}
    <div class="summary">
      <h3 class="bl-h3">{product.name}</h3>
      {#if price}
        <span class="bl-price">{recurring ? tp('billing.perMonth', { price: priceText }) : priceText}</span>
      {/if}
    </div>
  {/if}

  {#if flow.step === 'confirm'}
    <h4 class="bl-h4">{t('billing.confirmTitle')}</h4>
    <ul class="bl-list">
      <li>{tp('billing.confirmCredits', { n: credits })}</li>
      {#if recurring}<li>{t('billing.confirmRenews')}</li>{/if}
      <li>{t('billing.confirmTaxes')}</li>
    </ul>
    <div class="withdrawal" role="note" data-testid="billing-withdrawal">
      <strong>{t('billing.withdrawalTitle')}</strong>
      <p>{t('billing.withdrawal')}</p>
    </div>
    <p class="bl-msg info" data-testid="billing-accept">{t('billing.accept')} <a href={publicHref('/terms', publishedLocale('/terms', i18n.locale))} target="_blank" rel="noopener">{t('billing.acceptTerms')}</a>{#if OFFER_PUBLISHED}, <a href={publicHref('/refunds', publishedLocale('/refunds', i18n.locale))} target="_blank" rel="noopener">{t('billing.acceptRefunds')}</a>{/if}</p>
    <div class="bl-actions">
      <button class="bl-btn primary" onclick={() => billingStore.confirm()} data-testid="billing-confirm">
        {flow.change ? t('billing.switch') : t('billing.goToPay')}
      </button>
      <button class="bl-btn quiet" onclick={() => billingStore.back()}>{t('billing.back')}</button>
    </div>
  {:else if flow.step === 'opening'}
    <p class="bl-msg info" role="status">{t('billing.loading')}</p>
  {:else if flow.step === 'simulated' || flow.step === 'declined'}
    <h4 class="bl-h4">{t('billing.simTitle')}</h4>
    <p class="bl-msg warn">{t('billing.sandbox')}</p>
    {#if flow.step === 'declined'}<p class="bl-msg err" role="alert" data-testid="billing-declined">{t('billing.declined')}</p>{/if}
    <fieldset class="cards">
      <legend>{t('billing.simCard')}</legend>
      {#each cards as option (option.number)}
        <label class="card">
          <input type="radio" name="sim-card" value={option.number} bind:group={card} />
          <span class="mono">{option.number}</span>
          <span class="bl-sub">{t(option.label)}</span>
        </label>
      {/each}
    </fieldset>
    <label class="field">
      <span>{t('billing.simCountry')}</span>
      <select bind:value={country} data-testid="billing-sim-country">
        {#each countries as code (code)}<option value={code}>{countryName(code)}</option>{/each}
      </select>
    </label>
    <div class="bl-actions">
      <button class="bl-btn primary" disabled={billingStore.busy} onclick={() => billingStore.simulatePay(card, country)} data-testid="billing-sim-pay">{t('billing.simPay')}</button>
      <button class="bl-btn quiet" onclick={() => billingStore.back()}>{t('billing.back')}</button>
    </div>
  {:else if flow.step === 'waiting' || flow.step === 'pending'}
    <p class="bl-msg info" role="status">{flow.step === 'waiting' ? t('billing.waiting') : t('billing.stillPending')}</p>
    <p class="bl-msg info">{t('billing.waitingTip')}</p>
    <div class="bl-actions">
      <button class="bl-btn" onclick={() => billingStore.check()} data-testid="billing-check">{t('billing.checkNow')}</button>
      <button class="bl-btn quiet" onclick={() => billingStore.back()}>{t('billing.close')}</button>
    </div>
  {:else if flow.step === 'done'}
    <p class="bl-msg ok" role="status" data-testid="billing-done">
      {product?.kind === 'plan' ? t('billing.donePlan') : tp('billing.done', { n: credits })}
    </p>
    <div class="bl-actions">
      <button class="bl-btn primary" onclick={() => { billingStore.back(); billingStore.tab = 'account'; }}>{t('billing.tab.account')}</button>
    </div>
  {:else if flow.step === 'closed'}
    <p class="bl-msg err" role="alert" data-testid="billing-closed">{t('billing.status.canceled')}</p>
    <div class="bl-actions"><button class="bl-btn" onclick={() => billingStore.back()}>{t('billing.back')}</button></div>
  {:else if flow.step === 'error'}
    <p class="bl-msg err" role="alert">{notSold(flow.error) ? t('billing.salesClosed') : errorText(flow.error) || t('billing.error')}</p>
    <div class="bl-actions"><button class="bl-btn" onclick={() => billingStore.back()}>{t('billing.back')}</button></div>
  {/if}
</section>

<style>
  .co { display: flex; flex-direction: column; gap: 10px; padding: 16px 18px 18px; overflow-y: auto; max-width: 560px; }
  .summary { display: flex; align-items: baseline; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .withdrawal { padding: 10px 12px; border: 2px solid var(--st-warn, var(--st-accent)); border-radius: var(--st-radius); color: var(--st-text); font-size: 0.8rem; line-height: 1.45; }
  .withdrawal strong { font-size: 0.86rem; }
  .withdrawal p { margin: 4px 0 0; }
  .cards { display: flex; flex-direction: column; gap: 6px; margin: 0; padding: 8px 10px; border: 1px solid var(--st-hair); border-radius: var(--st-radius); }
  legend { font-size: 0.72rem; color: var(--st-text-2); padding: 0 4px; }
  .card { display: flex; align-items: center; gap: 8px; font-size: 0.74rem; cursor: pointer; min-height: 32px; }
  .mono { font-family: var(--st-font-mono, ui-monospace, monospace); }
  .field { display: flex; flex-direction: column; gap: 4px; font-size: 0.72rem; color: var(--st-text-2); }
  select { padding: 6px 8px; background: var(--st-surface-2); border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); color: var(--st-text); font: inherit; min-height: 32px; }
  @media (max-width: 640px) { .co { padding: 12px; max-width: none; } }
</style>
