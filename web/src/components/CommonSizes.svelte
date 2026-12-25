<script lang="ts">
  import { commonLabel, commonOfShape } from '../lib/data/common-concrete-sections';
  import type { ShapeType } from '../lib/data/section-shapes';
  import { t } from '../lib/i18n';

  interface Props { shape: ShapeType; values: Readonly<Record<string, number>>; onpick: (values: Record<string, number>) => void }
  const { shape, values, onpick }: Props = $props();

  const sizes = $derived(commonOfShape(shape));
  const chosen = (params: Readonly<Record<string, number>>) => Object.entries(params).every(([k, v]) => Math.abs((values[k] ?? NaN) - v) < 1e-9);
</script>

{#if sizes.length}
  <div class="common" role="group" aria-label={t('section.commonSizes')} data-testid="common-sizes">
    <span>{t('section.commonSizes')}</span>
    <div class="sizes">
      {#each sizes as size (commonLabel(size))}
        <button type="button" class:active={chosen(size.params)} aria-pressed={chosen(size.params)} onclick={() => onpick({ ...size.params })}>{commonLabel(size)}</button>
      {/each}
    </div>
  </div>
{/if}

<style>
  .common { display: flex; flex-direction: column; gap: 5px; margin: 2px 0 8px; font-size: 0.72rem; color: var(--st-text-2); }
  .sizes { display: flex; flex-wrap: wrap; gap: 4px; }
  button {
    min-width: 54px; min-height: 28px; padding: 3px 8px; cursor: pointer;
    font-family: var(--st-mono, monospace); font-size: 0.72rem;
    background: transparent; color: var(--st-text);
    border: 1px solid var(--st-hair); border-radius: var(--st-radius, 3px);
  }
  button:hover { background: var(--st-surface-2); }
  button.active { background: var(--st-surface-3); border-color: var(--st-interactive); }
  button:focus-visible { outline: 2px solid var(--st-value); outline-offset: 1px; }
  @media (pointer: coarse) { button { min-height: 40px; min-width: 62px; } }
</style>
