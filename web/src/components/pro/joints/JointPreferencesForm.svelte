<script lang="ts">
  /**
   * What the program sizes a joint for and from: the aim, the shares of strength it may and should use, and
   * the stock it takes sizes from, with how many of each a project may mix.
   */
  import { t } from '../../../lib/i18n';
  import { BOLT_DIAMETERS } from '../../../lib/joint-study/connections';
  import { BOLT_GRADES } from '../../../lib/connection/bolted-joint';
  import { ANCHOR_SERIES, LEG_SERIES, PLATE_SERIES, type DesignObjective, type JointPreferences } from '../../../lib/joint-study/design/preferences';
  import Segmented from './Segmented.svelte';

  let { prefs, onchange, disabled = false }: { prefs: JointPreferences; onchange: (next: JointPreferences) => void; disabled?: boolean } = $props();

  const set = (patch: Partial<JointPreferences>) => onchange({ ...prefs, ...patch });
  /** A size toggled in or out of a stock that keeps at least one. */
  const toggle = (stock: readonly number[], size: number) => {
    const next = stock.includes(size) ? stock.filter((s) => s !== size) : [...stock, size].sort((a, b) => a - b);
    return next.length ? next : [...stock];
  };
  const counts = (n: number) => Array.from({ length: n }, (_, k) => k + 1);
</script>

<fieldset class="jpf" {disabled} data-testid="joint-preferences">
  <div class="jpf-row">
    <span class="jpf-label">{t('jointDesign.objective')}</span>
    <Segmented value={prefs.objective} options={(['cost', 'weight', 'bolts'] as const).map((v) => ({ value: v, label: t(`jointDesign.objective.${v}`), title: t(`jointDesign.objective.${v}.hint`) }))} onchange={(v) => set({ objective: v as DesignObjective })} testid="joint-pref-objective" />
  </div>
  <div class="jpf-row">
    <label class="jpf-label" for="jpf-target" title={t('jointDesign.target.hint')}>{t('jointDesign.target')}</label>
    <input id="jpf-target" class="jpf-num" type="number" min="0.5" max="1" step="0.05" value={prefs.target} onchange={(e) => { const v = Number(e.currentTarget.value); if (v >= 0.5 && v <= 1) set({ target: v, floor: Math.min(prefs.floor, v) }); else e.currentTarget.value = String(prefs.target); }} data-testid="joint-pref-target" />
  </div>
  <div class="jpf-row">
    <label class="jpf-label" for="jpf-floor" title={t('jointDesign.floor.hint')}>{t('jointDesign.floor')}</label>
    <input id="jpf-floor" class="jpf-num" type="number" min="0" max={prefs.target} step="0.05" value={prefs.floor} onchange={(e) => { const v = Number(e.currentTarget.value); if (v >= 0 && v <= prefs.target) set({ floor: v }); else e.currentTarget.value = String(prefs.floor); }} data-testid="joint-pref-floor" />
  </div>
  <div class="jpf-row">
    <label class="jpf-label" for="jpf-grade">{t('jointDesign.grade')}</label>
    <select id="jpf-grade" value={prefs.grade} onchange={(e) => set({ grade: e.currentTarget.value as JointPreferences['grade'] })} data-testid="joint-pref-grade">
      {#each BOLT_GRADES as g (g)}<option value={g}>{g}</option>{/each}
    </select>
  </div>
  {@render stock(t('jointDesign.diameters'), BOLT_DIAMETERS, prefs.diameters, (d) => `M${d}`, (s) => set({ diameters: s }), 'diameters', prefs.maxDiameters, (n) => set({ maxDiameters: n }))}
  {@render stock(t('jointDesign.thicknesses'), PLATE_SERIES, prefs.thicknesses, (v) => `${v}`, (s) => set({ thicknesses: s }), 'thicknesses', prefs.maxThicknesses, (n) => set({ maxThicknesses: n }))}
  {@render stock(t('jointDesign.legs'), LEG_SERIES, prefs.legs, (v) => `${v}`, (s) => set({ legs: s }), 'legs', null, null)}
  {@render stock(t('jointDesign.anchors'), ANCHOR_SERIES, prefs.anchorDiameters, (d) => `M${d}`, (s) => set({ anchorDiameters: s }), 'anchors', null, null)}
</fieldset>

{#snippet stock(label: string, all: readonly number[], chosen: readonly number[], name: (v: number) => string, onset: (s: number[]) => void, key: string, most: number | null, onmost: ((n: number) => void) | null)}
  <div class="jpf-stock">
    <span class="jpf-label">{label}</span>
    <div class="jpf-chips" role="group" aria-label={label} data-testid="joint-pref-{key}">
      {#each all as v (v)}
        <button type="button" class="jpf-chip" class:on={chosen.includes(v)} aria-pressed={chosen.includes(v)} onclick={() => onset(toggle(chosen, v))} data-value={v}>{name(v)}</button>
      {/each}
    </div>
    {#if most !== null && onmost}
      <label class="jpf-most" title={t('jointDesign.most.hint')}>{t('jointDesign.most')}
        <select value={most} onchange={(e) => onmost(Number(e.currentTarget.value))} data-testid="joint-pref-{key}-most">
          {#each counts(Math.min(4, all.length)) as n (n)}<option value={n}>{n}</option>{/each}
        </select>
      </label>
    {/if}
  </div>
{/snippet}

<style>
  .jpf { border: 0; padding: 0; margin: 0; display: flex; flex-direction: column; gap: 8px; min-width: 0; }
  .jpf-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .jpf-label { font-size: 0.72rem; color: var(--st-text-2); min-width: 9em; }
  .jpf-num { width: 5em; font: inherit; font-size: 0.76rem; font-variant-numeric: tabular-nums; }
  .jpf-stock { display: flex; flex-direction: column; gap: 4px; }
  .jpf-chips { display: flex; flex-wrap: wrap; gap: 4px; }
  .jpf-chip { font: inherit; font-size: 0.72rem; font-variant-numeric: tabular-nums; padding: 1px 8px; border: 1px solid var(--st-hair-strong); border-radius: 10px; background: var(--st-surface-2); color: var(--st-text-3); cursor: pointer; }
  .jpf-chip.on { border-color: var(--st-accent); background: var(--st-surface-3); color: var(--st-text); font-weight: 600; }
  .jpf-chip:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  .jpf-most { display: inline-flex; align-items: center; gap: 6px; font-size: 0.7rem; color: var(--st-text-3); }
  .jpf:disabled { opacity: 0.7; }
</style>
