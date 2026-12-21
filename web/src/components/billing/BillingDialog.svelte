<script lang="ts">
  import { t, tp, i18n } from '../../lib/i18n';
  import { formatDate } from '../../lib/billing/format';
  import { errorText } from '../../lib/api/error-text';
  import { billingStore, type BillingTab } from '../../lib/billing/store.svelte';
  import InfoTip from '../InfoTip.svelte';
  import BillingPlans from './BillingPlans.svelte';
  import BillingAccountTab from './BillingAccountTab.svelte';
  import BillingSpend from './BillingSpend.svelte';
  import BillingHistory from './BillingHistory.svelte';
  import BillingCheckout from './BillingCheckout.svelte';

  const tabs: BillingTab[] = ['plans', 'account', 'spend', 'history'];
  const environment = $derived(
    billingStore.config?.client?.provider === 'simulated'
      ? t('billing.env.simulator')
      : billingStore.config?.client?.provider === 'paddle'
        ? t('billing.env.paddleSandbox')
        : t('billing.sandbox'),
  );
  const noticeText = $derived.by(() => {
    const n = billingStore.notice;
    if (!n) return '';
    if (n.kind === 'pending') return t('billing.changePending');
    const params = { date: formatDate(n.date, i18n.locale), plan: n.plan ?? '' };
    return tp(n.kind === 'canceled' ? 'billing.canceledToast' : 'billing.reactivatedToast', params);
  });
  let panel = $state<HTMLDivElement | null>(null);

  $effect(() => {
    if (billingStore.open) queueMicrotask(() => panel?.focus());
  });

  $effect(() => {
    if (billingStore.open && billingStore.tab === 'history' && billingStore.account) void billingStore.loadHistory().catch(() => {});
  });

  $effect(() => {
    void billingStore.flow.step;
    void billingStore.tab;
    if (billingStore.open && !panel?.contains(document.activeElement)) queueMicrotask(() => panel?.focus());
  });

  function onKey(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !billingStore.open || document.querySelector('dialog[open]')) return;
    billingStore.close();
  }

  function onTabKey(e: KeyboardEvent, index: number) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    billingStore.tab = tabs[(index + step + tabs.length) % tabs.length];
    document.getElementById(`billing-tab-${billingStore.tab}`)?.focus();
  }
</script>

<svelte:window onkeydown={onKey} />

