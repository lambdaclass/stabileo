<script lang="ts">
  import { onMount } from 'svelte';
  import { t, i18n } from '../../lib/i18n';
  import { forgetChat, storedChats, type SavedChat } from '../../lib/ai/chat-archive';

  let { open, onResume, onBack }: { /** The conversations on screen in some tab: not offered to a second one. */ open: string[]; onResume: (c: SavedChat) => void; onBack: () => void } = $props();

  let chats = $state.raw<SavedChat[] | null>(null);

  onMount(() => {
    void storedChats().then((all) => { chats = all.filter((c) => !open.includes(c.id)); }).catch(() => { chats = []; });
  });

  const when = (ms: number) => new Intl.DateTimeFormat(i18n.locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ms));

  async function forget(id: string) {
    chats = (chats ?? []).filter((c) => c.id !== id);
    await forgetChat(id).catch(() => undefined);
  }
</script>

<div class="chats" data-testid="ai-chats-list">
  <div class="chats-head">
    <button type="button" class="chats-back" onclick={onBack} data-testid="ai-chats-back">← {t('ai.chats.back')}</button>
  </div>
  <p class="chats-note">{t('ai.chats.note')}</p>
  {#if chats && chats.length === 0}
    <p class="chats-empty" data-testid="ai-chats-empty">{t('ai.chats.empty')}</p>
  {:else if chats}
    <ul class="chats-items">
      {#each chats as c (c.id)}
        <li class="chats-item">
          <button type="button" class="chats-open" onclick={() => onResume(c)} data-testid="ai-chat-resume">
            <span class="chats-title">{c.title}</span>
            <span class="chats-when">{when(c.updatedAt)}</span>
          </button>
          <button type="button" class="chats-forget" aria-label={t('ai.chats.delete')} title={t('ai.chats.delete')} onclick={() => void forget(c.id)} data-testid="ai-chat-forget">×</button>
        </li>
      {/each}
    </ul>
  {/if}
</div>

<style>
  .chats { display: flex; flex-direction: column; gap: 8px; }
  .chats-head { display: flex; align-items: center; }
  .chats-back {
    background: none;
    border: 0;
    padding: 4px 0;
    color: var(--st-interactive);
    font: inherit;
    font-size: 0.72rem;
    cursor: pointer;
  }
  .chats-back:hover { text-decoration: underline; }
  .chats-note, .chats-empty { margin: 0; font-size: 0.68rem; color: var(--st-text-3); line-height: 1.4; }
  .chats-items { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 4px; }
  .chats-item {
    display: flex;
    align-items: stretch;
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    background: var(--st-surface-2);
  }
  .chats-item:hover { border-color: var(--st-hair-strong); }
  .chats-open {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    align-items: flex-start;
    gap: 2px;
    padding: 7px 10px;
    background: none;
    border: 0;
    color: var(--st-text);
    font: inherit;
    text-align: left;
    cursor: pointer;
  }
  .chats-title { font-size: 0.72rem; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .chats-when { font-size: 0.64rem; color: var(--st-text-3); }
  .chats-forget {
    flex: none;
    width: 32px;
    background: none;
    border: 0;
    color: var(--st-text-3);
    font-size: 1rem;
    cursor: pointer;
  }
  .chats-forget:hover { color: var(--st-text); }
  .chats-open:focus-visible, .chats-forget:focus-visible, .chats-back:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: -2px; }
  @media (max-width: 767px) {
    .chats-back { min-height: 44px; padding: 0 8px 0 0; font-size: 0.88rem; }
    .chats-note, .chats-empty { font-size: 0.8rem; }
    .chats-open { min-height: 52px; justify-content: center; }
    .chats-title { font-size: 0.88rem; }
    .chats-when { font-size: 0.76rem; }
    .chats-forget { width: 48px; font-size: 1.3rem; }
  }
</style>
