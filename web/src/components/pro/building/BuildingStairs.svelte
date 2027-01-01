<script lang="ts">
  import { dimSaid, dimText, lengthSaid, unitQ } from '../../../lib/store/display-units.svelte';
  import { heightValue } from '../../../lib/axes/plan-names';
  import UnitInput from '../../UnitInput.svelte';
  import InfoTip from '../../InfoTip.svelte';
  /**
   * Stairs and ramps, one tool: the walking line is drawn on the plan, each side a flight of steps
   * or a stretch of ramp, each corner a landing, from one storey to another. The panel shows the
   * stair being drawn in section as it grows: its levels at the foot and the head, each riser, each
   * slope, and its pieces in order, where a flight's risers can be set by hand. The stairs already
   * placed are listed below, each to edit again, and designed in the desk's editor.
   */
  import { t, tp } from '../../../lib/i18n';
  import StairsEditor from '../desk/stairs/StairsEditor.svelte';
  import { planDraw } from '../../../lib/store/plan-draw.svelte';
  import StairPreview from './StairPreview.svelte';
  import BuildingStairList from './BuildingStairList.svelte';
  import { buildingView } from '../../../lib/store/building-view.svelte';

  const st = planDraw.stair;
  const c = $derived(planDraw.circulation);

</script>

