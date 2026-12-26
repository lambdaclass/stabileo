<script lang="ts">
  import { t, tp, i18n } from '../../lib/i18n';
  import type { ChatMessage } from '../../lib/ai/chat-session.svelte';

  let { msg, busy, onEdit, onRetry }: {
    msg: ChatMessage;
    busy: boolean;
    /** Puts the person's own words back in the composer. */
    onEdit?: () => void;
    /** Sends a failed request again as it was. */
    onRetry?: () => void;
  } = $props();

  let copied = $state(false), details = $state(false);
  let timer: ReturnType<typeof setTimeout> | null = null;
  $effect(() => () => { if (timer) clearTimeout(timer); });

  async function copy() {
    try { await navigator.clipboard.writeText(msg.text); } catch { return; }
    copied = true;
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => (copied = false), 1600);
  }
  const hasDetails = $derived(msg.role === 'ai' && !!(msg.rawAiResponse || msg.meta || (msg.trust && !msg.draft)));
  const seconds = (ms: number) => (ms / 1000).toLocaleString(i18n.locale, { maximumFractionDigits: 1 });
</script>

<div class="tools" class:mine={msg.role === 'user'}>
  {#if msg.retry && onRetry}
    <button type="button" class="retry" disabled={busy} onclick={onRetry} data-testid="ai-retry">{t('ai.msg.retry')}</button>
  {/if}
  {#if msg.role !== 'system' && msg.text.trim()}
    <button type="button" class="icon" onclick={copy} title={t(copied ? 'ai.msg.copied' : 'ai.msg.copy')} aria-label={t(copied ? 'ai.msg.copied' : 'ai.msg.copy')} data-testid="ai-copy">
      {#if copied}
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M3 8.5 6.5 12 13 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
      {:else}
        <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><rect x="5.5" y="5.5" width="8" height="8" rx="1.5" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M10.5 3.5v-.3c0-.7-.5-1.2-1.2-1.2H3.7c-.7 0-1.2.5-1.2 1.2v5.6c0 .7.5 1.2 1.2 1.2H4" fill="none" stroke="currentColor" stroke-width="1.3" /></svg>
      {/if}
    </button>
  {/if}
  {#if onEdit}
    <button type="button" class="icon" disabled={busy} onclick={onEdit} title={t('ai.msg.edit')} aria-label={t('ai.msg.edit')} data-testid="ai-edit-message">
      <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><path d="M10.8 2.8 13.2 5.2 5.4 13H3v-2.4z" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round" /></svg>
    </button>
  {/if}
  {#if hasDetails}
    <button type="button" class="icon" class:on={details} aria-expanded={details} onclick={() => (details = !details)} title={t('ai.msg.details')} aria-label={t('ai.msg.details')} data-testid="ai-details">
      <svg viewBox="0 0 16 16" width="13" height="13" aria-hidden="true"><circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.3" /><path d="M8 7.2v3.6M8 5.1v.1" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" /></svg>
    </button>
  {/if}
</div>
{#if details && hasDetails}
  <div class="details" data-testid="ai-details-body">
    {#if msg.trust && !msg.draft}<p>{msg.trust}</p>{:else if msg.meta && !msg.trust}<p>{tp('ai.trust.own', { model: msg.meta.modelUsed, seconds: seconds(msg.meta.latencyMs), tokens: msg.meta.tokens.toLocaleString(i18n.locale) })}</p>{/if}
    {#if msg.rawAiResponse}<span class="label">{t('ai.llmResponse')}</span><pre>{msg.rawAiResponse}</pre>{/if}
  </div>
{/if}

<style>
  .tools { display: flex; align-items: center; gap: 2px; margin-top: 2px; min-height: 22px; opacity: 0.55; transition: opacity 0.12s; }
  .tools.mine { align-self: flex-end; }
  :global(.chat-msg:hover) .tools, .tools:focus-within, .tools:has(.on), .tools:has(.retry) { opacity: 1; }
  .icon { width: 24px; height: 22px; display: grid; place-items: center; padding: 0; background: none; border: 0; border-radius: var(--st-radius); color: var(--st-text-3); cursor: pointer; }
  .icon:hover:not(:disabled), .icon.on { color: var(--st-text); background: var(--st-surface-3); }
  .icon:disabled { opacity: 0.4; cursor: default; }
  .retry { min-height: 26px; padding: 3px 11px; font: inherit; font-size: 0.7rem; border: 1px solid var(--st-hair-strong); border-radius: 13px; background: none; color: var(--st-text); cursor: pointer; }
  .retry:hover:not(:disabled) { background: var(--st-surface-3); }
  .retry:disabled { opacity: 0.5; cursor: default; }
  .details { align-self: stretch; margin-top: 2px; padding: 7px 9px; border: 1px solid var(--st-hair); border-radius: var(--st-radius); font-size: 0.65rem; line-height: 1.45; color: var(--st-text-2); }
  .details p { margin: 0; }
  .label { display: block; margin-top: 6px; color: var(--st-text-3); }
  pre { margin: 3px 0 0; max-height: 220px; overflow: auto; white-space: pre-wrap; word-break: break-word; font-size: 0.62rem; }
  @media (hover: none) { .tools { opacity: 1; } }
  @media (max-width: 767px) { .icon { width: 40px; height: 36px; } .retry { min-height: 40px; font-size: 0.8rem; } .details { font-size: 0.74rem; } }
</style>
