<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '../../lib/i18n';
  import { adminErrorText } from '../error-text';
  import InfoTip from '../../components/InfoTip.svelte';
  import { adminBilling } from './admin-billing.svelte';
  import BillingOverviewPanel from './BillingOverviewPanel.svelte';
  import BillingCatalog from './BillingCatalog.svelte';
  import BillingMoneyLists from './BillingMoneyLists.svelte';
  import BillingCreditsPanel from './BillingCreditsPanel.svelte';
  import BillingReconciliation from './BillingReconciliation.svelte';
  import BillingAiCosts from './BillingAiCosts.svelte';
  import BillingSettingsPanel from './BillingSettingsPanel.svelte';

  type Tab = 'overview' | 'catalog' | 'subscriptions' | 'payments' | 'adjustments' | 'credits' | 'reconciliation' | 'aiCosts' | 'settings' | 'audit';
  const tabs: Tab[] = ['overview', 'catalog', 'subscriptions', 'payments', 'adjustments', 'credits', 'reconciliation', 'aiCosts', 'settings', 'audit'];
  let tab = $state<Tab>('overview');

  onMount(() => void adminBilling.load());
  const ov = $derived(adminBilling.overview);
</script>

<section class="ins" aria-labelledby="bill-title" data-testid="admin-billing">
  <div class="ins-head">
    <h1 id="bill-title" class="ins-h1">{t('adminBilling.title')}</h1>
  </div>
  <div class="ins-explain"><p>{t('adminBilling.what')}</p></div>

  {#if adminBilling.error}<div class="ins-banner" role="alert">{adminErrorText(adminBilling.error)}</div>{/if}
  {#if adminBilling.confirming}
    <div class="confirm" role="alertdialog" aria-live="assertive" data-testid="admin-billing-confirm">
      <p>{t('adminBilling.confirm')}</p>
      <button type="button" class="ins-btn" onclick={() => adminBilling.answer(false)}>{t('admin.confirm.cancel')}</button>
      <button type="button" class="ins-btn on" onclick={() => adminBilling.answer(true)} data-testid="admin-billing-confirm-yes">OK</button>
    </div>
  {/if}

  {#if ov && !ov.role}
    <div class="ins-notice" data-testid="admin-billing-no-role"><p>{t('adminBilling.noRole')}</p></div>
  {:else if ov}
    <div class="ins-toolbar bar">
      <div class="seg" role="group" aria-label={t('adminBilling.mode.test')}>
        {#each ['test', 'live'] as const as m (m)}
          <button class="ins-btn" class:on={adminBilling.mode === m} aria-pressed={adminBilling.mode === m} onclick={() => (adminBilling.mode = m)} data-testid="admin-billing-mode-{m}">{t(`adminBilling.mode.${m}`)}</button>
        {/each}
        <InfoTip text={t('adminBilling.modeTip')} />
      </div>
      <label class="lbl">{t('adminBilling.from')} <input class="ins-input" type="date" bind:value={adminBilling.from} /></label>
      <label class="lbl">{t('adminBilling.to')} <input class="ins-input" type="date" bind:value={adminBilling.to} /></label>
      <span class="ins-tag" data-testid="admin-billing-provider">{t('adminBilling.provider')}: {ov.provider ?? '—'}{ov.configured ? '' : ` · ${t('adminBilling.notConfigured')}`}</span>
      {#if ov.mode === 'test'}<span class="ins-tag sandbox">{t('adminBilling.mode.test')}</span>{/if}
    </div>
    {#if ov.problem}<div class="ins-notice"><p>{ov.problem}</p></div>{/if}
    {#if adminBilling.mode === 'live' && !ov.live_allowed}<div class="ins-notice" data-testid="admin-billing-live-locked"><p>{t('adminBilling.liveReadOnly')}</p></div>{/if}

    <div class="tabs" role="tablist" aria-label={t('adminBilling.title')}>
      {#each tabs as key (key)}
        <button role="tab" class="ins-btn" class:on={tab === key} aria-selected={tab === key} onclick={() => (tab = key)} data-testid="admin-billing-tab-{key}">{t(`adminBilling.tab.${key}`)}</button>
      {/each}
      {#if ov.simulator}
        <span class="ins-tag">{t('adminBilling.tab.simulator')}</span>
      {/if}
    </div>

    {#key `${adminBilling.mode}|${adminBilling.from}|${adminBilling.to}`}
      {#if tab === 'overview'}<BillingOverviewPanel />
      {:else if tab === 'catalog'}<BillingCatalog />
      {:else if tab === 'subscriptions'}<BillingMoneyLists kind="subscriptions" />
      {:else if tab === 'payments'}<BillingMoneyLists kind="transactions" />
      {:else if tab === 'adjustments'}<BillingMoneyLists kind="adjustments" />
      {:else if tab === 'credits'}<BillingCreditsPanel />
      {:else if tab === 'reconciliation'}<BillingReconciliation />
      {:else if tab === 'aiCosts'}<BillingAiCosts />
      {:else if tab === 'settings'}<BillingSettingsPanel />
      {:else}<BillingMoneyLists kind="audit" />{/if}
    {/key}
  {/if}
</section>

<style>
  .bar { flex-wrap: wrap; gap: 8px; }
  .seg { display: inline-flex; gap: 4px; align-items: center; }
  .lbl { display: inline-flex; align-items: center; gap: 4px; font-size: 0.76rem; color: var(--st-text-2); }
  .tabs { display: flex; gap: 4px; flex-wrap: wrap; margin: 10px 0 12px; }
  .sandbox { border-color: var(--st-warn, #e0a030); }
  .confirm {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 8px;
    margin: 8px 0;
    padding: 10px 12px;
    background: color-mix(in srgb, var(--st-warn, #e0a030) 12%, transparent);
    border-left: 2px solid var(--st-warn, #e0a030);
    border-radius: var(--st-radius);
  }
  .confirm p { flex: 1 1 18rem; margin: 0; font-size: 0.8rem; color: var(--st-text); }
</style>
