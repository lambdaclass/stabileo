<script lang="ts">
  import { t } from '../../lib/i18n';
  import type { AttachmentTray } from '../../lib/ai/attachments.svelte';
  import { AI_MODES, type AiMode } from '../../lib/ai/modes';
  import AiAttachButton from './AiAttachButton.svelte';

  let {
    value = $bindable(''),
    mode = $bindable<AiMode>('auto'),
    placeholder,
    hint = placeholder,
    disabled = false,
    canSend,
    loading = false,
    correcting = false,
    tray,
    takesImages,
    attachDisabled = false,
    onSend,
    onStop,
    onPaste,
  }: {
    value?: string;
    mode?: AiMode;
    placeholder: string;
    /** What is written in the empty box, where the placeholder does not fit. */
    hint?: string;
    disabled?: boolean;
    canSend: boolean;
    loading?: boolean;
    /** A draft waits: what is typed corrects it, so the mode does not apply. */
    correcting?: boolean;
    tray: AttachmentTray;
    takesImages: boolean;
    attachDisabled?: boolean;
    onSend: () => void;
    onStop: () => void;
    onPaste?: (e: ClipboardEvent) => void;
  } = $props();

  let open = $state(false);
  let wrap = $state<HTMLDivElement>();
  let input = $state<HTMLTextAreaElement>();

  function keydown(e: KeyboardEvent) {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
      e.preventDefault();
      if (canSend && !loading) onSend();
    }
  }

  export function focus() { input?.focus(); }

  function choose(m: AiMode) {
    mode = m;
    open = false;
    input?.focus();
  }

  function outside(e: PointerEvent) {
    if (open && wrap && !wrap.contains(e.target as Node)) open = false;
  }

  $effect(() => {
    void value;
    if (!input) return;
    input.style.height = 'auto';
    input.style.height = `${Math.min(input.scrollHeight, 168)}px`;
  });
</script>

<svelte:document onpointerdown={outside} />

