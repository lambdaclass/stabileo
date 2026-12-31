<script lang="ts">
  import { shellUnit, toShell } from '../../lib/store/display-units.svelte';
  import { currentShellContourField, shellStressInputs } from '../../lib/store/shell-contour';
  // Shell contour legend (CP2). Floats over the 3D viewport while a shell
  // contour colour map is active. Computes its own min/max from the shell
  // results so it never writes back into the results store, and samples the
  // SAME colour functions the contour uses so the gradient matches exactly.
  import { resultsStore, modelStore, uiStore } from '../../lib/store';
  import { toDisplay, unitLabel } from '../../lib/utils/units';
  import { contourOptions } from '../../lib/store/contour-options.svelte';
  import { t, tp } from '../../lib/i18n';
  import ContourLegend from './ContourLegend.svelte';
  import { shellComponentLabelKey, shellComponentMeta, shellComponentStats } from '../../lib/engine/shell-stress';
  import { isolineLevels, isolineValueText } from '../../lib/three/shell-isolines';

  // Shell contour mode is selected (regardless of whether data exists).
  const shellMode = $derived(
    resultsStore.diagramType === 'colorMap'
    && (resultsStore.colorMapKind === 'shellVonMises'
      || resultsStore.colorMapKind === 'shellBending'
      /* The combined stress view paints shells too, unless that kind is off —
         and a painted field with no scale beside it is a picture of nothing. */
      || (resultsStore.colorMapKind === 'stress' && resultsStore.stressShowShells)),
  );
  const hasData = $derived(
    !!(resultsStore.results3D?.plateStresses?.length || resultsStore.results3D?.quadStresses?.length),
  );
  const active = $derived(shellMode && hasData);
  /*
   * "No shell results" is news only when shells were asked for: a shell map, or the combined
   * stress view on a model that has shells. On a model of bars the combined view paints the bars,
   * and a card saying there is nothing to contour sat beside them.
   */
  const modelHasShells = $derived((modelStore.model.plates?.size ?? 0) + (modelStore.model.quads?.size ?? 0) > 0);
  const sayEmpty = $derived(shellMode && !hasData && (resultsStore.colorMapKind !== 'stress' || modelHasShells));

  const meta = $derived(shellComponentMeta(resultsStore.shellContourComponent));

  const allShells = $derived.by(() => {
    const r = resultsStore.results3D;
    if (!r) return [];
    const inputs = shellStressInputs(r, resultsStore.shellContourComponent);
    return [...inputs.plates, ...inputs.quads];
  });

  // The same field the shells are painted from, so the scale reads what they show.
  const range = $derived.by(() => {
    void contourOptions.signature;
    return currentShellContourField()?.range ?? { min: 0, max: 0 };
  });
  const bands = $derived(contourOptions.bands);

  // Honest status of the selected component for THIS result set.
  const stat = $derived(shellComponentStats(allShells)[resultsStore.shellContourComponent]);

  /** Plate stresses come in kN/m²; they are shown in the stress unit the bars' scale uses, so one card reads in one unit. */
  const isStress = $derived(meta.unit === 'kN/m²');
  const shown = (v: number) => (isStress ? toDisplay(v / 1000, 'stress', uiStore.unitSystem) : meta.unit === 'kN·m/m' ? toShell(v, 'moment') : v);
  const unit = $derived(isStress ? unitLabel('stress', uiStore.unitSystem) : meta.unit === 'kN·m/m' ? shellUnit('moment') : meta.unit);

  function fmt(v: number): string {
    if (v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1e4 || a < 1e-2) return v.toExponential(1);
    return v.toFixed(a >= 100 ? 0 : 1);
  }

  const mid = $derived((range.min + range.max) / 2);
  // The levels the isolines follow, in the unit read here: the same the painter draws.
  const levels = $derived(contourOptions.style === 'fill' ? [] : isolineLevels(shown(range.min), shown(range.max), bands));
  const step = $derived(levels.length > 1 ? levels[1]! - levels[0]! : null);
  const footer = $derived(
    unit + (!contourOptions.auto ? ` · ${t('contour.fixedRange')}` : '') + (contourOptions.at === 'centre' ? ` · ${t('contour.atCentre')}` : '')
      + (step !== null ? ` · ${tp('contour.isolineStep', { step: isolineValueText(step) })}` : ''),
  );
</script>

{#if sayEmpty}
  <div class="shell-legend shell-legend-empty" role="status">
    <div class="legend-title">{t(shellComponentLabelKey(meta.key))}</div>
    <div class="legend-unavailable">{t('results.shellContourUnavailable')}</div>
  </div>
{:else if active && stat?.status === 'negligible'}
  <div class="shell-legend shell-legend-flat" role="status">
    <div class="legend-title">{t(shellComponentLabelKey(meta.key))} <span class="legend-unit-inline">[{unit}]</span></div>
    <div class="legend-flat-note">{t('results.shellContourNegligible')}</div>
    <div class="legend-flat-range">{t('shell.peak')} ≈ {fmt(shown(stat.peak))} {unit}</div>
  </div>
{:else if active && stat?.status === 'uniform'}
  <div class="shell-legend" role="img" aria-label={t('shell.legend')}>
    <div class="legend-title">{t(shellComponentLabelKey(meta.key))} <span class="legend-unit-inline">[{unit}]</span></div>
    <div class="legend-flat-note">{t('results.shellContourUniform').replace('{v}', fmt(shown(mid)) + ' ' + unit)}</div>
    <div class="legend-unit">{footer}</div>
  </div>
{:else if active}
  <ContourLegend title={t(shellComponentLabelKey(meta.key))} {unit} min={shown(range.min)} max={shown(range.max)} {bands} {footer} {levels} ariaLabel={t('shell.legend')} />
{/if}

<style>
  .shell-legend {
    position: absolute;
    right: 12px;
    bottom: 64px;
    background: color-mix(in srgb, var(--st-surface) 88%, transparent);
    border: 1px solid color-mix(in srgb, var(--st-text) 12%, transparent);
    border-radius: 6px;
    padding: 8px 10px;
    color: var(--st-text);
    font-size: 11px;
    pointer-events: none;
    z-index: 20;
    user-select: none;
  }
  .legend-title { font-weight: 600; margin-bottom: 6px; text-align: center; }
  .legend-unit { margin-top: 5px; text-align: center; opacity: 0.7; }
  .legend-unit-inline { font-weight: 400; opacity: 0.6; font-size: 10px; }
  .legend-unavailable { font-size: 10px; opacity: 0.75; max-width: 140px; line-height: 1.3; }
  .shell-legend-empty { border-color: rgba(255, 179, 71, 0.5); }
  .shell-legend-flat { border-color: rgba(120, 140, 170, 0.5); }
  .legend-flat-note { font-size: 10px; opacity: 0.85; max-width: 150px; line-height: 1.35; }
  .legend-flat-range { font-size: 10px; opacity: 0.6; margin-top: 4px; font-variant-numeric: tabular-nums; }
</style>
