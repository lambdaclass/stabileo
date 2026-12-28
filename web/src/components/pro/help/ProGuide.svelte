<script lang="ts">
  import { uiStore } from '../../../lib/store';
  import { t } from '../../../lib/i18n';
  import { examplesUi } from '../../../lib/store/examples-ui.svelte';

  let { onclose }: { onclose: () => void } = $props();

  const STEPS = ['grid', 'elements', 'materials', 'supports', 'loads', 'diagnostics', 'results'] as const;

  function open(tab: (typeof STEPS)[number]) {
    uiStore.proActiveTab = tab;
    uiStore.proPanelVisible = true;
    onclose();
  }

  function library(view: 'examples' | 'tutorials') {
    examplesUi.open(view);
    onclose();
  }
</script>

<section class="pg" data-testid="pro-guide">
  <p class="pg-lede">{t('help.guide.lede')}</p>
  <ol class="pg-steps">
    {#each STEPS as step, i (step)}
      <li class="pg-step">
        <span class="pg-n">{i + 1}</span>
        <span class="pg-text"><b>{t(`help.guide.${step}`)}</b><span>{t(`help.guide.${step}Desc`)}</span></span>
        <button type="button" class="pg-open" onclick={() => open(step)} data-testid="pro-guide-{step}">{t('help.guide.open')}</button>
      </li>
    {/each}
  </ol>
  <div class="pg-links">
    <button type="button" class="pg-link" onclick={() => library('examples')} data-testid="pro-guide-examples">{t('help.guide.examples')} →</button>
    <button type="button" class="pg-link" onclick={() => library('tutorials')} data-testid="pro-guide-tutorials">{t('appShell.tutorials')} →</button>
  </div>
</section>

<style>
  .pg { display: flex; flex-direction: column; gap: 10px; font-size: 0.8rem; color: var(--st-text-2); }
  .pg-lede { margin: 0; color: var(--st-text-2); }
  .pg-steps { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
  .pg-step { display: grid; grid-template-columns: 22px minmax(0, 1fr) auto; gap: 10px; align-items: center; padding: 6px 4px; border-bottom: 1px solid var(--st-hair); }
  .pg-n { font-family: var(--st-mono); font-size: 0.74rem; color: var(--st-accent); text-align: center; }
  .pg-text { display: flex; flex-direction: column; gap: 1px; }
  .pg-text b { color: var(--st-text); font-weight: 600; }
  .pg-open { padding: 3px 10px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface-2); color: var(--st-text-2); font: inherit; font-size: 0.74rem; cursor: pointer; }
  .pg-open:hover { border-color: var(--st-accent); color: var(--st-text); }
  .pg-links { display: flex; gap: 14px; }
  .pg-link { padding: 0; border: none; background: none; color: var(--st-accent); font: inherit; cursor: pointer; }
</style>
