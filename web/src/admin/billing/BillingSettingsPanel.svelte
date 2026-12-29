<script lang="ts">
  import { untrack } from 'svelte';
  import { t } from '../../lib/i18n';
  import InfoTip from '../../components/InfoTip.svelte';
  import { adminBillingApi, type SalesState } from './api';
  import { policyChanges } from './policy-changes';
  import { adminBilling } from './admin-billing.svelte';

  let reason = $state('');
  const mode = $derived(adminBilling.mode);
  const saved = $derived((mode === 'live' ? adminBilling.overview?.live_policy : adminBilling.overview?.policy) ?? {});
  const undecided = $derived(mode === 'live' ? (adminBilling.overview?.live_undecided ?? []) : []);
  const sales = $derived(adminBilling.overview?.sales?.[mode] ?? 'closed');
  let policy = $state<Record<string, any>>(untrack(() => ({ ...saved })));
  let access = $state<{ email: string; billing_role: string | null }[]>([]);

  $effect(() => {
    untrack(() => void adminBilling.run(() => adminBillingApi.access()).then((rows) => (access = rows ?? [])));
  });

  const choices: Record<string, string[]> = {
    spending_order: ['expiring_first', 'oldest_first'],
    plan_change_credits: ['prorated_difference', 'none'],
    refund_credits: ['proportional', 'all_granted'],
    chargeback_credits: ['all_granted', 'proportional'],
    refund_reach: ['lot_then_balance', 'lot_only'],
    refund_expired: ['skip', 'include'],
    top_ups: ['plan_exhausted', 'plan', 'anyone'],
    tax_category: ['standard', 'saas'],
  };

  async function savePolicy() {
    const changes = policyChanges(saved, policy);
    if (await adminBilling.change(reason, (r) => adminBillingApi.setPolicy(changes, mode, r))) await reload();
  }

  async function setSales(state: SalesState) {
    if (await adminBilling.change(reason, (r) => adminBillingApi.setSales(state, mode, r))) await reload();
  }

  async function reload() {
    const shown = mode;
    await adminBilling.load();
    adminBilling.mode = shown;
  }

  async function setEnabled(enabled: boolean) {
    if (await adminBilling.change(reason, (r) => adminBillingApi.setEnabled(enabled, r))) await adminBilling.load();
  }

  async function setRole(email: string, role: string) {
    if (await adminBilling.change(reason, (r) => adminBillingApi.setAccess(email, role || null, r))) access = (await adminBilling.run(() => adminBillingApi.access())) ?? access;
  }
</script>

<div class="ins-toolbar">
  <label class="lbl">{t('adminBilling.reason')} <input class="ins-input" bind:value={reason} data-testid="admin-billing-settings-reason" /></label>
</div>

<h2 class="ins-h">{t('adminBilling.enabled')}</h2>
<div class="ins-toolbar">
  <span class="ins-tag">{adminBilling.overview?.enabled ? 'ON' : 'OFF'}</span>
  {#if adminBilling.manager}
    <button class="ins-btn" disabled={adminBilling.busy} onclick={() => setEnabled(!adminBilling.overview?.enabled)} data-testid="admin-billing-toggle">{adminBilling.overview?.enabled ? 'OFF' : 'ON'}</button>
  {/if}
</div>

<h2 class="ins-h">{t('adminBilling.selling')} <span class="ins-tag">{t(`adminBilling.mode.${mode}`)}</span> <InfoTip text={t('adminBilling.sellingTip')} /></h2>
<div class="ins-toolbar" data-testid="admin-billing-sales">
  {#each ['closed', 'staff', 'open'] as const as state (state)}
    <button class="ins-btn" class:on={sales === state} aria-pressed={sales === state} disabled={!adminBilling.writable || adminBilling.busy || sales === state} onclick={() => setSales(state)} data-testid="admin-billing-sales-{state}">{t(`adminBilling.selling.${state}`)}</button>
  {/each}
</div>
{#if undecided.length}<div class="ins-notice" data-testid="admin-billing-undecided"><p>{t('adminBilling.undecided')} <span class="ins-mono">{undecided.join(', ')}</span></p></div>{/if}

<h2 class="ins-h">{t('adminBilling.policy')} <span class="ins-tag">{t(`adminBilling.mode.${mode}`)}</span> <InfoTip text={t('adminBilling.policyTip')} /></h2>
<form class="form" onsubmit={(e) => { e.preventDefault(); void savePolicy(); }} data-testid="admin-billing-policy">
  {#each Object.entries(choices) as [key, options] (key)}
    <label>{key}<select class="ins-select" bind:value={policy[key]} disabled={!adminBilling.writable}>{#if !options.includes(saved[key] as string)}<option disabled>{saved[key]}</option>{/if}{#each options as o (o)}<option>{o}</option>{/each}</select></label>
  {/each}
  <label>welcome_expiry_days<input class="ins-input" type="number" min="1" bind:value={policy.welcome_expiry_days} disabled={!adminBilling.writable} /></label>
  <label class="check"><input type="checkbox" bind:checked={policy.end_period_credits_on_immediate_cancel} disabled={!adminBilling.writable} /> end_period_credits_on_immediate_cancel</label>
  <label class="check"><input type="checkbox" bind:checked={policy.packs_require_plan} disabled={!adminBilling.writable} /> packs_require_plan</label>
  <label class="wide">origin_priority<span class="ins-mono">{(policy.origin_priority ?? []).join(' → ')}</span></label>
  {#if adminBilling.writable}<button class="ins-btn" type="submit" disabled={adminBilling.busy}>{t('adminBilling.save')}</button>{/if}
</form>

<h2 class="ins-h">{t('adminBilling.roles')}</h2>
<div class="ins-table-wrap">
  <table class="ins-table" data-testid="admin-billing-access">
    <tbody>
      {#each access as row (row.email)}
        <tr>
          <td>{row.email}</td>
          <td>
            <select class="ins-select" value={row.billing_role ?? ''} disabled={!adminBilling.manager || adminBilling.busy} onchange={(e) => setRole(row.email, e.currentTarget.value)} aria-label={t('adminBilling.roles')}>
              <option value="">{t('adminBilling.roleNone')}</option>
              <option value="viewer">{t('adminBilling.roleViewer')}</option>
              <option value="manager">{t('adminBilling.roleManager')}</option>
            </select>
          </td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .lbl { display: inline-flex; gap: 6px; align-items: center; font-size: 0.76rem; color: var(--st-text-2); }
  .form { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: 8px; align-items: end; }
  .form label { display: flex; flex-direction: column; gap: 3px; font-size: 0.72rem; color: var(--st-text-2); font-family: var(--st-font-mono, ui-monospace, monospace); }
  .form .check { flex-direction: row; align-items: center; gap: 6px; }
  .form .wide { grid-column: 1 / -1; }
  .form .ins-input, .form .ins-select { flex: none; width: 100%; box-sizing: border-box; }
</style>
