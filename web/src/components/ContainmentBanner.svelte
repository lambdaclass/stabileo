<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import type UnifiedContainmentBanner from './UnifiedContainmentBanner.svelte';
  import { t } from '../lib/i18n';
  import { noticeTimer } from '../lib/store/notice-timer';
  let { disposition, children, preserveModel = false }: ComponentProps<typeof UnifiedContainmentBanner> = $props();
  let open = $state(false);
  let dismissed = $state<string | null>(null);
  const signature = $derived(disposition.messages.join('\n'));
  let shown = '';
  let held = $state(false);
  $effect(() => {
    if (signature !== shown) { shown = signature; open = false; held = false; }
  });
  const visible = $derived(disposition.messages.length > 0 && (disposition.refused || dismissed !== signature));
  const timer = noticeTimer(() => (dismissed = signature));
  $effect(() => {
    void signature;
    if (!visible || disposition.refused || open || held) return;
    timer.start();
    return () => timer.stop();
  });
</script>

{#if visible}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="containment-notice published" class:refused={disposition.refused} class:open role="alert" data-testid="containment-notice"
    onpointerenter={() => (held = true)} onpointerleave={() => (held = false)} onfocusin={() => (held = true)} onfocusout={() => (held = false)}>
    <span class="cn-dot" aria-hidden="true"></span>
    <div class="cn-msgs">
      {#each disposition.messages as message}<p>{message}</p>{/each}
    </div>
    <button class="cn-toggle" aria-expanded={open} onclick={() => (open = !open)} data-testid="containment-toggle">{open ? t('containment.less') : disposition.messages.length > 1 ? `${t('containment.more')} (${disposition.messages.length})` : t('containment.more')}</button>
    {#if !disposition.refused}<button class="cn-close" aria-label={t('toast.dismiss')} title={t('toast.dismiss')} onclick={() => { dismissed = signature; held = false; }} data-testid="containment-dismiss">×</button>{/if}
  </div>
{/if}
{#if children && (preserveModel || !disposition.refused)}{@render children()}{/if}

<style>
  .containment-notice {
    position: absolute;
    top: 8px;
    left: 8px;
    right: 56px;
    max-width: 34rem;
    z-index: 20;
    pointer-events: none;
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 2px 2px 2px 10px;
    border: 1px solid var(--st-hair-strong);
    border-left: 3px solid var(--st-warn);
    border-radius: 4px;
    background: var(--st-surface);
    color: var(--st-text);
    font-size: 12px;
    box-shadow: 0 2px 8px rgba(0, 0, 0, 0.25);
  }
  .containment-notice.refused { border-left-color: var(--st-danger); }
  .cn-dot { flex: none; width: 8px; height: 8px; border-radius: 50%; background: var(--st-warn); }
  .refused .cn-dot { background: var(--st-danger); }
  .cn-msgs { flex: 1; min-width: 0; }
  p { margin: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  p + p { display: none; }
  .containment-notice.open { align-items: flex-start; padding: 6px 2px 6px 10px; max-height: 60vh; overflow-y: auto; pointer-events: auto; }
  .open .cn-dot { margin-top: 4px; }
  .open p { white-space: normal; }
  .open p + p { display: block; margin-top: 6px; }
  .cn-toggle { flex: none; pointer-events: auto; cursor: pointer; min-height: 26px; padding: 0 10px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: transparent; color: inherit; font-size: 12px; }
  .cn-close { flex: none; pointer-events: auto; cursor: pointer; min-width: 28px; min-height: 26px; padding: 0 6px; border: none; background: transparent; color: var(--st-text-2); font-size: 18px; line-height: 1; }
  .cn-close:hover { color: var(--st-text); }
  @media (min-width: 641px) {
    .containment-notice { top: auto; bottom: 104px; left: 0; right: 0; width: max-content; max-width: min(600px, calc(100% - 24px)); margin: 0 auto; }
  }
  @media (max-width: 640px) {
    .cn-toggle { min-height: 40px; padding: 0 12px; }
    .cn-close { min-width: 40px; min-height: 40px; }
  }
</style>
