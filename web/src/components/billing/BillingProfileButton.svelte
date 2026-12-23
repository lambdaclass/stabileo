<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '../../lib/i18n';
  import { billingStore } from '../../lib/billing/store.svelte';

  let { onOpen }: { onOpen: () => void } = $props();

  onMount(() => {
    if (!billingStore.config) void billingStore.loadConfig();
  });
</script>

{#if billingStore.available}
  <button class="acc-btn" onclick={() => { onOpen(); billingStore.show('account'); }} data-testid="billing-open">{t('billing.open')}</button>
{/if}

<style>
  .acc-btn {
    padding: 5px 10px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text-2);
    font: inherit;
    font-size: 0.72rem;
    cursor: pointer;
  }
  .acc-btn:hover { background: var(--st-surface-3); color: var(--st-text); }
</style>
