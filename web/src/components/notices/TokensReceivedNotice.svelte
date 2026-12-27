<script lang="ts">
  import { openFeedback } from '../../lib/actions/feedback';
  import { formatTokens } from '../../lib/ai/balance-format';
  import { aiService } from '../../lib/ai/service.svelte';
  import { tokensReceived } from '../../lib/ai/tokens-received.svelte';
  import { i18n, t, tp } from '../../lib/i18n';
  import { REPO_URL } from '../../lib/repo-url';
  import NoticeCard from './NoticeCard.svelte';

  let { ontry }: { ontry: () => void } = $props();

  function tryThem() {
    aiService.introduce();
    tokensReceived.close();
    ontry();
  }
</script>

{#if tokensReceived.micros !== null}
  <NoticeCard tone="ok" title={tp('ai.received.title', { amount: formatTokens(tokensReceived.micros, i18n.locale) })} testid="ai-tokens-received" onclose={() => tokensReceived.close()} closeTestid="ai-tokens-received-close">
    <p>{t('ai.received.body')}</p>
    {#snippet actions()}
      <button type="button" onclick={openFeedback} data-testid="ai-tokens-received-comment">{t('ai.received.comment')}</button>
      <button type="button" class="primary" onclick={tryThem} data-testid="ai-tokens-received-try">{t('ai.received.try')}</button>
      <p class="star">{t('ai.received.star')} <a class="star-link" href={REPO_URL} target="_blank" rel="noopener noreferrer" data-testid="ai-tokens-received-star">{t('ai.received.starLink')}</a></p>
    {/snippet}
  </NoticeCard>
{/if}

<style>
  .star { flex-basis: 100%; margin: 4px 0 0; padding-top: 8px; border-top: 1px solid var(--st-hair); color: var(--st-text-3); font-size: 0.74rem; }
  .star .star-link { display: inline; min-height: 0; min-width: 0; padding: 6px 0; border: none; background: none; color: var(--st-interactive); text-decoration: underline; }
</style>
