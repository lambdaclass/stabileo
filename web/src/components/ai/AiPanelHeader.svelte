<script lang="ts">
  import { t } from '../../lib/i18n';
  import { buildReplay } from '../../lib/ai/build-replay.svelte';

  let {
    status,
    onManage,
    manageDisabled = false,
    trial,
    onNew,
    newDisabled = false,
    onHistory,
    historyDisabled = false,
    onHandoff,
  }: {
    /** The model and balance, or whose key is in use; empty while no AI is set up. */
    status: string;
    onManage: () => void;
    manageDisabled?: boolean;
    /** Offered when the service has no balance and none was requested yet. */
    trial?: () => void;
    onNew: () => void;
    newDisabled?: boolean;
    onHistory: () => void;
    historyDisabled?: boolean;
    /** Present while there is a model to hand over. */
    onHandoff?: () => void;
  } = $props();

  let open = $state(false);
  let menu = $state<HTMLDivElement>();

  function pick(run: () => void) {
    open = false;
    run();
  }

  function outside(e: PointerEvent) {
    if (open && menu && !menu.contains(e.target as Node)) open = false;
  }
</script>

<svelte:document onpointerdown={outside} />

<div class="ai-head">
  {#if status}
    <div class="ai-status" data-testid="ai-key-bar">
      <span class="ai-dot" aria-hidden="true"></span>
      <span class="ai-status-text" data-testid="ai-key-bar-text">{status}</span>
      {#if trial}
        <button type="button" class="ai-link" onclick={trial} data-testid="ai-key-bar-trial">{t('ai.trial.request')}</button>
      {/if}
    </div>
  {/if}
  <label class="ai-live" title={t('ai.live.hint')}>
    <input type="checkbox" role="switch" checked={buildReplay.live} onchange={(e) => (buildReplay.live = e.currentTarget.checked)} aria-label={t('ai.live.toggle')} data-testid="ai-live-toggle" />
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12Z" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" /><circle cx="12" cy="12" r="2.8" fill="none" stroke="currentColor" stroke-width="1.7" /></svg>
  </label>
  <div class="ai-menu-wrap" bind:this={menu}>
    <button type="button" class="ai-icon" aria-label={t('ai.menu.more')} aria-haspopup="menu" aria-expanded={open} onclick={() => (open = !open)} data-testid="ai-menu">
      <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><circle cx="5" cy="12" r="1.6" fill="currentColor" /><circle cx="12" cy="12" r="1.6" fill="currentColor" /><circle cx="19" cy="12" r="1.6" fill="currentColor" /></svg>
    </button>
    {#if open}
      <div class="ai-menu" role="menu" tabindex="-1" onkeydown={(e) => { if (e.key === 'Escape') open = false; }}>
        <button type="button" role="menuitem" disabled={newDisabled} onclick={() => pick(onNew)} data-testid="ai-new-chat">{t('ai.menu.new')}</button>
        <button type="button" role="menuitem" disabled={historyDisabled} onclick={() => pick(onHistory)} data-testid="ai-chats">{t('ai.menu.history')}</button>
        {#if onHandoff}
          <button type="button" role="menuitem" onclick={() => pick(onHandoff)} data-testid="ai-handoff">{t('ai.handoff.copy')}</button>
        {/if}
        <button type="button" role="menuitem" disabled={manageDisabled} onclick={() => pick(onManage)} data-testid="ai-key-manage">{t('ai.menu.settings')}</button>
      </div>
    {/if}
  </div>
</div>

<style>
  .ai-head {
    display: flex;
    align-items: center;
    gap: 6px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--st-hair);
    flex-shrink: 0;
    min-height: 44px;
    box-sizing: border-box;
  }
  .ai-status {
    flex: 1;
    min-width: 0;
    display: flex;
    align-items: center;
    gap: 6px;
    font-size: 0.68rem;
    color: var(--st-text-2);
  }
  .ai-dot { width: 6px; height: 6px; border-radius: 50%; background: var(--st-ok); flex-shrink: 0; }
  .ai-status-text { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .ai-link {
    flex-shrink: 0;
    background: none;
    border: 0;
    padding: 0;
    color: var(--st-interactive);
    font: inherit;
    cursor: pointer;
  }
  .ai-link:hover { text-decoration: underline; }
  .ai-live, .ai-icon {
    position: relative;
    width: 30px;
    height: 30px;
    flex-shrink: 0;
    display: flex;
    align-items: center;
    justify-content: center;
    border-radius: var(--st-radius-lg);
    border: 1px solid transparent;
    background: none;
    color: var(--st-text-3);
    cursor: pointer;
  }
  .ai-status + .ai-live { margin-left: auto; }
  .ai-head > .ai-live:first-child { margin-left: auto; }
  .ai-live:hover, .ai-icon:hover { color: var(--st-text); background: var(--st-surface-2); }
  .ai-live input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
  .ai-live:has(input:checked) { color: var(--st-interactive); }
  .ai-live:has(input:focus-visible), .ai-icon:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .ai-menu-wrap { position: relative; }
  .ai-menu {
    position: absolute;
    right: 0;
    top: calc(100% + 4px);
    z-index: 20;
    min-width: 200px;
    display: flex;
    flex-direction: column;
    padding: 4px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius-lg);
    box-shadow: 0 8px 24px color-mix(in srgb, var(--st-bg) 75%, transparent);
  }
  .ai-menu button {
    text-align: left;
    background: none;
    border: 0;
    border-radius: var(--st-radius);
    padding: 7px 10px;
    color: var(--st-text);
    font: inherit;
    font-size: 0.72rem;
    cursor: pointer;
  }
  .ai-menu button:hover:not(:disabled) { background: var(--st-surface-3); }
  .ai-menu button:disabled { opacity: 0.45; cursor: not-allowed; }
  @media (pointer: coarse) {
    .ai-live, .ai-icon { width: 44px; height: 44px; }
  }
  @media (max-width: 767px) {
    .ai-head { gap: 0; padding: 0 6px 0 14px; }
    .ai-status { font-size: 0.78rem; }
    .ai-link { min-height: 44px; padding: 0 8px; }
    .ai-menu { min-width: 230px; }
    .ai-menu button { min-height: 44px; padding: 8px 14px; font-size: 0.88rem; }
  }
</style>