{#if billingStore.open}
  <div class="bl-overlay" role="presentation" onclick={(e) => { if (e.target === e.currentTarget) billingStore.close(); }}>
    <div
      class="bl"
      role="dialog"
      aria-modal="true"
      aria-labelledby="billing-title"
      tabindex="-1"
      bind:this={panel}
      data-testid="billing-dialog"
    >
      <header class="bl-head">
        <h2 id="billing-title">{t('billing.open')}</h2>
        {#if billingStore.sandbox}
          <span class="bl-sandbox" data-testid="billing-sandbox">
            {environment}
            <InfoTip text={t('billing.sandboxTip')} label={environment} />
          </span>
        {/if}
        <button class="bl-x" onclick={() => billingStore.close()} aria-label={t('billing.close')}>×</button>
      </header>

      <div class="bl-notice-slot" role="status" aria-live="polite" data-testid="billing-notice-region">
        {#if billingStore.notice}
          <p class="bl-msg {billingStore.notice.kind === 'pending' ? 'info' : 'ok'} bl-notice" data-testid="billing-notice">
            <span>{noticeText}</span>
            <button class="bl-notice-x" onclick={() => billingStore.dismissNotice()} aria-label={t('billing.close')}>×</button>
          </p>
        {/if}
        {#if billingStore.blockedLink}
          <p class="bl-msg warn bl-notice" data-testid="billing-blocked">
            <span>{t('billing.popupBlocked')} <a href={billingStore.blockedLink} target="_blank" rel="noopener noreferrer">{t('billing.openHere')}</a></span>
            <button class="bl-notice-x" onclick={() => (billingStore.blockedLink = null)} aria-label={t('billing.close')}>×</button>
          </p>
        {/if}
      </div>

      {#if billingStore.flow.step !== 'idle'}
        <BillingCheckout />
      {:else}
        <div class="bl-tabs" role="tablist" aria-label={t('billing.open')}>
          {#each tabs as tab, i (tab)}
            <button
              id="billing-tab-{tab}"
              role="tab"
              class="bl-tab"
              aria-selected={billingStore.tab === tab}
              aria-controls="billing-panel"
              tabindex={billingStore.tab === tab ? 0 : -1}
              onclick={() => (billingStore.tab = tab)}
              onkeydown={(e) => onTabKey(e, i)}
              data-testid="billing-tab-{tab}"
            >{t(`billing.tab.${tab}`)}</button>
          {/each}
        </div>

        <div id="billing-panel" class="bl-body" role="tabpanel" aria-labelledby="billing-tab-{billingStore.tab}">
          {#if billingStore.loading && !billingStore.products.length}
            <p class="bl-muted" role="status">{t('billing.loading')}</p>
          {:else if billingStore.error && !billingStore.products.length}
            <p class="bl-err" role="alert">{errorText(billingStore.error) || t('billing.error')}</p>
            <button class="bl-btn" onclick={() => billingStore.load()}>{t('billing.retry')}</button>
          {:else if billingStore.tab === 'plans'}
            <BillingPlans />
          {:else if !billingStore.account}
            <p class="bl-muted">{t('billing.signIn')}</p>
          {:else if billingStore.tab === 'account'}
            <BillingAccountTab />
          {:else if billingStore.tab === 'spend'}
            <BillingSpend />
          {:else}
            <BillingHistory />
          {/if}
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .bl-overlay {
    position: fixed;
    inset: 0;
    z-index: 450;
    display: flex;
    align-items: center;
    justify-content: center;
    background: color-mix(in srgb, var(--st-bg) 72%, transparent);
  }
  .bl {
    display: flex;
    flex-direction: column;
    width: min(920px, calc(100vw - 32px));
    max-height: calc(100vh - 48px);
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    box-shadow: 0 8px 32px rgba(0, 0, 0, 0.35);
    color: var(--st-text);
    outline: none;
    position: relative;
  }
  .bl-head {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 14px 52px 10px 18px;
    border-bottom: 1px solid var(--st-hair);
    flex-wrap: wrap;
  }
  h2 { margin: 0; font-size: 1rem; font-weight: 600; }
  .bl-sandbox {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    padding: 2px 8px;
    border: 1px solid color-mix(in srgb, var(--st-warn) 55%, transparent);
    background: var(--st-warn-bg);
    color: var(--st-text);
    border-radius: 999px;
    font-size: 0.68rem;
  }
  .bl-x {
    position: absolute;
    top: 10px;
    right: 12px;
    width: 30px;
    height: 30px;
    background: transparent;
    border: 1px solid transparent;
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font-size: 1.1rem;
    cursor: pointer;
  }
  .bl-x:hover, .bl-x:focus-visible { border-color: var(--st-hair-strong); color: var(--st-text); }
  .bl-tabs { display: flex; gap: 2px; padding: 8px 18px 0; border-bottom: 1px solid var(--st-hair); }
  .bl-tab {
    padding: 7px 12px;
    background: transparent;
    border: none;
    border-bottom: 2px solid transparent;
    color: var(--st-text-2);
    font: inherit;
    font-size: 0.78rem;
    cursor: pointer;
  }
  .bl-tab[aria-selected='true'] { border-bottom-color: var(--st-interactive, var(--st-accent)); color: var(--st-text); font-weight: 600; }
  .bl-tab:focus-visible { outline: 2px solid var(--st-interactive, var(--st-accent)); outline-offset: -2px; }
  .bl-body { padding: 16px 18px 18px; overflow-y: auto; }
  .bl-muted { margin: 0; font-size: 0.76rem; color: var(--st-text-3); }
  .bl-err { margin: 0 0 8px; font-size: 0.74rem; color: var(--st-danger); }
  .bl-btn {
    padding: 5px 10px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font: inherit;
    font-size: 0.72rem;
    cursor: pointer;
  }
  @media (max-width: 640px) {
    .bl-overlay { align-items: stretch; }
    .bl { width: 100vw; max-height: 100vh; height: 100%; border-radius: 0; border: none; }
    .bl-body { padding: 12px; }
    .bl-tabs { padding: 6px 12px 0; overflow-x: auto; }
  }
</style>
