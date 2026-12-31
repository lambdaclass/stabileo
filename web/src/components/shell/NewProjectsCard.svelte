<script lang="ts">
  import { t } from '../../lib/i18n';
  import InfoTip from '../InfoTip.svelte';

  /** What new projects start with, beside what this one has: the only place where one becomes the other. */
  let { now, same, action, onuse, onclear, testid }: {
    now: string; same: boolean; action: string; onuse: () => void; onclear?: () => void; testid: string;
  } = $props();
</script>

<div class="np" data-testid={testid}>
  <span class="np-label">{t('projectUnits.newProjects')}<InfoTip text={t('projectUnits.newProjectsTip')} /></span>
  <span class="np-now" data-testid="{testid}-now">{now}</span>
  {#if same}
    <span class="np-same" data-testid="{testid}-same">{t('projectUnits.sameAsNew')}</span>
  {:else}
    <button type="button" class="np-btn" onclick={onuse} data-testid="{testid}-use">{action}</button>
  {/if}
  {#if onclear}<button type="button" class="np-btn np-quiet" onclick={onclear} data-testid="{testid}-clear">{t('projectUnits.clearNew')}</button>{/if}
</div>

<style>
  .np {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 6px 12px;
    margin-top: 16px;
    padding: 9px 12px;
    background: var(--st-surface-2);
    border: 1px solid var(--st-hair);
    border-radius: var(--st-radius);
    font-size: 0.76rem;
  }
  .np-label { display: inline-flex; align-items: center; gap: 4px; color: var(--st-text-2); }
  .np-now { flex: 1; min-width: 120px; color: var(--st-text); }
  .np-same { color: var(--st-text-3); font-size: 0.72rem; }
  .np-btn {
    min-height: 28px;
    padding: 4px 10px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    color: var(--st-text);
    font: inherit;
    font-size: 0.74rem;
    cursor: pointer;
  }
  .np-btn:hover { background: var(--st-surface-3); }
  .np-quiet { background: none; border-color: transparent; color: var(--st-text-2); }
  @media (pointer: coarse) { .np-btn { min-height: 40px; } }
</style>
