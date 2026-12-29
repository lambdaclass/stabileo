<script lang="ts">
  import InfoTip from '../InfoTip.svelte';
  import { t } from '../../lib/i18n';
  import { EIGEN_DIVISION_CHOICES, EIGEN_DIVISIONS_RECOMMENDED, type EigenDivisions } from '../../lib/engine/analysis-settings';

  let { value, onchange, usedBy = false }: { value: number; onchange: (n: EigenDivisions) => void; usedBy?: boolean } = $props();
</script>

<div class="ed" data-testid="eigen-divisions">
  <div class="ed-row">
    <span class="ed-label">{t('eigenDivisions.label')}</span>
    <InfoTip text={usedBy ? `${t('eigenDivisions.help')} ${t('eigenDivisions.usedBy')}` : t('eigenDivisions.help')} testid="eigen-divisions-help" />
  </div>
  <div class="ed-seg" role="group" aria-label={t('eigenDivisions.label')}>
    {#each EIGEN_DIVISION_CHOICES as n (n)}
      <button class:on={value === n} aria-pressed={value === n} onclick={() => onchange(n)} data-testid={`eigen-divisions-${n}`}>
        {n}{#if n === EIGEN_DIVISIONS_RECOMMENDED}<span class="ed-rec">{t('eigenDivisions.recommended')}</span>{/if}
      </button>
    {/each}
  </div>
  {#if value === 1}<p class="ed-warn" data-testid="eigen-divisions-warning">{t('eigenDivisions.oneWarn')}</p>{/if}
</div>

<style>
  .ed { display: flex; flex-direction: column; gap: 0.25rem; }
  .ed-row { display: flex; align-items: center; gap: 0.35rem; }
  .ed-label { font-size: 0.68rem; color: var(--st-text-2); }
  .ed-seg { display: grid; grid-template-columns: repeat(4, 1fr); gap: 2px; }
  .ed-seg button {
    display: flex; flex-direction: column; align-items: center; justify-content: center;
    padding: 0.25rem 0.2rem; border: 1px solid var(--st-hair-strong); border-radius: 4px; cursor: pointer;
    background: var(--st-surface-2); color: var(--st-text-2); font-size: 0.68rem; line-height: 1.2;
  }
  .ed-seg button.on { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .ed-rec { font-size: 0.52rem; opacity: 0.85; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
  .ed-warn { margin: 0.1rem 0; font-size: 0.64rem; line-height: 1.35; color: var(--st-amber-text); }
  @media (pointer: coarse) { .ed-seg button { min-height: 34px; } }
</style>
