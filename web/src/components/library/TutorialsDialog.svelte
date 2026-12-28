<script lang="ts">
  import { onMount, tick } from 'svelte';
  import { modalFocus } from '../../lib/utils/modal-focus';
  import { i18n, t, tp } from '../../lib/i18n';
  import { examplesUi } from '../../lib/store/examples-ui.svelte';
  import { DEMOS, demoTab, menuMinutes, type Demo, type DemoTab } from '../../lib/tour/demos';
  import { tutorialProgress } from '../../lib/tour/progress.svelte';
  import { searchTutorials, type SearchEntry } from '../../lib/tour/tutorial-search';
  import { uiStore } from '../../lib/store';
  import { publishedVideos, videoUrl } from '../../lib/pro/videos';
  import LearnLinks from './LearnLinks.svelte';

  const YOUTUBE_CHANNEL = 'https://www.youtube.com/@stabileoapp';
  const YOUTUBE_HANDLE = '@stabileoapp ↗';

  let { onStart }: { onStart: (id: string) => void } = $props();

  const phone = $derived(uiStore.isMobile);
  let tab = $state<DemoTab>(uiStore.appMode === 'pro' ? 'pro' : 'basic');
  let query = $state('');
  let searchEl = $state<HTMLInputElement | null>(null);

  const welcomeDemo = DEMOS.find((d) => d.group === 'start');
  const inTab = (which: DemoTab) => DEMOS.filter((d) => demoTab(d) === which);
  const usable = (d: Demo) => !(phone && d.desktopOnly);
  const SECTIONS: Record<DemoTab, Array<{ titleKey: string | null; groups: Demo['group'][] }>> = {
    basic: [{ titleKey: 'demo.menu.basics', groups: ['basics'] }, { titleKey: 'demo.menu.advanced', groups: ['advanced'] }],
    pro: [{ titleKey: null, groups: ['pro'] }],
  };

  const tabList = $derived(inTab(tab));
  const recommended = $derived(tabList.find((d) => usable(d) && !tutorialProgress.has(d.id))?.id ?? null);
  const doneIn = (which: DemoTab) => inTab(which).filter((d) => tutorialProgress.has(d.id)).length;
  const videos = $derived(publishedVideos(i18n.locale));

  // Built from the first keystroke, in the event rather than in a derivation: building a walkthrough reads the stores.
  let index = $state.raw<{ locale: string; entries: SearchEntry[] } | null>(null);
  function buildIndex(): void {
    if (index?.locale === i18n.locale) return;
    index = {
      locale: i18n.locale,
      entries: DEMOS.map((d) => {
        let body = '';
        try { body = d.build().map((s) => `${s.title} ${s.description}`).join(' '); } catch { /* found by its title and description alone */ }
        return { id: d.id, title: t(d.titleKey), desc: t(d.descKey), body };
      }),
    };
  }
  const found = $derived(query.trim() && index ? searchTutorials(index.entries, query).map((id) => DEMOS.find((d) => d.id === id)).filter((d): d is Demo => !!d) : []);

  function start(id: string) {
    examplesUi.close();
    setTimeout(() => onStart(id), 60);
  }

  function onKey(e: KeyboardEvent) {
    if (e.key === 'Escape') examplesUi.close();
  }

  function onSearchKey(e: KeyboardEvent) {
    if (e.key === 'Escape' && query) {
      e.preventDefault();
      e.stopPropagation();
      query = '';
    } else if (e.key === 'Enter') {
      const first = found.find(usable);
      if (first) start(first.id);
    }
  }

  function tabKey(e: KeyboardEvent) {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    tab = tab === 'basic' ? 'pro' : 'basic';
    void tick().then(() => document.querySelector<HTMLElement>(`[data-testid="tutorials-tab-${tab}"]`)?.focus());
  }

  onMount(() => {
    if (!phone) void tick().then(() => searchEl?.focus({ preventScroll: true }));
  });
</script>

<svelte:window onkeydown={onKey} />

