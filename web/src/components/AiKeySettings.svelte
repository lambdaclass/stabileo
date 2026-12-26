<script lang="ts">
  import { t, tp, i18n } from '../lib/i18n';
  import { aiKeys, modelName, AI_PROVIDERS, OPENROUTER_MODELS, type AiProviderId } from '../lib/ai/keys.svelte';
  import { connectOpenRouter, openRouterKeyUrl, OpenRouterConnectError, type PendingConnect } from '../lib/ai/openrouter-connect';
  import { aiService, formatTokens, type AiSource } from '../lib/ai/service.svelte';
  import { authStore } from '../lib/store/auth.svelte';
  import { feedbackDialog } from '../lib/store/feedback-dialog.svelte';
  import AuthDialog from './account/AuthDialog.svelte';

  let { onDone }: { onDone?: () => void } = $props();

  const PROVIDER_NAME: Record<AiProviderId, string> = { anthropic: 'Anthropic (Claude)', openai: 'OpenAI', openrouter: 'OpenRouter' };
  const PROVIDER_ACCOUNT: Record<AiProviderId, string> = { anthropic: 'Anthropic', openai: 'OpenAI', openrouter: 'OpenRouter' };
  const PROVIDER_HOST: Record<AiProviderId, string> = { anthropic: 'api.anthropic.com', openai: 'api.openai.com', openrouter: 'openrouter.ai' };
  const KEY_PLACEHOLDER: Record<AiProviderId, string> = { anthropic: 'sk-ant-…', openai: 'sk-…', openrouter: 'sk-or-…' };

  let draft = $state('');
  let forgetFailed = $state(false);
  const provider = $derived(aiKeys.provider);
  const hasOwnKey = $derived(AI_PROVIDERS.some((p) => aiKeys.hasKey(p)));
  const source = $derived<AiSource>(aiService.offered ? (aiService.source ?? (hasOwnKey ? 'own' : 'stabileo')) : 'own');
  let authOpen = $state(false);

  function useService() {
    aiService.setSource('stabileo');
    onDone?.();
  }
  const own = $derived<AiProviderId>(AI_PROVIDERS.includes(provider) ? provider : 'anthropic');
  const saved = $derived(aiKeys.keys[own]);

  let connecting = $state<PendingConnect | null>(null);
  let connectFailed = $state(false);
  let keyUrl = $state<string | null>(null);

  $effect(() => {
    const key = aiKeys.keys.openrouter;
    keyUrl = null;
    if (key) void openRouterKeyUrl(key).then((url) => { if (aiKeys.keys.openrouter === key) keyUrl = url; });
  });

  async function connect() {
    connecting?.cancel();
    connectFailed = false;
    const attempt = connectOpenRouter();
    connecting = attempt;
    try {
      const key = await attempt.key;
      aiKeys.setKey('openrouter', key);
      onDone?.();
    } catch (e) {
      connectFailed = !(e instanceof OpenRouterConnectError && e.code === 'cancelled');
    } finally {
      if (connecting === attempt) connecting = null;
    }
  }

  const requestedOn = (iso: string) => new Intl.DateTimeFormat(i18n.locale, { dateStyle: 'medium' }).format(new Date(iso));

  const dollars = (cents: number) => new Intl.NumberFormat(i18n.locale, { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(cents / 100);

  function save(e: SubmitEvent) {
    e.preventDefault();
    const key = draft.trim();
    if (!key) return;
    aiKeys.setKey(own, key);
    draft = '';
    onDone?.();
  }

  function pick(p: AiProviderId) {
    aiKeys.setProvider(p);
    forgetFailed = false;
    draft = '';
  }
</script>

<section class="ai-key" data-testid="ai-key-settings" aria-labelledby="ai-key-title">
  {#if aiService.offered}
    <div class="ai-key-providers" role="radiogroup" aria-label={t('ai.source.label')}>
      {#each ['stabileo', 'own'] as const as s (s)}
        <button
          type="button"
          role="radio"
          aria-checked={source === s}
          class="ai-key-provider"
          class:on={source === s}
          data-testid="ai-source-{s}"
          onclick={() => aiService.setSource(s)}
        >
          {s === 'stabileo' ? t('ai.source.stabileo') : t('ai.source.own')}
        </button>
      {/each}
    </div>
    {#if __PUBLIC_FEATURES__.billing}{#await import('./billing/BillingAccessNote.svelte') then { default: BillingAccessNote }}<BillingAccessNote />{/await}{/if}
  {/if}

  {#if source === 'stabileo'}
    <h3 id="ai-key-title" class="ai-key-title">{t('ai.source.stabileo')}</h3>
    <p class="ai-key-lead">{t('ai.service.lead')}</p>

    {#if !authStore.isAuthenticated}
      <p class="ai-key-lead" data-testid="ai-service-sign-in">{t('ai.service.signIn')}</p>
      <button type="button" class="ai-key-btn ai-key-primary" data-testid="ai-service-sign-in-btn" onclick={() => (authOpen = true)}>
        {t('ai.service.signInBtn')}
      </button>
      <AuthDialog bind:open={authOpen} placement="ai_service" />
    {:else if !aiService.account?.available}
      <p class="ai-key-lead" data-testid="ai-service-unavailable">{aiService.loading ? '…' : t('ai.service.unavailable')}</p>
    {:else}
      <p class="ai-key-saved-text" data-testid="ai-service-balance">
        {tp('ai.service.balance', { amount: formatTokens(aiService.account.balance_micros, i18n.locale) })}
      </p>
      {#if !aiService.funded && !aiService.purchasable}
        {#if aiService.account.balance_request}
          <p class="ai-key-lead" role="status" data-testid="ai-trial-pending">
            {tp('ai.trial.pending', { date: requestedOn(aiService.account.balance_request.inserted_at) })}
          </p>
        {:else}
          <p class="ai-key-lead" data-testid="ai-trial-lead">{t('ai.trial.lead')}</p>
          <button type="button" class="ai-key-btn ai-key-primary" data-testid="ai-trial-request" onclick={() => feedbackDialog.requestAiTokens(() => void aiService.refresh())}>
            {t('ai.trial.request')}
          </button>
        {/if}
      {:else if !aiService.funded}
        <p class="ai-key-error" role="alert" data-testid="ai-service-empty">{t('ai.service.empty')}</p>
      {/if}
      {#if aiService.purchasable}
        <div class="ai-key-buy" role="group" aria-label={t('ai.service.add')}>
          <span class="ai-key-label">{t('ai.service.add')}</span>
          {#each aiService.amountsCents as cents (cents)}
            <button type="button" class="ai-key-btn" data-testid="ai-service-buy-{cents}" disabled={aiService.purchase === 'starting'} onclick={() => aiService.buy(cents)}>
              {tp('ai.service.buyOption', { tokens: formatTokens(cents * 10_000, i18n.locale), price: dollars(cents) })}
            </button>
          {/each}
        </div>
        {#if aiService.purchase === 'pending'}
          <p class="ai-key-lead" role="status" data-testid="ai-service-pay-pending">
            {t('ai.service.pay.pending')}
            <button type="button" class="ai-key-link" data-testid="ai-service-pay-check" onclick={() => aiService.checkPurchase()}>{t('ai.service.pay.check')}</button>
          </p>
        {:else if aiService.purchase === 'paid'}
          <p class="ai-key-lead" role="status" data-testid="ai-service-pay-paid">{t('ai.service.pay.paid')}</p>
        {:else if aiService.purchase === 'failed'}
          <p class="ai-key-error" role="alert" data-testid="ai-service-pay-failed">{t('ai.service.pay.failed')}</p>
        {:else if aiService.purchase === 'blocked'}
          <p class="ai-key-error" role="alert" data-testid="ai-service-pay-blocked">{t('ai.service.pay.blocked')}</p>
        {:else if aiService.purchase === 'error'}
          <p class="ai-key-error" role="alert" data-testid="ai-service-pay-error">{t('ai.service.pay.error')}</p>
        {/if}
      {/if}
      <p class="ai-key-saved-text" data-testid="ai-service-model">{t('ai.service.model')}: {modelName(aiService.account.model)}</p>
      <button type="button" class="ai-key-btn ai-key-primary" data-testid="ai-service-use" disabled={!aiService.funded} onclick={useService}>
        {t('ai.service.use')}
      </button>
      <p class="ai-key-note" data-testid="ai-service-note">
        {tp('ai.service.privacy', { provider: PROVIDER_ACCOUNT.openrouter })}
      </p>
    {/if}
  {:else}
  <h3 id="ai-key-title" class="ai-key-title">{t('ai.key.title')}</h3>
  {#if !aiService.offered}<p class="ai-key-lead">{t('ai.key.lead')}</p>{/if}

  <div class="ai-key-providers" role="radiogroup" aria-label={t('ai.key.provider')}>
    {#each AI_PROVIDERS as p (p)}
      <button
        type="button"
        role="radio"
        aria-checked={own === p}
        class="ai-key-provider"
        class:on={own === p}
        data-testid="ai-provider-{p}"
        onclick={() => pick(p)}
      >
        {PROVIDER_NAME[p]}
        {#if aiKeys.hasKey(p)}<span class="ai-key-dot" aria-hidden="true"></span>{/if}
      </button>
    {/each}
  </div>

  {#if own === 'openrouter' && !saved}
    <p class="ai-key-lead">{t('ai.openrouter.lead')}</p>
    <button type="button" class="ai-key-btn ai-key-primary" data-testid="ai-openrouter-connect" onclick={connect}>
      {t('ai.openrouter.connect')}
    </button>
    {#if connectFailed}
      <p class="ai-key-error" role="alert" data-testid="ai-openrouter-failed">{t('ai.openrouter.failed')}</p>
    {/if}
  {:else if saved}
    <div class="ai-key-saved">
      <span class="ai-key-saved-text" data-testid="ai-key-saved">
        {own === 'openrouter'
          ? tp('ai.openrouter.connected', { last: saved.slice(-4) })
          : tp('ai.key.savedAs', { provider: PROVIDER_ACCOUNT[own], last: saved.slice(-4) })}
      </span>
      <button type="button" class="ai-key-btn ai-key-forget" data-testid="ai-key-forget" onclick={() => { forgetFailed = !aiKeys.forget(own); }}>
        {own === 'openrouter' ? t('ai.openrouter.disconnect') : t('ai.key.forget')}
      </button>
    </div>
    {#if own === 'openrouter'}
      <div class="ai-key-providers" role="radiogroup" aria-label={t('ai.service.model')}>
        {#each OPENROUTER_MODELS as m (m)}
          <button
            type="button"
            role="radio"
            aria-checked={aiKeys.openrouterModel === m}
            class="ai-key-provider"
            class:on={aiKeys.openrouterModel === m}
            data-testid="ai-openrouter-model-{m}"
            onclick={() => aiKeys.setOpenRouterModel(m)}
          >
            {modelName(m)}
          </button>
        {/each}
      </div>
      {#if keyUrl}
        <a class="ai-key-link" href={keyUrl} target="_blank" rel="noopener noreferrer" data-testid="ai-openrouter-manage">{t('ai.openrouter.manage')}</a>
      {/if}
    {/if}
    {#if onDone}
      <button type="button" class="ai-key-btn ai-key-primary" onclick={onDone}>{t('ai.key.done')}</button>
    {/if}
  {:else}
    <form class="ai-key-form" onsubmit={save}>
      <label class="ai-key-label" for="ai-key-input">{tp('ai.key.label', { provider: PROVIDER_ACCOUNT[own] })}</label>
      <div class="ai-key-row">
        <input
          id="ai-key-input"
          class="ai-key-input"
          type="password"
          autocomplete="off"
          autocapitalize="off"
          spellcheck="false"
          placeholder={KEY_PLACEHOLDER[own]}
          data-testid="ai-key-input"
          bind:value={draft}
        />
        <button type="submit" class="ai-key-btn ai-key-primary" data-testid="ai-key-save" disabled={!draft.trim()}>
          {t('ai.key.save')}
        </button>
      </div>
    </form>
  {/if}

  {#if forgetFailed}
    <p class="ai-key-error" role="alert" data-testid="ai-key-forget-failed">{t('ai.key.forgetFailed')}</p>
  {/if}

  <p class="ai-key-note" data-testid="ai-key-note">
    {tp('ai.key.privacy', { host: PROVIDER_HOST[own], provider: PROVIDER_ACCOUNT[own] })}
  </p>
  {/if}
</section>

<style>
  .ai-key {
    display: flex;
    flex-direction: column;
    gap: 0.6rem;
    min-width: 0;
  }
  .ai-key-title {
    margin: 0;
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--st-text);
  }
  .ai-key-lead,
  .ai-key-note {
    margin: 0;
    font-size: 0.72rem;
    line-height: 1.45;
    color: var(--st-text-2);
    overflow-wrap: anywhere;
  }
  .ai-key-note { color: var(--st-text-3); }
  .ai-key-error { margin: 0; font-size: 0.78rem; line-height: 1.45; color: var(--st-danger); overflow-wrap: anywhere; }
  .ai-key-providers {
    display: flex;
    gap: 2px;
    padding: 2px;
    border-radius: 7px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
  }
  .ai-key-provider,
  .ai-key-input,
  .ai-key-btn {
    box-sizing: border-box;
    min-width: 44px;
    min-height: 44px;
  }
  .ai-key-provider {
    flex: 1;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    background: none;
    border: none;
    border-radius: 5px;
    color: var(--st-text-3);
    font-size: 0.7rem;
    font-weight: 600;
    cursor: pointer;
  }
  .ai-key-provider.on {
    color: var(--st-text);
    background: var(--st-surface-3);
    box-shadow: 0 1px 2px rgb(0 0 0 / 0.28), inset 0 -2px 0 -1px var(--st-accent);
  }
  .ai-key-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--st-accent);
  }
  .ai-key-form { display: flex; flex-direction: column; gap: 0.35rem; }
  .ai-key-label { font-size: 0.7rem; color: var(--st-text-2); }
  .ai-key-row { display: flex; gap: 0.4rem; min-width: 0; }
  .ai-key-input {
    flex: 1;
    background: var(--st-hair);
    border: 1px solid var(--st-surface-3);
    border-radius: 6px;
    color: var(--st-text);
    font-size: 0.75rem;
    padding: 0.35rem 0.5rem;
    font-family: inherit;
  }
  .ai-key-input:focus { outline: none; border-color: var(--st-accent); }
  .ai-key-btn {
    padding: 0 0.8rem;
    border-radius: 6px;
    border: 1px solid var(--st-surface-3);
    background: var(--st-hair);
    color: var(--st-text);
    font-size: 0.72rem;
    font-weight: 600;
    cursor: pointer;
    flex-shrink: 0;
  }
  .ai-key-btn:disabled { opacity: 0.4; cursor: not-allowed; }
  .ai-key-primary:not(:disabled) { border-color: var(--st-accent); color: var(--st-accent); }
  .ai-key-saved {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem;
    flex-wrap: wrap;
  }
  .ai-key-saved-text { font-size: 0.72rem; color: var(--st-text-2); overflow-wrap: anywhere; }
  .ai-key-buy { display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; }
  .ai-key-link {
    padding: 0;
    background: none;
    border: none;
    color: var(--st-accent);
    font: inherit;
    font-size: 0.72rem;
    text-decoration: underline;
    cursor: pointer;
  }

  @media (pointer: coarse) {
    .ai-key-input { font-size: 16px; }
  }
  @media (max-width: 767px) {
    .ai-key-input { font-size: 16px; }
    .ai-key-lead, .ai-key-note, .ai-key-label { font-size: 0.82rem; }
    .ai-key-provider, .ai-key-btn { font-size: 0.8rem; }
  }
</style>
