<script lang="ts">
  import { adminToast } from './admin-toast.svelte';
</script>

{#if adminToast.items.length > 0}
  <div class="adm-toasts" role="status" aria-live="polite" data-testid="admin-toasts">
    {#each adminToast.items as item (item.id)}
      <div class="adm-toast" class:is-ok={item.tone === 'ok'} class:is-error={item.tone === 'error'}>
        <span>{item.message}</span>
        <button type="button" class="adm-toast-x" onclick={() => adminToast.dismiss(item.id)} aria-label="Dismiss">×</button>
      </div>
    {/each}
  </div>
{/if}

<style>
  .adm-toasts {
    position: fixed;
    right: 16px;
    bottom: 16px;
    z-index: 80;
    display: flex;
    flex-direction: column;
    gap: 8px;
    max-width: min(360px, calc(100vw - 32px));
  }
  .adm-toast {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 10px;
    padding: 10px 12px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-left: 3px solid var(--st-accent);
    border-radius: var(--st-radius-lg);
    color: var(--st-text);
    font-size: 0.8rem;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.25);
  }
  .adm-toast.is-ok { border-left-color: var(--st-ok); }
  .adm-toast.is-error { border-left-color: var(--st-danger); }
  .adm-toast-x {
    background: none;
    border: none;
    color: var(--st-text-2);
    cursor: pointer;
    padding: 0 4px;
    font-size: 1rem;
    line-height: 1;
  }
  .adm-toast-x:hover { color: var(--st-text); }
</style>
