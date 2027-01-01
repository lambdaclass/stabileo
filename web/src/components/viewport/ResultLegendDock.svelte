<script lang="ts">
  /**
   * Every key to what the viewport draws, in one place: the bottom-right corner, clear of the axes
   * gizmo. The colour scales share one card, and say which is the members' and which the shells'
   * only when both are up. The side panel's "Show legends" hides the dock.
   */
  import ColourScaleLegend from '../ColourScaleLegend.svelte';
  import ShellContourLegend from './ShellContourLegend.svelte';
  import ResultDiagramLegend from './ResultDiagramLegend.svelte';
  import { t } from '../../lib/i18n';
  import { uiStore } from '../../lib/store';
</script>

{#if uiStore.showResultLegend}
  <div class="rl-dock" class:phone={uiStore.isMobile} data-testid="result-legend-dock">
    <div class="rl-card">
      <div class="rl-sec"><span class="rl-sec-label">{t('results.legendMembers')}</span><ColourScaleLegend /></div>
      {#if uiStore.is3DWorkspace}<div class="rl-sec"><span class="rl-sec-label">{t('results.legendShells')}</span><ShellContourLegend /></div>{/if}
    </div>
    {#if uiStore.is3DWorkspace}<ResultDiagramLegend />{/if}
  </div>
{/if}

<style>
  .rl-dock {
    position: absolute;
    right: 12px;
    bottom: 12px;
    display: flex;
    flex-direction: column;
    align-items: flex-end;
    gap: 6px;
    max-width: calc(100% - 24px);
    pointer-events: none;
    z-index: 6;
  }
  /* Clear of the view's own bar at the middle of its foot and of the axes at its left: 116 px and 92 px wide. */
  .rl-dock:has(:global(.diagram-legend)) { max-width: calc(50% - 78px); }
  .rl-dock.phone:has(:global(.diagram-legend)) { max-width: calc(100% - 116px); }
  .rl-card {
    display: flex;
    align-items: flex-start;
    gap: 16px;
    padding: 8px 10px;
    background: color-mix(in srgb, var(--st-surface) 88%, transparent);
    border: 1px solid color-mix(in srgb, var(--st-text) 12%, transparent);
    border-radius: 6px;
  }
  .rl-card:not(:has(:global(.cs-legend), :global(.shell-legend), :global(.cs-withheld))),
  .rl-sec:not(:has(:global(.cs-legend), :global(.shell-legend), :global(.cs-withheld))) { display: none; }
  .rl-sec { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
  .rl-sec-label { display: none; font-size: 0.68rem; font-weight: 600; color: var(--st-text-2); }
  .rl-card:has(:global(.cs-legend)):has(:global(.shell-legend)) .rl-sec-label { display: block; }
  .rl-dock :global(:is(.cs-legend, .cs-withheld, .shell-legend, .diagram-legend)) { position: static; }
  .rl-card :global(.shell-legend) { background: none; border: none; padding: 0; }
  .rl-card :global(.cs-withheld) { background: none; padding: 0 0 0 8px; }
</style>
