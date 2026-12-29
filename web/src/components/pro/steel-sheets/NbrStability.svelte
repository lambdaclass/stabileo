<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { directAnalysis } from '../../../lib/store/direct-analysis.svelte';
  import { stabilityForces, usesNbrStability } from '../../../lib/store/steel-demand-basis';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import { resultsStore } from '../../../lib/store';
  import Tip from './Tip.svelte';

  const own = $derived(directAnalysis.settings.method === 'nbr8800');
  const sway = $derived(own ? directAnalysis.result?.sway : undefined);
  const unstable = $derived(own ? [...(directAnalysis.result?.info.values() ?? [])].filter((i) => !i.stable || !i.converged).length : 0);
  const used = $derived(stabilityForces() !== null);

  async function run() {
    directAnalysis.settings.method = 'nbr8800';
    await directAnalysis.run();
    if (stabilityForces()) await steelSheets.verify();
  }
</script>

{#if usesNbrStability()}
  <div class="ns" data-testid="nbr-stability">
    <span class="ns-t">{t('nbr88.stab.title')} <Tip text={t('nbr88.stab.hint')} /></span>
    <button type="button" class="pk-btn" disabled={directAnalysis.running || steelSheets.busy || !resultsStore.results3D} onclick={run} data-testid="nbr-stability-run">{directAnalysis.running ? t('direct.running') : t('direct.run')}</button>
    {#if own && directAnalysis.error}
      <p class="ns-w">{directAnalysis.error === 'noCombinations' ? t('direct.noCombinations') : directAnalysis.error}</p>
    {:else if sway && !directAnalysis.fresh && !directAnalysis.running}
      <p class="ns-w" data-testid="nbr-stability-stale">{t('direct.stale')}</p>
    {:else if sway}
      <p data-testid="nbr-stability-class">{tp(`nbr88.stab.class.${sway.class}`, { r: Number.isFinite(sway.ratio) ? sway.ratio.toFixed(2) : '∞' })}</p>
      {#if unstable > 0}<p class="ns-w">{tp('direct.unstable', { n: unstable })}</p>{/if}
    {/if}
    <p class="ns-b" data-testid="nbr-stability-basis">{t(used ? 'nbr88.stab.used' : 'nbr88.stab.none')}</p>
  </div>
{/if}

<style>
  .ns { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 8px; font-size: 0.7rem; color: var(--st-text-2); }
  .ns-t { font-weight: 600; }
  .ns p { width: 100%; margin: 0; }
  .ns-w { color: var(--st-warn, var(--st-text)); }
  .ns-b { color: var(--st-text-3); }
</style>
