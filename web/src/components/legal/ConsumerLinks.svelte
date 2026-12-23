<script module lang="ts">
  // The landing shows two instances; without one owner each would open its own dialog for the same hash.
  let hashOwner: symbol | null = null;
</script>

<script lang="ts">
  import type { Component } from 'svelte';
  import { tPublic as t } from '../../lib/i18n/store.svelte';
  import type { ServiceRequestKind } from '../../lib/api/privacy';

  let { variant = 'top' }: { variant?: 'top' | 'footer' | 'menu' } = $props();

  let kind = $state<ServiceRequestKind | null>(null);
  let Dialog = $state<Component<{ kind?: ServiceRequestKind | null }> | null>(null);

  async function openRequest(next: ServiceRequestKind) {
    if (!Dialog) Dialog = (await import('./ServiceRequestDialog.svelte')).default as unknown as Component<{ kind?: ServiceRequestKind | null }>;
    kind = next;
  }

  $effect(() => {
    const me = Symbol('consumer-links');
    if (hashOwner) return;
    hashOwner = me;
    const fromHash = () => {
      if (location.hash === '#baja-de-servicio') void openRequest('cancellation');
      else if (location.hash === '#arrepentimiento') void openRequest('withdrawal');
    };
    fromHash();
    window.addEventListener('hashchange', fromHash);
    return () => {
      window.removeEventListener('hashchange', fromHash);
      if (hashOwner === me) hashOwner = null;
    };
  });
</script>

<div class="consumer-links consumer-{variant}" data-testid="consumer-links-{variant}">
  <button type="button" onclick={() => openRequest('cancellation')} data-testid="consumer-cancel-service">{t('legal.cancelServiceButton')}</button>
  <button type="button" onclick={() => openRequest('withdrawal')} data-testid="consumer-withdraw">{t('legal.withdrawButton')}</button>
</div>

{#if Dialog}
  <Dialog bind:kind />
{/if}

<style>
  .consumer-links { display: flex; align-items: center; gap: 0.25rem 1.25rem; flex-wrap: wrap; }
  .consumer-links button { padding: 0; background: none; border: none; color: inherit; font: inherit; cursor: pointer; text-decoration: underline; text-underline-offset: 2px; }
  .consumer-links button:focus-visible { outline: 2px solid var(--lp-accent); outline-offset: 2px; }
  .consumer-top { justify-content: flex-end; font-size: 0.75rem; font-weight: 600; letter-spacing: 0.02em; }
  .consumer-top button { min-height: 2rem; }
  .consumer-footer { flex-direction: column; align-items: flex-start; gap: 0.5rem; font-size: inherit; }
  .consumer-footer button { text-align: left; text-transform: none; }
  .consumer-menu { flex-direction: column; align-items: flex-start; gap: 0.4rem; font-size: 0.78rem; }
</style>
