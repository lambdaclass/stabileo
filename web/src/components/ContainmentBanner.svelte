<script lang="ts">
  import type { ComponentProps } from 'svelte';
  import type UnifiedContainmentBanner from './UnifiedContainmentBanner.svelte';
  import { t } from '../lib/i18n';
  import { noticeTimer } from '../lib/store/notice-timer';
  import { belowFloatingBar } from '../lib/store/floating-bar.svelte';
  import { UNDER_AUDIT_URL } from '../lib/provenance/under-audit';
  let { disposition, children, preserveModel = false, underReview = false, onDiagnostics }: ComponentProps<typeof UnifiedContainmentBanner> & {
    /** A feature of this model is under the internal review: said here, once, with the engine's notices. */
    underReview?: boolean;
  } = $props();
  let open = $state(false);
  let dismissed = $state<string | null>(null);
  let reviewDismissed = $state(false);
  const signature = $derived(disposition.messages.join('\n'));
  let shown = '';
  let held = $state(false);
  $effect(() => {
    if (signature !== shown) { shown = signature; open = false; held = false; }
  });
  $effect(() => { if (!underReview) reviewDismissed = false; });
  const warnings = $derived(disposition.messages.length > 0 && (disposition.refused || dismissed !== signature));
  // The review notice stays until it is closed (#2199): only the engine's warnings close themselves.
  const review = $derived(underReview && !reviewDismissed);
  const count = $derived((warnings ? disposition.messages.length : 0) + (review ? 1 : 0));
  const visible = $derived(count > 0);
  // A notice removed under the pointer or the focus sends no leave: it must not hold the next one.
  $effect(() => { if (!visible) held = false; });
  const timer = noticeTimer(() => (dismissed = signature));
  $effect(() => {
    void signature;
    if (!warnings || disposition.refused || open || held) return;
    timer.start();
    return () => timer.stop();
  });
  function close() { dismissed = signature; reviewDismissed = true; held = false; }
</script>

{#if visible}
  <!-- svelte-ignore a11y_no_static_element_interactions -->
  <div class="containment-notice published" class:refused={disposition.refused} class:open role="alert" data-testid="containment-notice" style:top="{belowFloatingBar()}px"
    onpointerenter={() => (held = true)} onpointerleave={() => (held = false)} onfocusin={() => (held = true)} onfocusout={() => (held = false)}>
    <span class="cn-dot" aria-hidden="true"></span>
    <div class="cn-msgs">
      {#if review}
        <p class="cn-review" data-testid="under-audit-notice"><span>{t('underAudit.text')}</span><a href={UNDER_AUDIT_URL} target="_blank" rel="noopener noreferrer">{t('underAudit.details')}</a></p>
      {/if}
      {#if warnings}{#each disposition.messages as message}<p>{message}</p>{/each}{/if}
      {#if open && onDiagnostics}
        <p class="cn-links"><button type="button" class="cn-link" onclick={() => { onDiagnostics(); close(); }} data-testid="containment-diagnostics">{t('pro.diagnosticsTitle')} →</button></p>
      {/if}
    </div>
    <button class="cn-toggle" aria-expanded={open} onclick={() => (open = !open)} data-testid="containment-toggle">{open ? t('containment.less') : count > 1 ? `${t('containment.more')} (${count})` : t('containment.more')}</button>
    {#if !(warnings && disposition.refused)}<button class="cn-close" aria-label={t('toast.dismiss')} title={t('toast.dismiss')} onclick={close} data-testid="containment-dismiss">×</button>{/if}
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
    pointer-events: auto;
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
  .cn-review { display: flex; align-items: center; gap: 4px 12px; }
  .cn-review span { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; }
  .cn-review a { flex: none; display: inline-flex; align-items: center; min-height: 44px; color: var(--st-interactive); text-decoration: underline; }
  .open .cn-review { align-items: flex-start; flex-wrap: wrap; }
  .open .cn-review span { white-space: normal; flex-basis: 16rem; }
  .open .cn-links { display: flex; flex-wrap: wrap; gap: 4px 14px; margin-top: 8px; }
  .cn-link { padding: 0; border: none; background: none; color: var(--st-interactive); font: inherit; text-decoration: underline; cursor: pointer; }
  @media (min-width: 641px) {
    .containment-notice { left: 0; right: 0; width: max-content; max-width: min(600px, calc(100% - 24px)); margin: 0 auto; }
  }
  @media (max-width: 640px) {
    .cn-toggle { min-height: 40px; padding: 0 12px; }
    .cn-close { min-width: 40px; min-height: 40px; }
  }
</style>
