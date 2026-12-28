<script lang="ts">
  /**
   * One plate's system in Specifications › Surfaces: its type among those it takes as it lies (any
   * slab flat; any slab, stair or ramp inclined, a straight stair of the building too; any wall upright),
   * and the fields of that type.
   * Shells that are no element yet take a type here too, and become one.
   */
  import { uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { buildingUi } from '../../../lib/store/building-ui.svelte';
  import { editSlab, editCirculationWhy, type CirculationEdit } from '../../../lib/model/building/element-edits';
  import { editSlope, setPlateType, slopeOfGroup, typesFor, type PlateElement } from '../../../lib/model/building/plate-types';
  import SlabSystemFields from '../building/SlabSystemFields.svelte';
  import WallSystemFields from '../building/WallSystemFields.svelte';
  import StairDraft from '../building/StairDraft.svelte';

  let { el }: { el: PlateElement } = $props();

  const families = $derived(typesFor(el.tilt, el.family === 'circulation', el.family === 'circulation' && el.straight));
  const offered = $derived(families.some((f) => f.types.includes(el.type ?? '')));
  const tag = $derived(el.family === 'loose' ? 'loose' : el.name);
  function pick(type: string) {
    const why = setPlateType(el, type);
    if (why) uiStore.toast(t(`spec.plateSystem.refused.${why}`), 'error');
  }
  const cm = (m: number) => Math.round(m * 1000) / 10;
  const num = (e: Event & { currentTarget: HTMLInputElement }) => Number(e.currentTarget.value.replace(',', '.'));
  function slope(patch: { riser?: number; live?: number }) {
    if (!editSlope(el.id, patch)) uiStore.toast(t('spec.plateSystem.refused.slope'), 'error');
  }
  function circulation(c: CirculationEdit) {
    const r = editCirculationWhy(el.id, c, buildingUi.material('slab'));
    if (!('id' in r)) uiStore.toast(r.refused === 'transfer' ? tp('building.elements.refused.stairTransfer', { name: el.name }) : t('building.elements.refused.stair'), 'error');
  }
</script>

<div class="psc" data-testid="plate-system-{tag}">
  <div class="psc-head">
    <span class="psc-name">{el.family === 'loose' ? tp('spec.plateSystem.loose', { n: el.keys.length }) : el.name}</span>
    <span class="psc-tilt">{t(`spec.plateSystem.tilt.${el.tilt}`)}</span>
  </div>
  <label class="psc-type">{t('spec.plateSystem.type')}
    <select value={el.type ?? ''} onchange={(e) => pick(e.currentTarget.value)} data-testid="plate-type-{tag}">
      {#if el.family === 'loose'}<option value="" disabled>{t('spec.plateSystem.none')}</option>{/if}
      {#if el.type && !offered}<option value={el.type} disabled>{t(`physical.typ.${el.type}`)}</option>{/if}
      {#each families as f (f.family)}
        <optgroup label={t(`spec.plateSystem.family.${f.family}`)}>
          {#each f.types as ty (ty)}<option value={ty}>{t(`physical.typ.${ty}`)}</option>{/each}
        </optgroup>
      {/each}
    </select>
  </label>
  {#if el.family === 'slab'}
    <SlabSystemFields id={el.id} name={el.name} s={el.s} typed={false} />
  {:else if el.family === 'wall' && el.tilt === 'upright'}
    <WallSystemFields id={el.id} name={el.name} w={el.w} typed={false} />
  {:else if el.family === 'slope'}
    {@const angle = slopeOfGroup(el.id)}
    <div class="psc-grid">
      {#if el.s}<label>{t('building.stairs.waist')} (cm)<input type="number" min="5" step="1" value={cm(el.s.thickness)} onchange={(e) => { const v = num(e) / 100; if (v > 0) editSlab(el.id, { thickness: v }); }} data-testid="slope-waist-{el.name}" /></label>{/if}
      {#if el.type === 'stair'}<label>{t('planDraw.riser')} (cm)<input type="number" min="10" max="25" step="0.5" value={cm(el.slope.riser)} onchange={(e) => slope({ riser: num(e) / 100 })} data-testid="slope-riser-{el.name}" /></label>{/if}
      <label title={t('building.stairs.liveHint')}>{t('building.stairs.live')} (kN/m²)<input type="number" min="0" step="0.5" value={el.slope.live} onchange={(e) => slope({ live: num(e) })} data-testid="slope-live-{el.name}" /></label>
    </div>
    <p class="psc-info">{el.type === 'stair' ? tp('spec.plateSystem.stairInfo', { deg: (angle * 180 / Math.PI).toFixed(1), tread: cm(el.slope.riser / Math.tan(angle)).toFixed(1) }) : tp('spec.plateSystem.rampInfo', { pct: (Math.tan(angle) * 100).toFixed(1) })}</p>
  {:else if el.family === 'circulation'}
    {#key el.id}<StairDraft name={el.name} circulation={el.circulation} waist={el.waist} onapply={circulation} />{/key}
  {:else if el.family === 'loose'}
    <p class="psc-info">{t('spec.plateSystem.looseHint')}</p>
  {/if}
</div>

<style>
  .psc { display: flex; flex-direction: column; gap: 6px; padding: 6px 0; border-top: 1px solid var(--st-hair); }
  .psc:first-of-type { border-top: none; }
  .psc-head { display: flex; justify-content: space-between; align-items: baseline; gap: 6px; }
  .psc-name { font-size: 0.72rem; font-weight: 600; color: var(--st-text); }
  .psc-tilt { font-size: 0.64rem; color: var(--st-text-3); }
  .psc-type { display: flex; flex-direction: column; gap: 2px; font-size: 0.66rem; color: var(--st-text-2); max-width: 16rem; }
  .psc-type select { font-size: 0.72rem; }
  .psc-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr)); gap: 6px; }
  .psc-grid label { display: flex; flex-direction: column; gap: 2px; font-size: 0.66rem; color: var(--st-text-2); }
  .psc-grid input { font-size: 0.72rem; min-width: 0; }
  .psc-info { margin: 0; font-size: 0.64rem; color: var(--st-text-3); }
</style>
