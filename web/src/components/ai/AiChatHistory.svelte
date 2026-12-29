<script lang="ts">
  import { t, tp, i18n } from '../../lib/i18n';
  import { forgetChat, ofProject, storedChats, type SavedChat } from '../../lib/ai/chat-archive';

  let { open, owner, project, onResume, onBack }: {
    /** The conversations on screen in some tab: not offered to a second one. */
    open: string[];
    /** The account in use, null without one: only its conversations are listed. */
    owner: string | null;
    /** The project on screen, by its tab: the conversations of any other are taken up only after saying so. */
    project: string;
    onResume: (c: SavedChat) => void;
    onBack: () => void;
  } = $props();

  let chats = $state.raw<SavedChat[] | null>(null);
  let asking = $state<string | null>(null);

  $effect(() => {
    const whose = owner;
    chats = null;
    void storedChats(whose).then((all) => { if (whose === owner) chats = all.filter((c) => !open.includes(c.id)); }).catch(() => { chats = []; });
  });

  const here = $derived((chats ?? []).filter((c) => ofProject(c, project)));
  const elsewhere = $derived((chats ?? []).filter((c) => !ofProject(c, project)));

  const when = (ms: number) => new Intl.DateTimeFormat(i18n.locale, { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(ms));

  async function forget(id: string) {
    chats = (chats ?? []).filter((c) => c.id !== id);
    await forgetChat(id).catch(() => undefined);
  }
</script>

{#snippet item(c: SavedChat, other: boolean)}
  <li class="chats-item" class:asking={asking === c.id}>
    <button type="button" class="chats-open" onclick={() => (other ? (asking = asking === c.id ? null : c.id) : onResume(c))} aria-expanded={other ? asking === c.id : undefined} data-testid={other ? 'ai-chat-other' : 'ai-chat-resume'}>
      <span class="chats-title">{c.title}</span>
      <span class="chats-when">{other && c.projectName ? `${c.projectName} · ` : ''}{when(c.updatedAt)}</span>
    </button>
    <button type="button" class="chats-forget" aria-label={t('ai.chats.delete')} title={t('ai.chats.delete')} onclick={() => void forget(c.id)} data-testid="ai-chat-forget">×</button>
    {#if other && asking === c.id}
      <div class="chats-confirm" role="group" data-testid="ai-chat-other-confirm">
        <span>{c.projectName ? tp('ai.chats.confirmOther', { name: c.projectName }) : t('ai.chats.confirmUnknown')}</span>
        <button type="button" onclick={() => onResume(c)} data-testid="ai-chat-resume-here">{t('ai.chats.resumeHere')}</button>
      </div>
    {/if}
  </li>
{/snippet}

<div class="chats" data-testid="ai-chats-list">
  <div class="chats-head">
    <button type="button" class="chats-back" onclick={onBack} data-testid="ai-chats-back">← {t('ai.chats.back')}</button>
  </div>
  <p class="chats-note">{t('ai.chats.note')}</p>
  {#if chats && chats.length === 0}
    <p class="chats-empty" data-testid="ai-chats-empty">{t('ai.chats.empty')}</p>
  {:else if chats}
    {#if here.length}
      <ul class="chats-items" data-testid="ai-chats-here">
        {#each here as c (c.id)}{@render item(c, false)}{/each}
      </ul>
    {/if}
    {#if elsewhere.length}
      <p class="chats-note chats-group">{t('ai.chats.elsewhere')}</p>
      <ul class="chats-items" data-testid="ai-chats-elsewhere">
        {#each elsewhere as c (c.id)}{@render item(c, true)}{/each}
      </ul>
    {/if}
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
  .chats-group { margin-top: 6px; font-weight: 600; color: var(--st-text-2); }
  .chats-item.asking { flex-wrap: wrap; }
  .chats-confirm { flex-basis: 100%; display: flex; align-items: baseline; justify-content: space-between; gap: 10px; padding: 6px 9px; border-radius: var(--st-radius); background: var(--st-warn-bg); color: var(--st-warn); font-size: 0.68rem; line-height: 1.4; }
  .chats-confirm button { flex: none; background: none; border: 0; padding: 0; font: inherit; color: var(--st-interactive); cursor: pointer; }
  .chats-confirm button:hover { text-decoration: underline; }
</style>
