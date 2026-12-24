<script lang="ts">
  import { onMount } from 'svelte';
  import { t } from '../../lib/i18n/store.svelte';
  import { COLLECTIONS, cardMatches, shownCards, type CollectionId, type ShownCard } from '../../lib/pro/library/collections';
  import { recipePreview } from '../../lib/examples/recipe-preview';
  import { isHeavyExample, type ProExample } from '../../lib/data/pro-examples';
  import { SHOWN_EXAMPLES_2D, SHOWN_EXAMPLES_3D, type BasicExample } from '../../lib/examples/basic-examples';
  import { examplePreviews } from '../../lib/examples/previews.svelte';
  import ExamplePreview from '../library/ExamplePreview.svelte';
  import Eyebrow from '../landing/Eyebrow.svelte';
  import { tc } from './catalog-strings';

  type Tab = 'pro' | 'basic-3d' | 'basic-2d';
  type Shelf = 'featured' | 'all' | CollectionId;

  const cards = shownCards();
  const featured = (c: ShownCard) => c.variants.some((v) => v.featured);
  const inShelf = (c: ShownCard, s: Shelf) => (s === 'featured' ? featured(c) : s === 'all' || c.collections.includes(s));
  const shelves = (['featured', 'all', ...COLLECTIONS] as const).filter((s) => cards.some((c) => inShelf(c, s)));
  const proCount = cards.reduce((n, c) => n + c.examples.length, 0);

  let tab = $state<Tab>('pro');
  let shelf = $state<Shelf>('featured');
  let query = $state('');
  let variantOf = $state<Record<string, number>>({});

  const words = $derived(new Map(cards.map((c) => [c.id, [t(c.titleKey), ...c.variants.map((v) => t(v.labelKey)), ...c.examples.flatMap((e) => [t(e.nameKey), t(e.purposeKey), t(e.descKey)]), ...c.collections.map((k) => t(`library.col.${k}`))].join(' ')])));
  const shown = $derived(cards.filter((c) => (query.trim() ? cardMatches(query, words.get(c.id)!) : inShelf(c, shelf))));
  const basic = $derived<readonly BasicExample[]>(tab === 'basic-3d' ? SHOWN_EXAMPLES_3D : SHOWN_EXAMPLES_2D);

  const variantIndex = (c: ShownCard) => variantOf[c.id] ?? Math.max(0, c.variants.findIndex((v) => v.featured));
  const exampleOf = (c: ShownCard) => c.examples[variantIndex(c)]!;
  const proHref = (ex: ProExample) => `/app/pro?example=${encodeURIComponent(ex.id)}`;
  const basicHref = (ex: BasicExample) => `/app/basic?example=${encodeURIComponent(ex.id)}`;
  const shelfLabel = (s: Shelf) => (s === 'featured' ? tc('featured') : s === 'all' ? tc('all') : t(`library.col.${s}`));
  const shelfCount = (s: Shelf) => cards.filter((c) => inShelf(c, s)).length;
  const number = (n: number) => new Intl.NumberFormat(document.documentElement.lang || 'en').format(n);

  const tabs: { id: Tab; label: () => string; hint: () => string; count: number }[] = [
    { id: 'pro', label: () => tc('tabPro'), hint: () => tc('hintPro'), count: proCount },
    { id: 'basic-3d', label: () => t('appShell.modeSpace'), hint: () => tc('hintBasic3d'), count: SHOWN_EXAMPLES_3D.length },
    { id: 'basic-2d', label: () => t('appShell.modePlane'), hint: () => tc('hintBasic2d'), count: SHOWN_EXAMPLES_2D.length },
  ];

  onMount(() => {
    let hash = '';
    try { hash = decodeURIComponent(location.hash.slice(1)); } catch { return; }
    if (hash === 'basic-3d' || hash === 'basic-2d') tab = hash;
    else if ((shelves as readonly string[]).includes(hash)) { tab = 'pro'; shelf = hash as Shelf; }
  });

  function remember() {
    const hash = tab === 'pro' ? (shelf === 'featured' ? '' : shelf) : tab;
    history.replaceState(history.state, '', `${location.pathname}${location.search}${hash ? `#${hash}` : ''}`);
  }

  function chooseTab(next: Tab) { tab = next; query = ''; remember(); }
  function chooseShelf(next: Shelf) { shelf = next; query = ''; remember(); }
</script>

<header class="cat-head">
  <Eyebrow n="" label={tc('eyebrow')} />
  <h1 class="display cat-title">{tc('title')} <em>{tc('title2')}</em></h1>
  <p class="lead">{tc('lead')}</p>
</header>

<div class="cat-tabs" role="tablist" aria-label={tc('eyebrow')}>
  {#each tabs as x (x.id)}
    <button type="button" role="tab" class="cat-tab" class:on={tab === x.id} aria-selected={tab === x.id} onclick={() => chooseTab(x.id)} data-testid="catalog-tab-{x.id}">
      <span class="cat-tab-name">{x.label()} <span class="cat-tab-n">{number(x.count)}</span></span>
      <span class="cat-tab-hint">{x.hint()}</span>
    </button>
  {/each}
</div>

{#if tab === 'pro'}
  <div class="cat-pro" role="tabpanel">
    <nav class="cat-side" aria-label={tc('collections')}>
      <ul>
        {#each shelves as s (s)}
          <li><button type="button" class="cat-shelf" class:on={!query.trim() && shelf === s} aria-pressed={!query.trim() && shelf === s} onclick={() => chooseShelf(s)} data-testid="catalog-shelf-{s}">
            <span>{shelfLabel(s)}</span><small>{shelfCount(s)}</small>
          </button></li>
        {/each}
      </ul>
    </nav>
    <div class="cat-main">
      <div class="cat-tools">
        <input type="search" bind:value={query} placeholder={tc('search')} aria-label={tc('search')} data-testid="catalog-search" />
        <span class="cat-count">{tc('count').replace('{n}', number(shown.length))}</span>
      </div>
      {#if shown.length}
        <ul class="cat-grid" data-testid="catalog-grid">
          {#each shown as c (c.id)}
            {@const ex = exampleOf(c)}
            {@const vi = variantIndex(c)}
            <li class="cat-card" data-example={ex.id}>
              <a class="cat-open" href={proHref(ex)}>
                <span class="cat-thumb">
                  {#if examplePreviews.get(ex.id)}<ExamplePreview id={ex.id} />
                  {:else}
                    {@const drawn = recipePreview(ex.id)}
                    {#if drawn}<ExamplePreview id={ex.id} preview={drawn} />{/if}
                  {/if}
                </span>
                <span class="cat-body">
                  <span class="cat-cols">{c.collections.map((k) => t(`library.col.${k}`)).join(' · ')}</span>
                  <span class="cat-name">{t(c.titleKey)}</span>
                  <span class="cat-purpose">{t(ex.purposeKey)}</span>
                  <span class="cat-meta">
                    {number(ex.stats.nodes)} {t('pro.stats.nodes')}{#if ex.stats.members} · {number(ex.stats.members)} {t('pro.stats.members')}{/if}{#if ex.stats.shells} · {number(ex.stats.shells)} {t('pro.stats.shells')}{/if}{#if ex.stats.plates} · {number(ex.stats.plates)} {t('pro.stats.plates')}{/if}
                    {#if isHeavyExample(ex)}<span class="cat-heavy">{t('pro.stats.heavy')}</span>{/if}
                  </span>
                </span>
              </a>
              {#if c.variants.length > 1}
                <div class="cat-vars" role="group" aria-label={t('library.variants')}>
                  {#each c.variants as v, i (v.example)}
                    <button type="button" class="cat-var" aria-pressed={i === vi} onclick={() => (variantOf = { ...variantOf, [c.id]: i })}>{#if v.featured}<span aria-hidden="true">★ </span>{/if}{t(v.labelKey)}</button>
                  {/each}
                </div>
              {/if}
              <a class="cat-go" href={proHref(ex)} aria-label="{tc('open')}: {t(c.titleKey)}">{tc('open')} <span aria-hidden="true">↗</span></a>
            </li>
          {/each}
        </ul>
      {:else}
        <p class="cat-empty">{tc('empty')}</p>
      {/if}
    </div>
  </div>
{:else}
  <div role="tabpanel">
  <ul class="cat-grid cat-grid--basic" data-testid="catalog-grid">
    {#each basic as ex (ex.id)}
      <li class="cat-card" data-example={ex.id}>
        <a class="cat-open" href={basicHref(ex)}>
          <span class="cat-thumb"><ExamplePreview id={ex.id} /></span>
          <span class="cat-body">
            <span class="cat-name">{t(ex.nameKey)}</span>
            <span class="cat-purpose cat-desc">{t(ex.descKey)}</span>
          </span>
        </a>
        <a class="cat-go" href={basicHref(ex)} aria-label="{tc('open')}: {t(ex.nameKey)}">{tc('open')} <span aria-hidden="true">↗</span></a>
      </li>
    {/each}
  </ul>
  </div>
{/if}

<style>
  .cat-head { max-width: 58rem; }
  .cat-title { font-size: clamp(2.2rem, 5vw, 4rem); max-width: 22ch; margin-bottom: 1rem; }
  .cat-head .lead { margin-bottom: 0; }
  .cat-tabs {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 0.75rem;
    margin: clamp(2rem, 4vw, 3rem) 0 1.75rem;
  }
  .cat-tab {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    padding: 1rem 1.15rem;
    border: 1px solid var(--card-hair);
    border-radius: 14px;
    background: var(--card);
    color: var(--fg);
    font: inherit;
    text-align: left;
    cursor: pointer;
    transition: border-color 0.2s, box-shadow 0.2s, transform 0.2s;
  }
  .cat-tab:hover { border-color: var(--hair); transform: translateY(-1px); }
  .cat-tab.on { border-color: var(--lp-accent); box-shadow: 0 0 0 1px var(--lp-accent) inset; }
  .cat-tab:focus-visible { outline: 2px solid var(--lp-accent); outline-offset: 2px; }
  .cat-tab-name { font-family: var(--lp-display); font-weight: 700; font-size: 1.25rem; letter-spacing: -0.02em; }
  .cat-tab-n { margin-left: 0.35rem; font-family: var(--lp-mono); font-size: 0.78rem; font-weight: 500; color: var(--accent-text); }
  .cat-tab-hint { font-size: 0.84rem; line-height: 1.4; color: var(--fg-2); }
  .cat-pro { display: grid; grid-template-columns: 15rem minmax(0, 1fr); gap: 1.75rem; align-items: start; }
  .cat-side { position: sticky; top: 1rem; min-width: 0; }
  .cat-main { min-width: 0; }
  .cat-side ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  .cat-shelf {
    width: 100%;
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    padding: 0.5rem 0.7rem;
    border: 0;
    border-radius: 8px;
    background: none;
    color: var(--fg-2);
    font: inherit;
    font-size: 0.9rem;
    text-align: left;
    cursor: pointer;
  }
  .cat-shelf small { font-family: var(--lp-mono); font-size: 0.72rem; color: var(--fg-2); }
  .cat-shelf:hover { background: var(--card); color: var(--fg); }
  .cat-shelf.on { background: var(--card); color: var(--fg); box-shadow: inset 2px 0 0 var(--lp-accent); }
  .cat-shelf:focus-visible { outline: 2px solid var(--lp-accent); outline-offset: 1px; }
  .cat-tools { display: flex; flex-wrap: wrap; align-items: center; gap: 0.75rem 1.25rem; margin-bottom: 1rem; }
  .cat-tools input {
    flex: 1 1 18rem;
    min-height: 42px;
    padding: 0 0.9rem;
    border: 1px solid var(--card-hair);
    border-radius: 10px;
    background: var(--card);
    color: var(--fg);
    font: inherit;
  }
  .cat-tools input:focus { outline: 2px solid var(--lp-accent); outline-offset: 0; }
  .cat-count { font-family: var(--lp-mono); font-size: 0.75rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--fg-2); }
  .cat-grid { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(auto-fill, minmax(15.5rem, 1fr)); gap: 0.9rem; }
  .cat-grid--basic { grid-template-columns: repeat(auto-fill, minmax(16rem, 1fr)); }
  .cat-card {
    position: relative;
    display: flex;
    flex-direction: column;
    border: 1px solid var(--card-hair);
    border-radius: 14px;
    background: var(--card);
    overflow: hidden;
    transition: border-color 0.25s, transform 0.25s, box-shadow 0.25s;
  }
  .cat-card:hover { border-color: color-mix(in srgb, var(--lp-accent) 50%, transparent); transform: translateY(-2px); box-shadow: 0 14px 34px var(--lp-lift); }
  .cat-open { display: flex; flex-direction: column; color: inherit; text-decoration: none; flex: 1; }
  .cat-open:focus-visible { outline: 2px solid var(--lp-accent); outline-offset: -2px; }
  .cat-thumb { display: block; aspect-ratio: 16 / 10; background: var(--bg); border-bottom: 1px solid var(--card-hair); overflow: hidden; }
  .cat-thumb :global(svg) { display: block; width: 100%; height: 100%; }
  .cat-body { display: flex; flex-direction: column; gap: 0.25rem; padding: 0.85rem 1rem 0.6rem; }
  .cat-cols { font-family: var(--lp-mono); font-size: 0.66rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--accent-text); }
  .cat-name { font-family: var(--lp-display); font-weight: 600; font-size: 1rem; line-height: 1.25; color: var(--fg); }
  .cat-purpose { font-size: 0.83rem; line-height: 1.4; color: var(--fg-2); }
  .cat-desc { display: -webkit-box; -webkit-line-clamp: 3; line-clamp: 3; -webkit-box-orient: vertical; overflow: hidden; }
  .cat-meta { margin-top: 0.2rem; font-family: var(--lp-mono); font-size: 0.68rem; color: var(--fg-2); }
  .cat-heavy { margin-left: 0.4rem; padding: 0 0.35rem; border: 1px solid currentColor; border-radius: 999px; color: var(--dev); }
  .cat-vars { display: flex; flex-wrap: wrap; gap: 0.3rem; padding: 0 1rem 0.6rem; }
  .cat-var {
    padding: 0.15rem 0.55rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: none;
    color: var(--fg-2);
    font: inherit;
    font-size: 0.72rem;
    cursor: pointer;
  }
  .cat-var[aria-pressed='true'] { border-color: var(--lp-accent); color: var(--accent-text); }
  .cat-go {
    align-self: flex-start;
    margin: 0 1rem 0.95rem;
    font-family: var(--lp-mono);
    font-size: 0.72rem;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--accent-text);
    text-decoration: none;
  }
  .cat-go:hover { text-decoration: underline; }
  .cat-empty { color: var(--fg-2); }
  @media (max-width: 900px) {
    .cat-tabs { grid-template-columns: 1fr; }
    .cat-pro { grid-template-columns: 1fr; }
    .cat-side { position: static; }
    .cat-side ul { flex-direction: row; overflow-x: auto; padding-bottom: 0.4rem; }
    .cat-shelf { white-space: nowrap; }
  }
  @media (prefers-reduced-motion: reduce) {
    .cat-card, .cat-tab { transition: none; }
    .cat-card:hover, .cat-tab:hover { transform: none; }
  }
</style>