<div class="composer" class:empty={!value} class:correcting class:disabled data-testid="ai-composer">
  <textarea
    bind:this={input}
    class="chat-input"
    placeholder={hint}
    bind:value
    onkeydown={keydown}
    onpaste={onPaste}
    {disabled}
    rows="1"
    aria-label={placeholder}
  ></textarea>
  <div class="composer-row">
    <AiAttachButton {tray} {takesImages} disabled={attachDisabled} />
    {#if !correcting}
      <div class="mode-wrap" bind:this={wrap}>
        <button type="button" class="mode-pill" class:fixed={mode !== 'auto'} aria-haspopup="listbox" aria-expanded={open} aria-label={`${t('ai.mode.label')}: ${t(`ai.mode.${mode}`)}`} onclick={() => (open = !open)} {disabled} data-testid="ai-mode">
          <span>{t(`ai.mode.${mode}`)}</span>
          <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><path d="M3 4.5 6 7.5 9 4.5" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" /></svg>
        </button>
        {#if open}
          <div class="mode-menu" role="listbox" tabindex="-1" aria-label={t('ai.mode.label')} onkeydown={(e) => { if (e.key === 'Escape') { e.stopPropagation(); open = false; } }}>
            {#each AI_MODES as m (m)}
              <button type="button" role="option" aria-selected={mode === m} class:on={mode === m} onclick={() => choose(m)} data-testid="ai-mode-{m}">
                <span class="mode-name">{t(`ai.mode.${m}`)}</span>
                <span class="mode-desc">{t(`ai.mode.${m}Desc`)}</span>
              </button>
            {/each}
          </div>
        {/if}
      </div>
    {/if}
    {#if loading}
      <button type="button" class="send stop" onclick={onStop} title={t('ai.stop')} aria-label={t('ai.stop')} data-testid="ai-stop">
        <svg viewBox="0 0 12 12" width="10" height="10" aria-hidden="true"><rect x="2" y="2" width="8" height="8" rx="1.5" fill="currentColor" /></svg>
      </button>
    {:else}
      <button type="button" class="send" onclick={onSend} disabled={!canSend} aria-label={t('ai.send')} data-testid="ai-send">
        <svg viewBox="0 0 16 16" width="14" height="14" aria-hidden="true"><path d="M8 13V3.5M3.5 7.5 8 3l4.5 4.5" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" /></svg>
      </button>
    {/if}
  </div>
</div>
<p class="composer-hint">{t('ai.composer.hint')}</p>

<style>
  .composer {
    display: flex;
    flex-direction: column;
    gap: 6px;
    padding: 8px 8px 6px 10px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: 8px;
    transition: border-color 0.15s;
  }
  .composer:focus-within { border-color: color-mix(in srgb, var(--st-interactive) 70%, var(--st-hair-strong)); }
  .composer.correcting { border-color: color-mix(in srgb, var(--st-interactive) 45%, var(--st-hair-strong)); }
  .composer.disabled { opacity: 0.6; }
  .chat-input {
    width: 100%;
    box-sizing: border-box;
    min-height: 22px;
    max-height: 168px;
    background: none;
    border: 0;
    padding: 2px 0;
    color: var(--st-text);
    font: inherit;
    font-size: 0.78rem;
    line-height: 1.45;
    resize: none;
    outline: none;
  }
  .chat-input::placeholder { color: var(--st-text-3); }
  .composer-row { display: flex; align-items: center; gap: 6px; }
  .composer-row :global(.ai-attach) {
    width: 30px;
    height: 30px;
    background: none;
    border-color: transparent;
    color: var(--st-text-3);
  }
  .composer-row :global(.ai-attach:hover:not(:disabled)) { background: var(--st-surface-3); color: var(--st-text); border-color: transparent; }
  .mode-wrap { position: relative; }
  .mode-pill {
    display: flex;
    align-items: center;
    gap: 4px;
    height: 26px;
    padding: 0 9px;
    border-radius: 13px;
    border: 1px solid var(--st-hair-strong);
    background: none;
    color: var(--st-text-2);
    font: inherit;
    font-size: 0.68rem;
    cursor: pointer;
  }
  .mode-pill:hover:not(:disabled) { color: var(--st-text); background: var(--st-surface-3); }
  .mode-pill.fixed { color: var(--st-interactive); border-color: color-mix(in srgb, var(--st-interactive) 55%, transparent); }
  .mode-pill:disabled { cursor: not-allowed; }
  .mode-menu {
    position: absolute;
    left: 0;
    bottom: calc(100% + 6px);
    z-index: 20;
    width: 248px;
    display: flex;
    flex-direction: column;
    padding: 4px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius-lg);
    box-shadow: 0 8px 24px color-mix(in srgb, var(--st-bg) 75%, transparent);
  }
  .mode-menu button {
    display: flex;
    flex-direction: column;
    gap: 1px;
    text-align: left;
    background: none;
    border: 0;
    border-radius: var(--st-radius);
    padding: 7px 9px;
    color: var(--st-text);
    font: inherit;
    cursor: pointer;
  }
  .mode-menu button:hover, .mode-menu button.on { background: var(--st-surface-3); }
  .mode-name { font-size: 0.72rem; font-weight: 600; }
  .mode-menu button.on .mode-name { color: var(--st-interactive); }
  .mode-desc { font-size: 0.65rem; line-height: 1.4; color: var(--st-text-2); }
  .send {
    margin-left: auto;
    width: 30px;
    height: 30px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: 50%;
    border: 0;
    background: var(--st-accent-fill);
    color: var(--st-text-on-accent);
    cursor: pointer;
  }
  .send:hover:not(:disabled) { background: var(--st-accent-fill-hover); }
  .send:disabled { background: var(--st-surface-3); color: var(--st-text-3); cursor: not-allowed; }
  .send.stop { background: var(--st-surface-3); color: var(--st-text); }
  .send.stop:hover { background: var(--st-hair-strong); color: var(--st-text); }
  .composer-hint { margin: 4px 2px 0; font-size: 0.6rem; color: var(--st-text-3); }
  @media (pointer: coarse) {
    .send, .composer-row :global(.ai-attach) { width: 44px; height: 44px; }
    .mode-pill { height: 36px; }
    .composer-hint { display: none; }
  }
  /* On a phone an empty composer is one row; what is typed gets the whole width. */
  @media (max-width: 767px) {
    .composer { border-radius: 14px; padding: 6px; }
    .chat-input { min-height: 32px; max-height: 104px; padding: 5px 6px; font-size: 16px; line-height: 22px; }
    .chat-input::placeholder { font-size: 0.84rem; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .composer.empty { flex-direction: row; align-items: center; gap: 4px; padding: 3px 5px 3px 3px; }
    .composer.empty .composer-row { display: contents; }
    .composer.empty .chat-input { flex: 1; width: auto; min-width: 0; order: 1; padding: 5px 0; }
    .composer.empty .mode-wrap { order: 2; }
    .composer.empty .send { order: 3; }
    .mode-pill { height: 40px; border-radius: 20px; font-size: 0.8rem; }
    .mode-menu { left: auto; right: 0; width: min(312px, calc(100vw - 40px)); max-height: calc(var(--st-sheet-h) - 170px); padding: 2px 4px; bottom: calc(100% + 4px); overflow-y: auto; }
    .composer:not(.empty) .mode-menu { left: 0; right: auto; }
    .mode-menu button { flex: none; min-height: 44px; justify-content: center; padding: 3px 12px; }
    .mode-name { font-size: 0.88rem; }
    .mode-desc { font-size: 0.75rem; line-height: 1.3; }
  }
</style>
