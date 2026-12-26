<script lang="ts">
  import { t, tp } from '../../lib/i18n';
  import InfoTip from '../../components/InfoTip.svelte';
  import { adminBillingApi } from './api';
  import { adminBilling } from './admin-billing.svelte';
  import { credits, date } from './format';

  let accountId = $state('');
  let amount = $state(100);
  let origin = $state('promo');
  let expiresAt = $state('');
  let reason = $state('');
  let lookup = $state('');
  let movements = $state<{ rows: Record<string, any>[]; email: string; balance: number } | null>(null);

  async function show() {
    const id = lookup.trim();
    if (!id) return;
    const found = await adminBilling.run(() => adminBillingApi.ledger(id, { mode: adminBilling.mode, limit: 100 }));
    movements = found ? { rows: found.data, email: (found.meta as any).account_email, balance: (found.meta as any).balance_micros } : null;
  }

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

<h2 class="ins-h">{t('adminBilling.movements')} <InfoTip text={t('adminBilling.movementsTip')} /></h2>
<form class="lookup" onsubmit={(e) => { e.preventDefault(); void show(); }} data-testid="admin-billing-movements">
  <label>{t('adminBilling.accountId')}<input class="ins-input ins-mono" bind:value={lookup} /></label>
  <span class="ins-tag">{t(`adminBilling.mode.${adminBilling.mode}`)}</span>
  <button class="ins-btn" type="submit" disabled={adminBilling.busy || !lookup.trim()}>{t('adminBilling.show')}</button>
</form>
{#if movements}
  <p class="ins-muted">{tp('adminBilling.balanceNow', { email: movements.email, n: credits(movements.balance) })}</p>
  <div class="ins-table-wrap">
    <table class="ins-table">
      <thead>
        <tr><th>{t('adminBilling.date')} (UTC)</th><th>{t('adminBilling.col.movement')}</th><th class="num">{t('adminBilling.col.change')}</th><th class="num">{t('adminBilling.col.balance')}</th><th>{t('adminBilling.col.note')}</th></tr>
      </thead>
      <tbody>
        {#each movements.rows as row (row.id)}
          <tr><td>{date(row.inserted_at)}</td><td class="ins-mono">{row.kind}</td><td class="num">{row.amount_micros < 0 ? '−' : '+'}{credits(Math.abs(row.amount_micros))}</td><td class="num">{credits(row.balance_after_micros)}</td><td>{row.note ?? ''}</td></tr>
        {:else}
          <tr><td colspan="5" class="ins-muted">{t('adminBilling.none')}</td></tr>
        {/each}
      </tbody>
    </table>
  </div>
{/if}

<style>
  .form { display: grid; grid-template-columns: repeat(auto-fill, minmax(170px, 1fr)); gap: 8px; align-items: end; }
  .form label { display: flex; flex-direction: column; gap: 3px; font-size: 0.74rem; color: var(--st-text-2); }
  .form .wide { grid-column: span 2; }
  .form .ins-input, .form .ins-select, .lookup .ins-input { flex: none; width: 100%; box-sizing: border-box; }
  .lookup { display: flex; gap: 8px; align-items: end; flex-wrap: wrap; margin-bottom: 8px; }
  .lookup label { display: flex; flex-direction: column; gap: 3px; font-size: 0.74rem; color: var(--st-text-2); min-width: 22rem; }
</style>
