<script lang="ts">
  /**
   * A slab's system as fields: its typology, its thickness or its ribs, a hollow-core plank's width,
   * a composite slab's deck, a slab on grade's soil, its rise, its material, and the direction its
   * joists, planks or ribs run. The building's list of slabs and Specifications › Surfaces both edit
   * a slab through it, so a plate drawn with the plate tool takes any type the building's drawing gives.
   */
  import { uiStore } from '../../../lib/store';
  import { t } from '../../../lib/i18n';
  import { SLAB_TYPES } from '../../../lib/model/building/plate-types';
  import { axisName } from '../../../lib/axes/display';
  import { DECKS } from '../../../lib/model/building/slab-catalogue';
  import { SUBGRADE_PRESETS } from '../../../lib/model/building/subgrade';
  import { spanDegrees, SPANNED_SLABS as SPANNED } from '../../../lib/model/building/slab-span';
  import { editSlab, type SlabState } from '../../../lib/model/building/element-edits';
  import MaterialSelect from './elements/MaterialSelect.svelte';

  let { id, name, s, typed = true }: { id: number; name: string; s: SlabState; typed?: boolean } = $props();

  const cm = (m: number) => Math.round(m * 1000) / 10;
  const ribbed = (ty: string) => ty === 'joist' || ty === 'waffle';
  const num = (e: Event & { currentTarget: HTMLInputElement }) => Number(e.currentTarget.value.replace(',', '.'));
  function edit(patch: Partial<SlabState>) {
    if (!editSlab(id, patch)) uiStore.toast(t('building.elements.refused.slab'), 'error');
  }
  function rib(k: keyof SlabState['ribs'], e: Event & { currentTarget: HTMLInputElement }) {
    const v = num(e) / 100;
    if (v > 0) edit({ ribs: { ...s.ribs, [k]: v } });
  }
  function angle(e: Event & { currentTarget: HTMLInputElement }) {
    const v = num(e);
    const next = Number.isFinite(v) ? spanDegrees(v) : s.angle;
    if (Number.isFinite(v)) edit({ angle: next });
    e.currentTarget.value = String(Math.round(next * 10) / 10);
  }
</script>

