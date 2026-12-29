<script lang="ts">
  import './billing.css';
  import { onMount } from 'svelte';
  import { t, tp } from '../../lib/i18n';
  import { OFFER } from '../../lib/offer/offer';
  import { billingStore } from '../../lib/billing/store.svelte';

  onMount(() => {
    void billingStore.loadCatalog().catch(() => {});
  });

  const plan = $derived(billingStore.plans.find((p) => p.price && p.price.unit_amount > 0)?.name ?? OFFER.plan.name);
</script>

{#if billingStore.available}
  <p class="ban" data-testid="billing-access-note">
    <span>{tp('billing.whoBills', { plan })}</span>
    <button type="button" class="link" onclick={() => billingStore.show('plans')} data-testid="billing-see-plans">{t('billing.seePlans')}</button>
  </p>
{/if}

<style>
  .ban { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; margin: 6px 0 0; font-size: 0.7rem; color: var(--st-text-2); line-height: 1.45; }
  .link { padding: 0; background: none; border: none; color: var(--st-interactive, var(--st-accent)); font: inherit; text-decoration: underline; cursor: pointer; }
  .link:focus-visible { outline: 2px solid var(--st-interactive, var(--st-accent)); outline-offset: 2px; }
</style>
