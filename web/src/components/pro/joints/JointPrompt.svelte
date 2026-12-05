<script lang="ts">
  import { uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { acceptJointReview, closeJointPrompt, jointReview, offerJointReview, pendingJoints, recommendedJoints } from '../../../lib/store/joint-review.svelte';
  import { onGlobalSolveDone } from '../../../lib/engine/live-calc';

  // Asked after a solve in PRO, the moment its results (or why there are none) are on screen.
  $effect(() => {
    onGlobalSolveDone(() => { if (uiStore.analysisMode === 'pro') offerJointReview(); });
    return () => onGlobalSolveDone(null);
  });

  const pending = $derived(pendingJoints());
  const recommended = $derived(recommendedJoints());

  function openDiagnostics() {
    closeJointPrompt();
    uiStore.proActiveTab = 'diagnostics';
  }
</script>

{#if jointReview.prompt !== 'closed' && uiStore.analysisMode === 'pro'}
  <div class="jp" role="dialog" aria-live="polite" aria-label={t('joints.title')} data-testid="joint-prompt" data-state={jointReview.prompt}>
    {#if jointReview.prompt === 'ask'}
      <p>{t('joints.prompt.ask')}</p>
      <div class="jp-actions">
        <button class="pk-btn pk-btn-primary" onclick={acceptJointReview} data-testid="joint-prompt-yes">{t('joints.prompt.yes')}</button>
        <button class="pk-btn" onclick={() => closeJointPrompt()} data-testid="joint-prompt-no">{t('joints.prompt.no')}</button>
        <button class="jp-never" onclick={() => closeJointPrompt(true)} data-testid="joint-prompt-never">{t('joints.prompt.never')}</button>
      </div>
    {:else if jointReview.prompt === 'sweeping'}
      <p>{t('joints.sweeping')}</p>
      <span class="jp-bar"><span style:width="{Math.round((jointReview.sweep ?? 1) * 100)}%"></span></span>
    {:else}
      <p data-testid="joint-prompt-result">{pending.length ? tp('joints.prompt.found', { n: pending.length, r: recommended.length }) : t('joints.prompt.clean')}</p>
      <div class="jp-actions">
        {#if pending.length}<button class="pk-btn pk-btn-primary" onclick={openDiagnostics} data-testid="joint-prompt-open">{t('joints.prompt.open')}</button>{/if}
        <button class="pk-btn" onclick={() => closeJointPrompt()} data-testid="joint-prompt-close">{t('joints.prompt.close')}</button>
      </div>
    {/if}
  </div>
{/if}

<style>
  .jp {
    position: fixed; left: 16px; bottom: calc(var(--st-toast-bottom, 16px) + 4px); z-index: 900;
    max-width: min(22rem, calc(100vw - 32px)); padding: 10px 12px; border-radius: var(--st-radius-lg);
    background: var(--st-surface); border: 1px solid var(--st-hair); box-shadow: 0 6px 24px rgba(0, 0, 0, 0.25);
    display: flex; flex-direction: column; gap: 8px; font-size: 0.76rem; color: var(--st-text);
  }
  .jp p { margin: 0; line-height: 1.45; }
  .jp-actions { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; }
  .jp-never { margin-left: auto; border: none; background: none; color: var(--st-text-3); font-size: 0.68rem; cursor: pointer; text-decoration: underline; }
  .jp-bar { display: block; height: 4px; border-radius: 2px; background: var(--st-surface-3); overflow: hidden; }
  .jp-bar span { display: block; height: 100%; background: var(--st-accent); transition: width 60ms linear; }
</style>
