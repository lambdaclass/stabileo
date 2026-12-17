<script lang="ts">
  /**
   * The PRO example gallery, under Project › New model.
   *
   * Each card shows the model, what it is for and its size, with a warning on the heavy ones; what it
   * holds and what to look at once it is solved are behind its mark. Loading one replaces the open model, so when
   * a model is open the card asks first, in place: one more click, and no dialog to lose.
   */
  import { t } from '../../lib/i18n';
  import { modelStore } from '../../lib/store';
  import InfoTip from '../InfoTip.svelte';
  import ExamplePreview from '../library/ExamplePreview.svelte';
  import { isHeavyExample, type ProExample, type ProExampleGroup } from '../../lib/data/pro-examples';

  type Props = { groups: ProExampleGroup[]; onLoad: (ex: ProExample) => void; replaces?: () => boolean };
  let { groups, onLoad, replaces = () => true }: Props = $props();

  let asking = $state<string | null>(null);
  const hasModel = () => modelStore.nodes.size > 0 || modelStore.elements.size > 0;

  function choose(ex: ProExample) {
    if (hasModel() && replaces() && asking !== ex.id) { asking = ex.id; return; }
    asking = null;
    onLoad(ex);
  }
</script>

<div class="pg" data-testid="pp-gallery">
  {#each groups as g (g.group)}
    <div class="pg-group">{g.title}</div>
    {#each g.examples as ex (ex.id)}
      <div class="pg-card" class:asking={asking === ex.id} data-example={ex.id}>
        <button class="pp-ex" onclick={() => choose(ex)} aria-expanded={asking === ex.id}>
          <span class="pg-thumb"><ExamplePreview id={ex.id} /></span>
          <span class="pg-text">
          <span class="pg-name">{t(ex.nameKey)}</span>
          <span class="pg-purpose">{t(ex.purposeKey)}</span>
          <span class="pg-meta">
            {ex.stats.nodes} {t('pro.stats.nodes')} · {ex.stats.members} {t('pro.stats.members')}
            {#if ex.stats.shells}· {ex.stats.shells} {t('pro.stats.shells')}{/if}
            {#if __PUBLIC_FEATURES__.proPlatesUnified}
              {#if ex.stats.plates}· {ex.stats.plates} {t('pro.stats.plates')}{/if}
            {/if}
            {#if isHeavyExample(ex)}<span class="pg-heavy">{t('pro.stats.heavy')}</span>{/if}
          </span>
          </span>
        </button>
        <span class="pg-info"><InfoTip label={t(ex.nameKey)} text={`${t(ex.descKey)} ${t('pro.examples.look')}: ${t(ex.lookKey)}`} testid="pg-info-{ex.id}" /></span>
        {#if asking === ex.id}
          <div class="pg-ask" data-testid="pp-example-confirm">
            <span>{t('pro.examples.replaceAsk')}</span>
            <button class="pg-go" onclick={() => choose(ex)}>{t('pro.examples.load')}</button>
            <button class="pg-no" onclick={() => (asking = null)}>{t('pro.examples.cancel')}</button>
          </div>
        {/if}
      </div>
    {/each}
  {/each}
</div>

<style>
  .pg {
    display: grid;
    grid-template-columns: repeat(auto-fill, minmax(min(220px, 100%), 1fr));
    gap: 8px;
  }

  .pg-group {
    grid-column: 1 / -1;
    margin-top: 6px;
    border-radius: var(--st-radius);
    font-family: var(--st-mono);
    font-size: 0.6rem;
    letter-spacing: 0.11em;
    text-transform: uppercase;
    color: var(--st-text-3);
    padding: 0.4rem 0.5rem 0.2rem;
    background: var(--st-surface-2);
  }

  .pg-card { position: relative; border: 1px solid var(--st-hair); border-radius: var(--st-radius); overflow: hidden; }
  .pg-card:hover { border-color: var(--st-hair-strong); }
  .pg-info { position: absolute; top: 4px; right: 4px; display: inline-flex; border-radius: 50%; background: var(--st-surface); }
  .pg-card.asking { background: var(--st-surface-3); }

  .pp-ex {
    display: flex;
    flex-direction: column;
    width: 100%;
    text-align: left;
    background: none;
    border: none;
    padding: 0;
    cursor: pointer;
  }

  .pp-ex:hover { background: var(--st-surface-3); }
  .pg-thumb { width: 100%; overflow: hidden; border-bottom: 1px solid var(--st-hair); }
  .pg-text { display: flex; flex-direction: column; gap: 0.2rem; min-width: 0; padding: 0.45rem 0.55rem 0.55rem; }
  .pg-name { font-size: 0.8rem; font-weight: 600; color: var(--st-text); }
  .pg-purpose { font-family: var(--st-mono); font-size: 0.6rem; color: var(--st-text-3); }
  .pg-meta { display: flex; flex-wrap: wrap; align-items: center; gap: 0.3rem; font-family: var(--st-mono); font-size: 0.6rem; color: var(--st-text-3); }
  .pg-heavy { padding: 0 0.3rem; border-radius: 999px; color: var(--st-warn); border: 1px solid var(--st-warn); }

  .pg-ask { display: flex; align-items: center; gap: 0.4rem; padding: 0 0.5rem 0.45rem; font-size: 0.66rem; color: var(--st-text-2); }
  .pg-ask span { flex: 1; }
  .pg-go, .pg-no { font-size: 0.66rem; padding: 0.15rem 0.5rem; border-radius: var(--st-radius); cursor: pointer; }
  .pg-go { background: var(--st-accent-fill); color: var(--st-text-on-accent); border: none; }
  .pg-no { background: none; color: var(--st-text-2); border: 1px solid var(--st-hair); }
</style>
