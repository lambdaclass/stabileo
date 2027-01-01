<script lang="ts">
  import { t } from '../../lib/i18n';
  import { resultsStore } from '../../lib/store';
  import { diagramSides, hasSide } from '../../lib/store/diagram-sides.svelte';
  import InfoTip from '../InfoTip.svelte';

  const shown = $derived(resultsStore.diagramType);
</script>

{#if hasSide(shown)}
  <label class="ids-check">
    <input type="checkbox" checked={diagramSides.isInverted(shown)} data-testid="invert-diagram"
      onchange={(e) => { if (hasSide(shown)) diagramSides.setInverted(shown, e.currentTarget.checked); }} />
    <span>{t('results.invertDiagram')}<InfoTip text={t('results.invertDiagramTip')} /></span>
  </label>
{/if}

<style>
  .ids-check {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    font-size: 0.8rem;
    color: var(--st-text-2);
    cursor: pointer;
  }
  .ids-check input { margin: 0; flex: none; accent-color: var(--st-accent); }
</style>
