<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../../lib/i18n';
  import InfoTip from '../../components/InfoTip.svelte';
  import { adminBillingApi, type AdminProduct } from './api';
  import { adminBilling } from './admin-billing.svelte';
  import { one } from './format';

  let products = $state<AdminProduct[]>([]);
  let productId = $state('');
  let form = $state({ currency: 'USD', unit_amount: 2000, interval: 'month', credits: 1000, credit_expiry: 'period_end', reason: '' });
  let reason = $state('');

  async function load() {
    products = (await adminBilling.run(() => adminBillingApi.products())) ?? [];
    if (!productId && products[0]) productId = products[0].id;
  }

  $effect(() => untrack(() => void load()));

  async function create() {
    const body = { ...form, interval: form.interval || null };
    if (await adminBilling.change(form.reason, (r) => adminBillingApi.createPrice(productId, { ...body, reason: r }))) await load();
  }

  async function setActive(priceId: string, active: boolean) {
    if (await adminBilling.change(reason, (r) => adminBillingApi.setPriceActive(priceId, active, r))) await load();
  }

  async function push(priceId: string) {
    if (await adminBilling.change(reason, (r) => adminBillingApi.pushPrice(priceId, r))) await load();
  }
</script>

<div class="ins-toolbar">
  <label class="lbl">{t('adminBilling.reason')} <input class="ins-input" bind:value={reason} data-testid="admin-billing-catalog-reason" /></label>
</div>
<div class="ins-table-wrap">
  <table class="ins-table" data-testid="admin-billing-catalog">
    <thead>
      <tr>
        <th>{t('adminBilling.product')}</th><th>{t('adminBilling.version')}</th><th class="num">{t('adminBilling.price')}</th>
        <th class="num">{t('adminBilling.credits')}</th><th>{t('adminBilling.expiry')}</th><th>{t('adminBilling.providerIds')}</th><th>{t('adminBilling.status')}</th><th></th>
      </tr>
    </thead>
    <tbody>
      {#each products as product (product.id)}
        {#each product.prices as price (price.id)}
          <tr>
            <td>{product.name} <span class="ins-mono ins-sub">{product.key}</span></td>
            <td>v{price.version}</td>
            <td class="num">{one(price.unit_amount, price.currency)}{price.interval ? ` / ${price.interval}` : ''}</td>
            <td class="num">{price.credits.toLocaleString('en')}</td>
            <td class="ins-mono">{price.credit_expiry}</td>
            <td class="ins-mono">{price.provider_prices.map((p) => `${p.provider}/${p.mode}: ${p.external_price_id}`).join(', ') || '—'}</td>
            <td><span class="ins-tag">{price.is_active ? t('adminBilling.active') : t('adminBilling.withdrawn')}</span></td>
            <td>
              {#if adminBilling.manager}
                <button class="ins-btn" disabled={adminBilling.busy} onclick={() => setActive(price.id, !price.is_active)}>{price.is_active ? t('adminBilling.withdraw') : t('adminBilling.activate')}</button>
                {#if adminBilling.overview?.provider === 'paddle'}<button class="ins-btn" disabled={adminBilling.busy} onclick={() => push(price.id)}>{t('adminBilling.push')}</button>{/if}
              {/if}
            </td>
          </tr>
        {/each}
      {/each}
    </tbody>
  </table>
</div>

{#if adminBilling.manager}
  <h2 class="ins-h">{t('adminBilling.newVersion')} <InfoTip text={t('adminBilling.newVersionTip')} /></h2>
  <form class="form" onsubmit={(e) => { e.preventDefault(); void create(); }} data-testid="admin-billing-new-price">
    <label>{t('adminBilling.product')}
      <select class="ins-select" bind:value={productId}>{#each products as p (p.id)}<option value={p.id}>{p.name}</option>{/each}</select>
    </label>
    <label>{t('adminBilling.price')} (minor unit)<input class="ins-input" type="number" min="0" bind:value={form.unit_amount} /></label>
    <label>Currency<select class="ins-select" bind:value={form.currency}>{#each ['USD', 'EUR', 'ARS', 'BRL', 'MXN'] as c (c)}<option>{c}</option>{/each}</select></label>
    <label>Interval<select class="ins-select" bind:value={form.interval}><option value="month">month</option><option value="year">year</option><option value="">one-time</option></select></label>
    <label>{t('adminBilling.credits')}<input class="ins-input" type="number" min="0" bind:value={form.credits} /></label>
    <label>{t('adminBilling.expiry')}<select class="ins-select" bind:value={form.credit_expiry}><option>period_end</option><option>never</option><option>days:30</option><option>days:365</option></select></label>
    <label class="wide">{t('adminBilling.reason')}<input class="ins-input" bind:value={form.reason} /></label>
    <button class="ins-btn" type="submit" disabled={adminBilling.busy || !productId}>{t('adminBilling.create')}</button>
  </form>
{/if}

<style>
  .lbl { display: inline-flex; gap: 6px; align-items: center; font-size: 0.76rem; color: var(--st-text-2); }
  .form { display: grid; grid-template-columns: repeat(auto-fill, minmax(160px, 1fr)); gap: 8px; align-items: end; }
  .form label { display: flex; flex-direction: column; gap: 3px; font-size: 0.74rem; color: var(--st-text-2); }
  .form .wide { grid-column: span 2; }
  .form .ins-input, .form .ins-select { flex: none; width: 100%; box-sizing: border-box; }
</style>
