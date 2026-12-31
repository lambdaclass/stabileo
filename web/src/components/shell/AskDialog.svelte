<script lang="ts">
  import { t } from '../../lib/i18n';
  import { asked } from '../../lib/store/ask.svelte';

  let box = $state<HTMLDialogElement | null>(null);
  let yesButton = $state<HTMLButtonElement | null>(null);
  let noButton = $state<HTMLButtonElement | null>(null);
  $effect(() => {
    if (!box || box.open) return;
    box.showModal();
    (asked.current?.focusNo ? noButton : yesButton)?.focus();
  });
</script>

<!-- Capture: the dialog this one may stand over also closes on Escape. -->
<svelte:window onkeydowncapture={(e) => { if (asked.current && e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); asked.current.answer(false); } }} />

{#if asked.current}
  {@const q = asked.current}
  <dialog bind:this={box} aria-modal="true" aria-labelledby="ask-message" oncancel={(e) => { e.preventDefault(); q.answer(false); }} data-testid="ask-dialog">
    <p id="ask-message">{q.message}</p>
    <div class="actions">
      <button type="button" bind:this={noButton} onclick={() => q.answer(false)} data-testid="ask-no">{q.no ?? t('app.cancel')}</button>
      <button type="button" class="yes" class:danger={q.danger} bind:this={yesButton} onclick={() => q.answer(true)} data-testid="ask-yes">{q.yes ?? t('common.continue')}</button>
    </div>
  </dialog>
{/if}

<style>
  dialog {
    width: min(400px, calc(100vw - 32px)); box-sizing: border-box; margin: auto; padding: 16px 18px;
    background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 10px;
    box-shadow: 0 16px 48px rgba(0, 0, 0, 0.45); font-size: 0.82rem; line-height: 1.5;
  }
  dialog::backdrop { background: rgba(0, 0, 0, 0.5); }
  p { margin: 0 0 14px; }
  .actions { display: flex; justify-content: flex-end; gap: 8px; }
  button {
    min-height: 32px; padding: 0 14px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius);
    background: var(--st-surface-2); color: var(--st-text); font: inherit; font-size: 0.8rem; cursor: pointer;
  }
  button:hover { background: var(--st-surface-3); }
  button:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 2px; }
  .yes, .yes:hover { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .yes.danger, .yes.danger:hover { background: var(--st-danger-fill); border-color: var(--st-danger-fill); }
  @media (pointer: coarse) { button { min-height: 44px; } }
</style>
