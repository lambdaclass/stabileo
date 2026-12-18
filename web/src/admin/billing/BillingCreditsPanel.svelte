<script lang="ts">
  import { t } from '../../lib/i18n';
  import { adminBillingApi } from './api';
  import { adminBilling } from './admin-billing.svelte';

  let accountId = $state('');
  let amount = $state(100);
  let origin = $state('promo');
  let expiresAt = $state('');
  let reason = $state('');

  async function grant() {
    const body = {
      account_id: accountId.trim(),
      credits: Math.trunc(amount),
      origin,
      mode: adminBilling.mode,
      expires_at: expiresAt ? new Date(expiresAt).toISOString() : undefined,
    };
    if (await adminBilling.change(reason, (r) => adminBillingApi.grant({ ...body, reason: r }))) {
      accountId = '';
      reason = '';
    }
  }
</script>

<h2 class="ins-h">{t('adminBilling.grantTitle')}</h2>
{#if adminBilling.writable}
  <form class="form" onsubmit={(e) => { e.preventDefault(); void grant(); }} data-testid="admin-billing-grant">
    <label>{t('adminBilling.accountId')}<input class="ins-input ins-mono" bind:value={accountId} required /></label>
    <label>{t('adminBilling.credits')} (±)<input class="ins-input" type="number" step="1" bind:value={amount} /></label>
    <label>{t('adminBilling.origin')}
      <select class="ins-select" bind:value={origin}>
        <option value="promo">promo</option><option value="compensation">compensation</option><option value="admin">admin</option>
      </select>
    </label>
    <label>{t('adminBilling.expiresAt')}<input class="ins-input" type="date" bind:value={expiresAt} /></label>
    <label class="wide">{t('adminBilling.reason')}<input class="ins-input" bind:value={reason} /></label>
    <span class="ins-tag">{t(`adminBilling.mode.${adminBilling.mode}`)}</span>
    <button class="ins-btn" type="submit" disabled={adminBilling.busy || !accountId || !amount}>{t('adminBilling.grant')}</button>
  </form>
{:else}
  <p class="ins-muted">{t(adminBilling.manager ? 'adminBilling.liveReadOnly' : 'adminBilling.noRole')}</p>
{/if}

<style>
  .form { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 8px; align-items: end; }
  .form label { display: flex; flex-direction: column; gap: 3px; font-size: 0.74rem; color: var(--st-text-2); }
  .form .wide { grid-column: span 2; }
</style>
