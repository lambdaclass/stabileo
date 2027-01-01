<script lang="ts">
  import { t } from '../../lib/i18n';
  import { uiStore } from '../../lib/store';
  import { diagramSides, sidedDiagrams } from '../../lib/store/diagram-sides.svelte';
  import InfoTip from '../InfoTip.svelte';
</script>

<div class="dsc" role="group" aria-label={t('config.invertDiagrams')}>
  <span class="dsc-name">{t('config.invertDiagrams')}<InfoTip text={t('config.tip.invertDiagrams')} /></span>
  <div class="dsc-chips">
    {#each sidedDiagrams(uiStore.is3DWorkspace) as d (d)}
      <button type="button" class="dsc-chip" class:on={diagramSides.isInverted(d)} aria-pressed={diagramSides.isInverted(d)}
        data-testid="invert-{d}" onclick={() => diagramSides.setInverted(d, !diagramSides.isInverted(d))}>{t(`results.${d}`)}</button>
    {/each}
  </div>
</div>

<style>
  .dsc { display: flex; flex-direction: column; gap: 0.35rem; }
  .dsc-chips { display: flex; flex-wrap: wrap; gap: 0.35rem; }
  .dsc-chip {
    min-height: 26px;
    padding: 2px 10px;
    font: inherit;
    font-size: 0.75rem;
    color: var(--st-text-2);
    background: var(--st-surface-3);
    border: 1px solid var(--st-border);
    border-radius: var(--st-radius);
    cursor: pointer;
  }
  .dsc-chip.on { color: var(--st-interactive); border-color: var(--st-interactive); }
  @media (pointer: coarse) { .dsc-chip { min-height: 44px; } }
</style>