{#snippet row(demo: Demo, n: number | null, showTab: boolean)}
  {@const off = !usable(demo)}
  {@const done = tutorialProgress.has(demo.id)}
  {@const tabOf = demoTab(demo)}
  <button
    class="tut-item"
    class:tut-off={off}
    class:tut-next={!showTab && recommended === demo.id}
    disabled={off}
    onclick={() => start(demo.id)}
    data-testid="demo-{demo.id}"
    data-done={done ? 'true' : 'false'}
  >
    <span class="tut-mark" class:done aria-hidden="true">{done ? '✓' : n ?? '•'}</span>
    <span class="tut-main">
      <span class="tut-top">
        <span class="tut-name">{t(demo.titleKey)}</span>
        {#if done}<span class="tut-sr">{t('demo.menu.done')}</span>{/if}
        {#if showTab}<span class="tut-chip">{t(tabOf === 'pro' ? 'demo.menu.pro' : tabOf === 'basic' ? 'demo.menu.basic' : 'demo.menu.start')}</span>{/if}
        {#if !showTab && recommended === demo.id}<span class="tut-badge" data-testid="tutorials-recommended">{t('demo.menu.recommended')}</span>{/if}
      </span>
      <span class="tut-desc">{t(demo.descKey)}</span>
    </span>
    <span class="tut-secs">{off ? t('demo.menu.desktopOnly') : tp('videos.minutes', { n: menuMinutes(demo.seconds) })}</span>
  </button>
{/snippet}

<div class="tut-overlay" role="dialog" aria-modal="true" aria-label={t('demo.menu.title')} data-testid="tutorials-dialog">
  <button class="tut-backdrop" aria-label={t('ribbon.close')} onclick={() => examplesUi.close()}></button>
  <div class="tut-sheet" use:modalFocus>
    <div class="tut-head">
      <h3>{t('demo.menu.title')}</h3>
      <button class="tut-close" onclick={() => examplesUi.close()} aria-label={t('ribbon.close')} data-testid="tutorials-close">×</button>
    </div>
    <p class="tut-sub">{t('demo.menu.subtitle')}</p>

    <label class="tut-search">
      <svg viewBox="0 0 24 24" width="15" height="15" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" d="M10.5 17a6.5 6.5 0 1 0 0-13 6.5 6.5 0 0 0 0 13zM15.5 15.5 20 20" /></svg>
      <input
        bind:this={searchEl}
        bind:value={query}
        type="search"
        placeholder={t('demo.menu.searchPlaceholder')}
        aria-label={t('demo.menu.searchPlaceholder')}
        onkeydown={onSearchKey}
        oninput={buildIndex}
        data-testid="tutorials-search"
      />
      {#if query}<button class="tut-clear" onclick={() => { query = ''; searchEl?.focus(); }} aria-label={t('demo.menu.clearSearch')} data-testid="tutorials-search-clear">×</button>{/if}
    </label>

    {#if query.trim()}
      <div class="tut-list" data-testid="tutorials-results">
        {#each found as demo (demo.id)}
          {@render row(demo, null, true)}
        {:else}
          <p class="tut-empty" data-testid="tutorials-empty">{tp('demo.menu.noResults', { query: query.trim() })}</p>
        {/each}
      </div>
    {:else}
      {#if welcomeDemo}
        <p class="tut-group">{t('demo.menu.start')}</p>
        <div class="tut-list tut-featured">{@render row(welcomeDemo, null, false)}</div>
      {/if}

      <div class="tut-tabs" role="tablist" aria-label={t('demo.menu.title')}>
        {#each [['basic', 'demo.menu.basic'], ['pro', 'demo.menu.pro']] as [id, key] (id)}
          {@const which = id as DemoTab}
          <button
            role="tab"
            class="tut-tab"
            aria-selected={tab === which}
            tabindex={tab === which ? 0 : -1}
            onclick={() => (tab = which)}
            onkeydown={tabKey}
            data-testid="tutorials-tab-{which}"
          >
            <span>{t(key)}</span>
            <span class="tut-count">{tp('demo.menu.progress', { done: doneIn(which), total: inTab(which).length })}</span>
          </button>
        {/each}
      </div>

      <div role="tabpanel" class="tut-panel" data-testid="tutorials-panel-{tab}">
        {#if tab === 'pro' && phone}<p class="tut-note">{t('demo.menu.phoneProNote')}</p>{/if}
        {#each SECTIONS[tab] as section, s (s)}
          {@const items = tabList.filter((d) => section.groups.includes(d.group))}
          {#if items.length}
            {#if section.titleKey}<p class="tut-group">{t(section.titleKey)}</p>{/if}
            <div class="tut-list">
              {#each items as demo (demo.id)}
                {@render row(demo, tabList.indexOf(demo) + 1, false)}
              {/each}
            </div>
          {/if}
        {/each}

        {#if tab === 'pro' && videos.length}
          <p class="tut-group">{t('videos.button')}</p>
          <div class="tut-list" data-testid="pp-video-list">
            {#each videos as v (v.id)}
              <a class="tut-item" href={videoUrl(v, i18n.locale)} target="_blank" rel="noopener noreferrer" data-testid="pp-video-{v.id}">
                <span class="tut-mark" aria-hidden="true">▶</span>
                <span class="tut-main">
                  <span class="tut-top"><span class="tut-name">{t(v.titleKey)}</span></span>
                  <span class="tut-desc">{t(v.descKey)}</span>
                </span>
                <span class="tut-secs">{tp('videos.minutes', { n: v.minutes })}</span>
              </a>
            {/each}
          </div>
        {/if}
      </div>
    {/if}

    <p class="tut-learn"><LearnLinks place="tutorials" /></p>
    <a class="tut-youtube" href={YOUTUBE_CHANNEL} target="_blank" rel="noopener noreferrer" data-testid="tutorials-youtube">
      <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true"><path fill="currentColor" d="M21.6 7.2a2.5 2.5 0 0 0-1.8-1.8C18.2 5 12 5 12 5s-6.2 0-7.8.4A2.5 2.5 0 0 0 2.4 7.2 26 26 0 0 0 2 12a26 26 0 0 0 .4 4.8 2.5 2.5 0 0 0 1.8 1.8C5.8 19 12 19 12 19s6.2 0 7.8-.4a2.5 2.5 0 0 0 1.8-1.8A26 26 0 0 0 22 12a26 26 0 0 0-.4-4.8zM10 15V9l5.2 3z" /></svg>
      <span>{t('appShell.youtubeChannel')}</span>
      <span class="tut-handle">{YOUTUBE_HANDLE}</span>
    </a>
  </div>
</div>

<style>
  /* Anchored at the top: the sheet changes height with the tab and the search, and a centred one would jump. */
  .tut-overlay { position: fixed; inset: 0; z-index: 900; display: flex; align-items: flex-start; justify-content: center; padding-top: max(24px, 5vh); }
  .tut-backdrop { position: absolute; inset: 0; background: rgba(0, 0, 0, 0.45); border: none; cursor: default; }
  .tut-sheet {
    position: relative;
    width: min(680px, calc(100vw - 32px));
    max-height: calc(100vh - 2 * max(24px, 5vh));
    overflow-y: auto;
    background: var(--st-surface);
    border: 1px solid var(--st-hair);
    border-radius: 8px;
    padding: 12px 16px 12px;
    box-shadow: 0 12px 40px rgba(0, 0, 0, 0.35);
    display: flex;
    flex-direction: column;
    gap: 6px;
  }
  .tut-head { display: flex; align-items: center; justify-content: space-between; }
  .tut-head h3 { margin: 0; font-family: var(--st-display); font-size: 1rem; color: var(--st-text); }
  .tut-close { background: none; border: none; color: var(--st-text-2); font-size: 1.2rem; cursor: pointer; padding: 0 4px; }
  .tut-sub { margin: 0 0 2px; font-size: 0.78rem; color: var(--st-text-2); }

  .tut-search {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 0 10px;
    border: 1px solid var(--st-hair-strong);
    border-radius: 6px;
    background: var(--st-surface-2);
    color: var(--st-text-3);
  }
  .tut-search:focus-within { border-color: var(--st-focus); }
  .tut-search input {
    flex: 1;
    min-width: 0;
    padding: 8px 0;
    border: none;
    outline: none;
    background: none;
    color: var(--st-text);
    font: inherit;
    font-size: 0.85rem;
  }
  .tut-search input::-webkit-search-cancel-button { display: none; }
  .tut-clear { background: none; border: none; color: var(--st-text-2); font-size: 1rem; cursor: pointer; padding: 0 2px; }

  .tut-group {
    margin: 8px 0 2px;
    font-family: var(--st-mono);
    font-size: 0.62rem;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    color: var(--st-text-3);
  }

  .tut-tabs { display: grid; grid-template-columns: 1fr 1fr; margin-top: 8px; border-bottom: 1px solid var(--st-hair); }
  .tut-tab {
    display: flex;
    align-items: baseline;
    justify-content: center;
    gap: 8px;
    padding: 8px 6px;
    background: none;
    border: none;
    border-bottom: 2px solid transparent;
    margin-bottom: -1px;
    color: var(--st-text-2);
    font: inherit;
    font-size: 0.85rem;
    font-weight: 600;
    cursor: pointer;
  }
  .tut-tab[aria-selected='true'] { color: var(--st-text); border-bottom-color: var(--st-accent); }
  .tut-tab:hover { color: var(--st-text); }
  .tut-count { font-family: var(--st-mono); font-size: 0.66rem; font-weight: 400; color: var(--st-text-3); }
  .tut-panel { display: flex; flex-direction: column; gap: 6px; }
  .tut-note { margin: 8px 0 0; font-size: 0.75rem; color: var(--st-text-2); }

  .tut-list { display: flex; flex-direction: column; gap: 4px; }
  .tut-item {
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 8px 10px;
    border: 1px solid var(--st-hair);
    border-radius: 6px;
    background: var(--st-surface-2);
    color: inherit;
    font: inherit;
    text-align: left;
    text-decoration: none;
    cursor: pointer;
  }
  .tut-item:hover:not(:disabled) { background: var(--st-surface-3); }
  .tut-item:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  .tut-next { border-color: var(--st-accent); }
  .tut-featured .tut-item { border-color: var(--st-hair-strong); }
  .tut-off { cursor: default; opacity: 0.6; }
  .tut-mark {
    flex: none;
    width: 22px;
    height: 22px;
    border-radius: 50%;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    border: 1px solid var(--st-hair-strong);
    font-family: var(--st-mono);
    font-size: 0.68rem;
    color: var(--st-text-2);
  }
  .tut-mark.done { border-color: var(--st-ok); color: var(--st-ok); }
  .tut-main { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; }
  .tut-top { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .tut-name { font-size: 0.82rem; font-weight: 600; color: var(--st-text); }
  .tut-sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
  .tut-chip, .tut-badge {
    font-family: var(--st-mono);
    font-size: 0.6rem;
    letter-spacing: 0.06em;
    text-transform: uppercase;
    padding: 1px 6px;
    border-radius: 3px;
  }
  .tut-chip { color: var(--st-text-2); border: 1px solid var(--st-hair-strong); }
  .tut-badge { color: var(--st-text-on-accent); background: var(--st-accent-fill); }
  .tut-desc { font-size: 0.72rem; line-height: 1.35; color: var(--st-text-2); }
  .tut-secs { flex: none; font-family: var(--st-mono); font-size: 0.66rem; color: var(--st-text-3); white-space: nowrap; }
  .tut-empty { margin: 12px 0; font-size: 0.8rem; color: var(--st-text-2); text-align: center; }

  .tut-learn { display: flex; flex-wrap: wrap; gap: 6px 14px; margin: 8px 0 0; padding: 0 12px; }
  .tut-youtube {
    margin-top: 8px;
    display: flex;
    align-items: center;
    gap: 10px;
    padding: 10px 12px 4px;
    border-top: 1px solid var(--st-hair);
    color: var(--st-text);
    text-decoration: none;
    font-size: 0.82rem;
  }
  .tut-youtube svg { color: #ff3d3d; flex: none; }
  .tut-youtube:hover span:first-of-type { text-decoration: underline; }
  .tut-handle { margin-left: auto; font-family: var(--st-mono); font-size: 0.7rem; color: var(--st-text-3); }

  @media (max-width: 767px) {
    .tut-overlay { padding-top: 0; }
    .tut-sheet { width: 100vw; max-height: 100vh; height: 100vh; border-radius: 0; }
    .tut-handle { display: none; }
    .tut-item { align-items: flex-start; }
    .tut-secs { padding-top: 3px; }
  }
</style>