<div class="ssf-grid">
  {#if typed}<label>{t('physical.typology')}
    <select value={s.typology} onchange={(e) => edit({ typology: e.currentTarget.value })} data-testid="slab-typology-{name}">
      {#each SLAB_TYPES as ty (ty)}<option value={ty}>{t(`physical.typ.${ty}`)}</option>{/each}
    </select>
  </label>{/if}
  {#if ribbed(s.typology)}
    <label title={t('planDraw.ribsHint')}>h (cm)<input type="number" min="5" step="1" value={cm(s.ribs.h)} onchange={(e) => rib('h', e)} data-testid="slab-ribs-h-{name}" /></label>
    <label>{t('planDraw.topping')} (cm)<input type="number" min="2" step="1" value={cm(s.ribs.c)} onchange={(e) => rib('c', e)} data-testid="slab-ribs-c-{name}" /></label>
    <label>{t('planDraw.ribSpacing')} (cm)<input type="number" min="20" step="1" value={cm(s.ribs.spacing)} onchange={(e) => rib('spacing', e)} data-testid="slab-ribs-spacing-{name}" /></label>
    <label>{t('planDraw.ribWidth')} (cm)<input type="number" min="5" step="1" value={cm(s.ribs.rib)} onchange={(e) => rib('rib', e)} data-testid="slab-ribs-width-{name}" /></label>
  {:else}
    <label>{t('planDraw.thickness')} (cm)<input type="number" min="5" step="1" value={cm(s.thickness)} onchange={(e) => { const v = num(e); if (v > 0) edit({ thickness: v / 100 }); }} data-testid="slab-thickness-{name}" /></label>
  {/if}
  {#if s.typology === 'hollowCore'}
    <label title={t('planDraw.plankWidthHint')}>{t('planDraw.plankWidth')} (cm)<input type="number" min="30" step="1" value={cm(s.plankWidth)} onchange={(e) => { const v = num(e) / 100; if (v >= 0.3) edit({ plankWidth: v }); }} data-testid="slab-plank-width-{name}" /></label>
  {/if}
  <label title={t('planDraw.riseHint')}>{t('planDraw.rise')} (cm)<input type="number" step="1" value={cm(s.rise)} onchange={(e) => edit({ rise: num(e) / 100 })} data-testid="slab-rise-{name}" /></label>
  {#if s.typology === 'composite'}
    <label title={t('planDraw.deckHint')}>{t('planDraw.deck')}
      <select value={s.deck ?? DECKS[0]!.key} onchange={(e) => edit({ deck: e.currentTarget.value })} data-testid="slab-deck-{name}">
        {#each DECKS as d (d.key)}<option value={d.key}>{d.key.replace('x', '×')}</option>{/each}
      </select>
    </label>
  {/if}
  {#if s.typology === 'onGrade'}
    <label title={t('planDraw.subgradeHint')}>k (kN/m³)<input type="number" min="1" step="1000" value={s.subgrade ?? ''} onchange={(e) => { const v = num(e); if (v > 0) edit({ subgrade: v }); }} data-testid="slab-subgrade-{name}" /></label>
    <label>{t('planDraw.subgradeSoil')}
      <select value="" onchange={(e) => { const p = SUBGRADE_PRESETS.find((x) => x.key === e.currentTarget.value); if (p) edit({ subgrade: p.k }); e.currentTarget.value = ''; }} data-testid="slab-soil-{name}">
        <option value="">—</option>
        {#each SUBGRADE_PRESETS as p (p.key)}<option value={p.key}>{t(`subgrade.${p.key}`)} · {p.range[0] / 1000}–{p.range[1] / 1000} MN/m³</option>{/each}
      </select>
    </label>
  {/if}
  <MaterialSelect value={s.materialId} family="concrete" onpick={(m) => edit({ materialId: m })} testid="slab-material-{name}" />
</div>
{#if SPANNED.has(s.typology)}
  <div class="ssf-row" title={t('planDraw.directionHint')}>{t(s.typology === 'waffle' ? 'planDraw.directionWaffle' : 'planDraw.direction')}
    <span class="ssf-seg" role="radiogroup" aria-label={t('planDraw.direction')}>
      {#each [0, 90] as const as a (a)}<button class:on={Math.abs(s.angle - a) < 1e-6} role="radio" aria-checked={Math.abs(s.angle - a) < 1e-6} onclick={() => edit({ angle: a })} data-testid="slab-dir-{name}-{a === 0 ? 'x' : 'y'}">{axisName(a === 0 ? 0 : 1)}</button>{/each}
    </span>
    <label class="ssf-angle">∠ <input type="number" step="1" value={Math.round(s.angle * 10) / 10} onchange={angle} data-testid="slab-angle-{name}" />°</label>
  </div>
{/if}

<style>
  .ssf-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr)); gap: 6px; }
  .ssf-grid :global(label) { display: flex; flex-direction: column; gap: 2px; font-size: 0.66rem; color: var(--st-text-2); min-width: 0; }
  .ssf-grid :global(input), .ssf-grid :global(select) { font-size: 0.72rem; min-width: 0; }
  .ssf-row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 6px; font-size: 0.66rem; color: var(--st-text-2); }
  .ssf-seg { display: inline-flex; gap: 2px; padding: 2px; border-radius: 4px; background: var(--st-surface-2); }
  .ssf-seg button { border: none; background: none; color: var(--st-text-2); font-size: 0.66rem; padding: 1px 8px; border-radius: 3px; cursor: pointer; }
  .ssf-seg button.on { background: var(--st-surface-3); color: var(--st-text); }
  .ssf-angle { display: inline-flex; align-items: center; gap: 3px; }
  .ssf-angle input { width: 4.5em; font-size: 0.72rem; }
</style>
