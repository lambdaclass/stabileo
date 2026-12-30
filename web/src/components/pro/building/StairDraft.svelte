<script lang="ts">
  import { dimSaid, dimText, unitQ } from '../../../lib/store/display-units.svelte';
  import UnitInput from '../../UnitInput.svelte';
  /**
   * A stair already placed, edited again: its width, risers, finishes, steepest ramp, waist, live
   * load and whether it is modeled or put on its supports as loads. The section follows the values
   * as they are typed; «Apply» lays the stair out again with them (`editCirculation`).
   */
  import { t, tp } from '../../../lib/i18n';
  import { layoutCirculation, type CirculationSpec } from '../../../lib/model/building/circulation';
  import type { StoredCirculation } from '../../../lib/model/building/circulation-on-plan';
  import type { CirculationEdit } from '../../../lib/model/building/element-edits';
  import StairPreview from './StairPreview.svelte';
  import { LANDING_RESTS, type LandingRest } from '../../../lib/model/building/landing-rest';

  let { name, circulation, waist, onapply }: { name: string; circulation: StoredCirculation; waist: number; onapply: (c: CirculationEdit) => void } = $props();

  const initial = () => ({
    width: circulation.width, riserTarget: circulation.riserTarget ?? 0.175, maxSlope: circulation.maxSlope ?? 0.08,
    firstRiser: circulation.firstRiser ?? null, lastRiser: circulation.lastRiser ?? null,
    waist: circulation.asLoads?.waist ?? waist, live: circulation.asLoads?.live ?? circulation.live ?? 3, asLoads: !!circulation.asLoads,
    landing: circulation.landing ?? 'free',
  });
  let d = $state(initial());
  const spec = $derived<CirculationSpec>({
    path: circulation.path, kinds: circulation.kinds ?? [], width: d.width, zFrom: circulation.zFrom, zTo: circulation.zTo, riserTarget: d.riserTarget, maxSlope: d.maxSlope,
    ...(circulation.risers ? { risers: circulation.risers } : {}), ...(d.firstRiser !== null ? { firstRiser: d.firstRiser } : {}), ...(d.lastRiser !== null ? { lastRiser: d.lastRiser } : {}),
  });
  const layout = $derived(layoutCirculation(spec));
  const changed = $derived(JSON.stringify(d) !== JSON.stringify(initial()));
  const toM = (e: Event & { currentTarget: HTMLInputElement }) => Number(e.currentTarget.value) / 100;
</script>

<div class="sd-mode" role="radiogroup" aria-label={t('building.stairs.how')}>
  {#each [false, true] as v (v)}<button class:on={d.asLoads === v} role="radio" aria-checked={d.asLoads === v} onclick={() => (d.asLoads = v)} title={t(v ? 'building.stairs.asLoadsHint' : 'building.stairs.asPlatesHint')} data-testid="stair-as-{v ? 'loads' : 'plates'}-{name}">{t(v ? 'building.stairs.asLoads' : 'building.stairs.asPlates')}</button>{/each}
</div>
<StairPreview {layout} zFrom={circulation.zFrom} zTo={circulation.zTo} testid="stair-preview-{name}" />
<p class="ei-info">
  {#each layout.flights as f, i (i)}{#if i}{' · '}{/if}{f.kind === 'stairs' ? `${tp('building.stairs.flight', { n: i + 1 })} ${f.risers} × ${dimText(f.riser ?? 0)} / ${dimSaid(f.tread ?? 0)}` : `${tp('building.stairs.ramp', { n: i + 1 })} ${((f.slope ?? 0) * 100).toFixed(1)} %`}{/each}
</p>
<div class="ei-grid">
  <label>{t('planDraw.stairWidth')} ({unitQ('sectionDim')})<UnitInput value={d.width} qty="sectionDim" unit={false} onchange={(v) => { if (v > 0) d.width = v; }} testid="stair-width-{name}" /></label>
  <label>{t('planDraw.riser')} ({unitQ('sectionDim')})<UnitInput value={d.riserTarget} qty="sectionDim" unit={false} onchange={(v) => { if (v > 0) d.riserTarget = v; }} testid="stair-riser-{name}" /></label>
  <label title={t('building.stairs.firstRiserHint')}>{t('building.stairs.firstRiser')} ({unitQ('sectionDim')})<UnitInput value={d.firstRiser ?? NaN} qty="sectionDim" unit={false} onchange={(v) => (d.firstRiser = v)} onempty={() => (d.firstRiser = null)} placeholder="—" testid="stair-first-{name}" /></label>
  <label title={t('building.stairs.lastRiserHint')}>{t('building.stairs.lastRiser')} ({unitQ('sectionDim')})<UnitInput value={d.lastRiser ?? NaN} qty="sectionDim" unit={false} onchange={(v) => (d.lastRiser = v)} onempty={() => (d.lastRiser = null)} placeholder="—" testid="stair-last-{name}" /></label>
  <label title={t('building.stairs.maxSlopeHint')}>{t('building.stairs.maxSlope')} (%)<input type="number" min="2" max="25" step="1" value={Math.round(d.maxSlope * 100)} onchange={(e) => { const v = toM(e); if (v > 0) d.maxSlope = v; }} data-testid="stair-slope-{name}" /></label>
  <label>{t('building.stairs.waist')} ({unitQ('sectionDim')})<UnitInput value={d.waist} qty="sectionDim" unit={false} onchange={(v) => { if (v > 0) d.waist = v; }} testid="stair-waist-{name}" /></label>
  {#if !d.asLoads && layout.landings.length}<label title={t('building.stairs.landingRestHint')}>{t('building.stairs.landingRest')}<select value={d.landing} onchange={(e) => (d.landing = e.currentTarget.value as LandingRest)} data-testid="stair-landing-{name}">{#each LANDING_RESTS as r (r)}<option value={r}>{t(`building.stairs.landingRest.${r}`)}</option>{/each}</select></label>{/if}
  {#if true}<label title={t('building.stairs.liveHint')}>{t('building.stairs.live')} ({unitQ('areaLoad')})<UnitInput value={d.live} qty="areaLoad" unit={false} onchange={(v) => { if (v >= 0) d.live = v; }} testid="stair-live-{name}" /></label>{/if}
</div>
{#each layout.issues as is, i (i)}<p class="pk-warn">{tp(`building.stairs.issue.${is.kind}`, { n: ('flight' in is ? is.flight : 0) + 1, v: 'value' in is ? (is.kind === 'slopeSteep' ? `${(is.value * 100).toFixed(1)} %` : dimSaid(is.value)) : '' })}</p>{/each}
<div class="ei-row">
  <button class="pk-btn pk-btn-primary" disabled={!changed || !layout.flights.length} onclick={() => onapply({ ...d })} data-testid="stair-apply-{name}">{t('building.elements.apply')}</button>
  <button class="pk-btn" disabled={!changed} onclick={() => (d = initial())} data-testid="stair-reset-{name}">{t('building.elements.reset')}</button>
</div>

<style>
  .sd-mode { display: inline-flex; gap: 2px; padding: 2px; border-radius: 4px; background: var(--st-surface-2); align-self: flex-start; }
  .sd-mode button { border: none; background: none; color: var(--st-text-2); font-size: 0.66rem; padding: 2px 8px; border-radius: 3px; cursor: pointer; }
  .sd-mode button.on { background: var(--st-surface-3); color: var(--st-text); }
</style>
