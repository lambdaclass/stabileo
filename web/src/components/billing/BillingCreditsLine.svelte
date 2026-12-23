<script lang="ts">
  import './billing.css';
  import { onMount } from 'svelte';
  import { t, tp, i18n } from '../../lib/i18n';
  import { billingStore } from '../../lib/billing/store.svelte';
  import { formatCredits } from '../../lib/billing/format';

  onMount(() => {
    if (!billingStore.config) void billingStore.loadConfig().then(() => billingStore.refreshAccount().catch(() => {}));
    return billingStore.watch();
  });

  const account = $derived(billingStore.account);
</script>

{#if billingStore.available}
  <p class="bcl" data-testid="billing-credits-line">
    {#if account?.sandbox}<span class="bl-sub">{tp('billing.aiSummary', { n: formatCredits(account.credits.balance_micros, i18n.locale) })}</span>{/if}
    <button type="button" class="link" onclick={() => billingStore.show(account ? 'account' : 'plans')} data-testid="billing-open-from-ai">{t('billing.open')}</button>
  </p>
{/if}

<style>
  .bcl { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; margin: 4px 0 0; font-size: 0.7rem; }
  .link { padding: 0; background: none; border: none; color: var(--st-interactive, var(--st-accent)); font: inherit; text-decoration: underline; cursor: pointer; }
  .link:focus-visible { outline: 2px solid var(--st-interactive, var(--st-accent)); outline-offset: 2px; }
</style>
