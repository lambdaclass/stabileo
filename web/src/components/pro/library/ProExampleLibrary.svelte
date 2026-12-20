<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { modelStore } from '../../../lib/store';
  import InfoTip from '../../InfoTip.svelte';
  import ExamplePreview from '../../library/ExamplePreview.svelte';
  import TopologyPreview from '../generators/TopologyPreview.svelte';
  import { examplePreviews } from '../../../lib/examples/previews.svelte';
  import { isHeavyExample, type ProExample } from '../../../lib/data/pro-examples';
  import { COLLECTIONS, cardMatches, shownCards, type CollectionId, type LibraryMaterial, type ShownCard } from '../../../lib/pro/library/collections';
  import { recipeOutline } from '../../../lib/pro/library/recipe-outline';
  import { openOptions, type OpenLoads } from '../../../lib/pro/library/open-options';

  type Props = { onLoad: (ex: ProExample) => void; replaces?: () => boolean };
  let { onLoad, replaces = () => true }: Props = $props();

  const cards = shownCards();
  const MATERIALS: LibraryMaterial[] = ['rc', 'steel', 'mixed', 'cable', 'timber', 'masonry'];
  const materialsShown = MATERIALS.filter((m) => cards.some((c) => c.materials.includes(m)));

  let shelf = $state<'featured' | 'all' | CollectionId>('featured');
  let query = $state('');
  let materials = $state<LibraryMaterial[]>([]);
  let variantOf = $state<Record<string, number>>({});
  let generate = $state<Record<string, boolean>>({});
  let level = $state<Record<string, 'full' | 'essential'>>({});
  let asking = $state<string | null>(null);

  const featured = (c: ShownCard) => c.variants.some((v) => v.featured);
  const inShelf = (c: ShownCard, s: typeof shelf) => (s === 'featured' ? featured(c) : s === 'all' || c.collections.includes(s));
  const words = (c: ShownCard) => [
    t(c.titleKey), ...c.variants.map((v) => t(v.labelKey)), ...c.examples.flatMap((e) => [t(e.nameKey), t(e.purposeKey), t(e.descKey)]),
    ...c.collections.map((k) => t(`library.col.${k}`)), ...c.materials.map((m) => t(`library.mat.${m}`)),
  ].join(' ');
  const searchText = new Map(cards.map((c) => [c.id, words(c)]));

  const shown = $derived(cards.filter((c) =>
    (query.trim() ? true : inShelf(c, shelf))
    && (!materials.length || c.materials.some((m) => materials.includes(m)))
    && (!query.trim() || cardMatches(query, searchText.get(c.id)!))));
  const count = (s: typeof shelf) => cards.filter((c) => inShelf(c, s)).length;
  const shelves = $derived((['featured', 'all', ...COLLECTIONS] as const).filter((s) => count(s) > 0));

  const variantIndex = (c: ShownCard) => variantOf[c.id] ?? Math.max(0, c.variants.findIndex((v) => v.featured));
  const exampleOf = (c: ShownCard) => c.examples[variantIndex(c)]!;
  const generates = (ex: ProExample) => ex.loads === 'generator' || ex.source === 'recipe';
  const levelOf = (ex: ProExample) => level[ex.id] ?? (isHeavyExample(ex) ? 'essential' : 'full');
  const hasModel = () => modelStore.nodes.size > 0 || modelStore.elements.size > 0;

  function open(ex: ProExample) {
    if (hasModel() && replaces() && asking !== ex.id) { asking = ex.id; return; }
    asking = null;
    const on = generate[ex.id] ?? true;
    const loads: OpenLoads = !generates(ex) ? 'full' : !on ? 'none' : ex.loads === 'generator' ? levelOf(ex) : 'full';
    openOptions.set(loads);
    onLoad(ex);
  }

  function toggleMaterial(m: LibraryMaterial) {
    materials = materials.includes(m) ? materials.filter((x) => x !== m) : [...materials, m];
  }
</script>