<section class="pk-card" data-testid="building-stairs">
  <div class="bs-mode" role="radiogroup" aria-label={t('building.stairs.how')}>
    {#each [false, true] as v (v)}<button class:on={st.asLoads === v} role="radio" aria-checked={st.asLoads === v} onclick={() => (st.asLoads = v)} title={t(v ? 'building.stairs.asLoadsHint' : 'building.stairs.asPlatesHint')} data-testid="building-stair-as-{v ? 'loads' : 'plates'}">{t(v ? 'building.stairs.asLoads' : 'building.stairs.asPlates')}</button>{/each}
  </div>
  <label class="bs-view" title={t('building.stairs.showStepsHint')}><input type="checkbox" checked={buildingView.stairs === 'steps'} onchange={(e) => (buildingView.stairs = e.currentTarget.checked ? 'steps' : 'ramp')} data-testid="building-stair-show-steps" /> {t('building.stairs.showSteps')}</label>
  <div class="bs-grid">
    <label>{t('planDraw.stairWidth')} ({unitQ('sectionDim')})<UnitInput value={st.width} qty="sectionDim" unit={false} onchange={(v) => { if (v > 0) st.width = v; }} testid="building-stair-width" /></label>
    <label>{t('planDraw.riser')} ({unitQ('sectionDim')})<UnitInput value={st.riserTarget} qty="sectionDim" unit={false} onchange={(v) => { if (v > 0) st.riserTarget = v; }} testid="building-stair-riser" /></label>
    <label title={t('building.stairs.firstRiserHint')}>{t('building.stairs.firstRiser')} ({unitQ('sectionDim')})<UnitInput value={st.firstRiser ?? NaN} qty="sectionDim" unit={false} onchange={(v) => (st.firstRiser = v)} onempty={() => (st.firstRiser = null)} placeholder="—" testid="building-stair-first" /></label>
    <label title={t('building.stairs.lastRiserHint')}>{t('building.stairs.lastRiser')} ({unitQ('sectionDim')})<UnitInput value={st.lastRiser ?? NaN} qty="sectionDim" unit={false} onchange={(v) => (st.lastRiser = v)} onempty={() => (st.lastRiser = null)} placeholder="—" testid="building-stair-last" /></label>
    <label title={t('building.stairs.maxSlopeHint')}>{t('building.stairs.maxSlope')} (%)<input type="number" min="2" max="25" step="1" value={Math.round(st.maxSlope * 100)} onchange={(e) => { const v = Number(e.currentTarget.value); if (v > 0) st.maxSlope = v / 100; }} data-testid="building-stair-slope" /></label>
    <label title={t('building.stairs.liveHint')}>{t('building.stairs.live')} ({unitQ('areaLoad')})<UnitInput value={st.live} qty="areaLoad" unit={false} onchange={(v) => { if (v >= 0) st.live = v; }} testid="building-stair-live" /></label>
    <label>{t('building.stairs.waist')} ({unitQ('sectionDim')})<UnitInput value={st.waist} qty="sectionDim" unit={false} onchange={(v) => { if (v > 0) st.waist = v; }} testid="building-stair-waist" /></label>
  </div>

  {#if c && c.layout.flights.length}
    <StairPreview layout={c.layout} zFrom={c.spec.zFrom} zTo={c.spec.zTo} testid="building-stair-preview" />
    <div class="bs-chips" data-testid="building-stair-pieces">
      <span class="bs-chip">{t('building.stairs.foot')} · {lengthSaid(heightValue(c.spec.zFrom))}</span>
      {#each c.layout.flights as f, i (i)}
        <span class="bs-chip" class:ramp={f.kind === 'ramp'}>
          {#if f.kind === 'stairs'}
            {tp('building.stairs.flight', { n: i + 1 })} ·
            <input class="bs-n" type="number" min="1" value={f.risers} onchange={(e) => { const v = Math.round(Number(e.currentTarget.value)); if (Number.isFinite(v) && v >= 1) st.risers = { ...st.risers, [f.index]: v }; else e.currentTarget.value = String(f.risers); }} aria-label={tp('building.stairs.risersOf', { n: i + 1 })} data-testid="building-stair-risers-{i}" />
            × {dimText(f.riser ?? 0)} / {dimSaid(f.tread ?? 0)}
          {:else}
            {tp('building.stairs.ramp', { n: i + 1 })} · {((f.slope ?? 0) * 100).toFixed(1)} %
          {/if}
        </span>
        {#if i < c.layout.landings.length}<span class="bs-chip bs-land">{tp('building.stairs.landing', { n: i + 1 })} · {lengthSaid(heightValue(c.layout.landings[i]!.z))}</span>{/if}
      {/each}
      <span class="bs-chip">{t('building.stairs.head')} · {lengthSaid(heightValue(c.spec.zTo))}</span>
    </div>
    {#each c.layout.issues as is, i (i)}<p class="pk-warn" data-testid="building-stair-issue">{tp(`building.stairs.issue.${is.kind}`, { n: ('flight' in is ? is.flight : 0) + 1, v: 'value' in is ? (is.kind === 'slopeSteep' ? `${(is.value * 100).toFixed(1)} %` : dimSaid(is.value)) : '' })}</p>{/each}
  {:else}
    <p class="pk-hint">{t('building.stairs.previewHint')}</p>
  {/if}
</section>

<BuildingStairList />

<details class="pk-card">
  <summary class="pk-heading">{t('building.stairs.design')}<InfoTip text={t('building.stairs.hint')} /></summary>
  <StairsEditor />
</details>

<style>
  .bs-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(7.5rem, 1fr)); gap: 6px; margin: 4px 0 6px; }
  .bs-grid label { display: flex; flex-direction: column; gap: 2px; font-size: 0.68rem; color: var(--st-text-2); }
  .bs-grid :global(input) { font-size: 0.72rem; }
  .bs-chips { display: flex; flex-wrap: wrap; gap: 3px; margin: 4px 0; }
  .bs-chip { display: inline-flex; align-items: center; gap: 3px; padding: 1px 6px; font-size: 0.64rem; border-radius: 10px; border: 1px solid var(--st-hair-strong); background: var(--st-surface); color: var(--st-text-2); }
  .bs-chip.ramp { border-style: dashed; }
  .bs-land { color: var(--st-text-3); }
  .bs-n { width: 3.4em; min-width: 0; padding: 0 2px; font: inherit; text-align: center; line-height: 1.3; }
  details > summary { cursor: pointer; }
  .bs-mode { display: inline-flex; gap: 2px; padding: 2px; margin: 0 0 4px; border-radius: 4px; background: var(--st-surface-2); }
  .bs-mode button { border: none; background: none; color: var(--st-text-2); font-size: 0.68rem; padding: 2px 8px; border-radius: 3px; cursor: pointer; }
  .bs-mode button.on { background: var(--st-surface-3); color: var(--st-text); }
  .bs-view { display: flex; align-items: center; gap: 4px; font-size: 0.66rem; color: var(--st-text-2); margin: 0 0 4px; }
</style>
