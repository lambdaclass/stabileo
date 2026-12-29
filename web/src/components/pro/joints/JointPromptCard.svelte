<script lang="ts">
  import { uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { acceptJointReview, closeJointPrompt, jointReview, pendingJoints, recommendedJoints } from '../../../lib/store/joint-review.svelte';
  import NoticeCard from '../../notices/NoticeCard.svelte';

  const pending = $derived(pendingJoints());
  const recommended = $derived(recommendedJoints());

  function openDiagnostics() {
    closeJointPrompt();
    uiStore.proActiveTab = 'diagnostics';
  }
</script>

<NoticeCard label={t('joints.title')} role="dialog" testid="joint-prompt" state={jointReview.prompt} onclose={jointReview.prompt === 'sweeping' ? undefined : () => closeJointPrompt()} closeLabel={t('joints.prompt.close')} closeTestid="joint-prompt-close">
  {#if jointReview.prompt === 'ask'}
    <p>{t('joints.prompt.ask')}</p>
  {:else if jointReview.prompt === 'sweeping'}
    <p>{t('joints.sweeping')}</p>
    <span class="jp-bar"><span style:width="{Math.round((jointReview.sweep ?? 1) * 100)}%"></span></span>
  {:else}
    <p data-testid="joint-prompt-result">{pending.length ? tp('joints.prompt.found', { n: pending.length, r: recommended.length }) : t('joints.prompt.clean')}</p>
  {/if}
  {#snippet actions()}
    {#if jointReview.prompt === 'ask'}
      <button type="button" class="quiet" onclick={() => closeJointPrompt(true)} data-testid="joint-prompt-never">{t('joints.prompt.never')}</button>
      <button type="button" onclick={() => closeJointPrompt()} data-testid="joint-prompt-no">{t('joints.prompt.no')}</button>
      <button type="button" class="primary" onclick={acceptJointReview} data-testid="joint-prompt-yes">{t('joints.prompt.yes')}</button>
    {:else if jointReview.prompt === 'done' && pending.length}
      <button type="button" class="primary" onclick={openDiagnostics} data-testid="joint-prompt-open">{t('joints.prompt.open')}</button>
    {/if}
  {/snippet}
</NoticeCard>

<style>
  .jp-bar { display: block; height: 4px; margin-top: 6px; border-radius: 2px; background: var(--st-surface-3); overflow: hidden; }
  .jp-bar span { display: block; height: 100%; background: var(--st-accent); transition: width 60ms linear; }
</style>