<div class="pl" data-testid="pro-library">
  <nav class="pl-side" aria-label={t('library.collections')}>
    {#each shelves as s (s)}
      <button type="button" class="pl-shelf" class:on={!query.trim() && shelf === s} aria-pressed={!query.trim() && shelf === s}
        onclick={() => { shelf = s; query = ''; }} data-testid="pl-shelf-{s}">
        <span>{s === 'featured' ? t('library.featured') : s === 'all' ? t('library.all') : t(`library.col.${s}`)}</span>
        <small>{count(s)}</small>
      </button>
    {/each}
  </nav>
  <div class="pl-main">
    <div class="pl-tools">
      <input type="search" bind:value={query} placeholder={t('library.search')} aria-label={t('library.search')} data-testid="pl-search" />
      <div class="pl-mats" role="group" aria-label={t('library.materials')}>
        {#each materialsShown as m (m)}
          <button type="button" class="pl-chip" aria-pressed={materials.includes(m)} onclick={() => toggleMaterial(m)} data-testid="pl-mat-{m}">{t(`library.mat.${m}`)}</button>
        {/each}
      </div>
    </div>
    <div class="pg" data-testid="pp-gallery">
      {#each shown as c (c.id)}
        {@const ex = exampleOf(c)}
        {@const vi = variantIndex(c)}
        <div class="pg-card" class:asking={asking === ex.id} data-example={ex.id} data-card={c.id}>
          <button class="pp-ex" onclick={() => open(ex)} aria-expanded={asking === ex.id}>
            <span class="pg-thumb">
              {#if examplePreviews.get(ex.id)}<ExamplePreview id={ex.id} />
              {:else}
                {@const outline = recipeOutline(ex.id)}
                {#if outline}<span class="pg-draw"><TopologyPreview topology={outline} view="isometric" label={t(ex.nameKey)} heightPx={172} mesh /></span>{/if}
              {/if}
            </span>
            <span class="pg-text">
              <span class="pg-name">{t(c.titleKey)}</span>
              <span class="pg-purpose">{t(ex.purposeKey)}</span>
              <span class="pg-meta">
                {ex.stats.nodes} {t('pro.stats.nodes')} · {ex.stats.members} {t('pro.stats.members')}
                {#if ex.stats.shells}· {ex.stats.shells} {t('pro.stats.shells')}{/if}
                {#if ex.stats.plates}· {ex.stats.plates} {t('pro.stats.plates')}{/if}
                {#if isHeavyExample(ex)}<span class="pg-heavy">{t('pro.stats.heavy')}</span>{/if}
              </span>
            </span>
          </button>
          <span class="pg-info"><InfoTip label={t(ex.nameKey)} text={`${t(ex.descKey)} ${t('pro.examples.look')}: ${t(ex.lookKey)}`} testid="pg-info-{ex.id}" /></span>
          {#if c.variants.length > 1}
            <div class="pg-vars" role="group" aria-label={t('library.variants')}>
              {#each c.variants as v, i (v.example)}
                <button type="button" class="pg-var" aria-pressed={i === vi} onclick={() => { variantOf = { ...variantOf, [c.id]: i }; asking = null; }} data-testid="pl-var-{v.example}">
                  {#if v.featured}<span class="pg-star" aria-hidden="true">★</span>{/if}{t(v.labelKey)}
                </button>
              {/each}
            </div>
          {/if}
          {#if generates(ex)}
            <div class="pg-loads">
              <label><input type="checkbox" checked={generate[ex.id] ?? true} onchange={(e) => (generate = { ...generate, [ex.id]: e.currentTarget.checked })} data-testid="pl-gen-{ex.id}" />
                {ex.source === 'recipe' ? t('library.contents') : t('library.loads')}</label>
              {#if ex.loads === 'generator' && (generate[ex.id] ?? true)}
                <span class="pg-level" role="group" aria-label={t('library.level')}>
                  {#each ['full', 'essential'] as const as l (l)}
                    <button type="button" aria-pressed={levelOf(ex) === l} onclick={() => (level = { ...level, [ex.id]: l })} data-testid="pl-level-{l}-{ex.id}">{t(`library.level.${l}`)}</button>
                  {/each}
                  <InfoTip label={t('library.level')} text={`${t('library.level.full')}: ${t('library.level.fullHint')} ${t('library.level.essential')}: ${t('library.level.essentialHint')}`} />
                </span>
              {:else if !(generate[ex.id] ?? true)}
                <span class="pg-off">{ex.source === 'recipe' ? t('library.contentsOff') : t('library.loadsOff')}</span>
              {/if}
            </div>
          {/if}
          {#if asking === ex.id}
            <div class="pg-ask" data-testid="pp-example-confirm">
              <span>{t('pro.examples.replaceAsk')}</span>
              <button class="pg-go" onclick={() => open(ex)}>{t('pro.examples.load')}</button>
              <button class="pg-no" onclick={() => (asking = null)}>{t('pro.examples.cancel')}</button>
            </div>
          {/if}
        </div>
      {/each}
    </div>
    {#if !shown.length}<p class="pl-none" data-testid="pl-none">{tp('library.none', { query: query.trim() })}</p>{/if}
  </div>
</div>

<style>
  .pl { display: grid; grid-template-columns: 190px minmax(0, 1fr); gap: 12px; }
  .pl-side { display: flex; flex-direction: column; gap: 2px; position: sticky; top: 0; align-self: start; }
  .pl-shelf {
    display: flex; justify-content: space-between; gap: 6px; padding: 5px 8px; border: none; border-radius: var(--st-radius);
    background: none; color: var(--st-text-2); font: inherit; font-size: 0.74rem; text-align: left; cursor: pointer;
  }
  .pl-shelf small { font-family: var(--st-mono); font-size: 0.64rem; color: var(--st-text-3); }
  .pl-shelf:hover { background: var(--st-surface-3); color: var(--st-text); }
  .pl-shelf.on { background: var(--st-selected-bg); color: var(--st-accent); }
  .pl-shelf:focus-visible, .pl-chip:focus-visible, .pg-var:focus-visible, .pg-level button:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .pl-main { display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .pl-tools { display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
  .pl-tools input { flex: 1 1 220px; min-height: 30px; padding: 0 8px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface-2); color: var(--st-text); font: inherit; font-size: 0.76rem; }
  .pl-mats { display: flex; flex-wrap: wrap; gap: 4px; }
  .pl-chip, .pg-var, .pg-level button {
    padding: 2px 8px; border: 1px solid var(--st-hair-strong); border-radius: 999px; background: none; color: var(--st-text-2);
    font: inherit; font-size: 0.68rem; cursor: pointer;
  }
  .pl-chip[aria-pressed='true'], .pg-var[aria-pressed='true'], .pg-level button[aria-pressed='true'] { border-color: var(--st-accent); color: var(--st-accent); background: var(--st-selected-bg); }
  .pg { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr)); gap: 8px; }
  .pg-card { position: relative; display: flex; flex-direction: column; border: 1px solid var(--st-hair); border-radius: var(--st-radius); overflow: hidden; }
  .pg-card:hover { border-color: var(--st-hair-strong); }
  .pg-card.asking { background: var(--st-surface-3); }
  .pg-info { position: absolute; top: 4px; right: 4px; display: inline-flex; border-radius: 50%; background: var(--st-surface); }
  .pp-ex { display: flex; flex-direction: column; width: 100%; text-align: left; background: none; border: none; padding: 0; cursor: pointer; color: inherit; font: inherit; }
  .pp-ex:hover { background: var(--st-surface-3); }
  .pp-ex:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: -2px; }
  .pg-thumb { width: 100%; overflow: hidden; border-bottom: 1px solid var(--st-hair); background: var(--st-bg); }
  .pg-draw { display: flex; align-items: center; justify-content: center; aspect-ratio: 16 / 10; overflow: hidden; }
  .pg-draw :global(figure) { width: 100%; margin: 0; }
  .pg-text { display: flex; flex-direction: column; gap: 0.2rem; min-width: 0; padding: 0.45rem 0.55rem 0.4rem; }
  .pg-name { font-size: 0.8rem; font-weight: 600; color: var(--st-text); }
  .pg-purpose { font-family: var(--st-mono); font-size: 0.6rem; color: var(--st-text-3); }
  .pg-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; font-family: var(--st-mono); font-size: 0.6rem; color: var(--st-text-3); }
  .pg-heavy { padding: 0 0.3rem; border-radius: 999px; color: var(--st-warn); border: 1px solid var(--st-warn); }
  .pg-vars { display: flex; flex-wrap: wrap; gap: 4px; padding: 0 0.55rem 0.4rem; }
  .pg-star { color: var(--st-accent); margin-right: 2px; }
  .pg-loads { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; margin-top: auto; padding: 0.35rem 0.55rem 0.45rem; border-top: 1px solid var(--st-hair); font-size: 0.66rem; color: var(--st-text-2); }
  .pg-loads label { display: inline-flex; align-items: center; gap: 4px; cursor: pointer; }
  .pg-level { display: inline-flex; align-items: center; gap: 3px; }
  .pg-off { color: var(--st-text-3); }
  .pg-ask { display: flex; align-items: center; gap: 0.4rem; padding: 0 0.5rem 0.45rem; font-size: 0.66rem; color: var(--st-text-2); }
  .pg-ask span { flex: 1; }
  .pg-go, .pg-no { font-size: 0.66rem; padding: 0.15rem 0.5rem; border-radius: var(--st-radius); cursor: pointer; }
  .pg-go { background: var(--st-accent-fill); color: var(--st-text-on-accent); border: none; }
  .pg-no { background: none; color: var(--st-text-2); border: 1px solid var(--st-hair); }
  .pl-none { margin: 12px 0; font-size: 0.74rem; color: var(--st-text-3); }
  @media (max-width: 767px) {
    .pl { grid-template-columns: minmax(0, 1fr); }
    .pl-side { position: static; flex-direction: row; overflow-x: auto; padding-bottom: 4px; }
    .pl-shelf { flex: none; border: 1px solid var(--st-hair); }
  }
</style>
