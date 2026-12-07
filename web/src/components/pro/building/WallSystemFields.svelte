<script lang="ts">
  /**
   * A wall's system as fields: its type, thickness and material, or, built of masonry, its units,
   * mortar and kind, and what its weight is carried on. The building's list of walls and
   * Specifications › Surfaces both edit a wall through it.
   */
  import { uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { editWallSystem, MASONRY_WALLS, CARRIED_WALLS, WALL_TYPES, type WallState, type WallSystemEdit } from '../../../lib/model/building/wall-systems';
  import { MASONRY_KINDS, MASONRY_UNIT_KEYS, MORTARS, masonryGamma, masonryModulus } from '../../../lib/model/building/masonry-units';
  import MaterialSelect from './elements/MaterialSelect.svelte';

  let { id, name, w, typed = true }: { id: number; name: string; w: WallState; typed?: boolean } = $props();

  const masonry = $derived(MASONRY_WALLS.has(w.typology));
  const em = $derived(masonryModulus(w.masonry).em);
  function edit(c: WallSystemEdit): boolean {
    const why = editWallSystem(id, c);
    if (why) uiStore.toast(t(`building.wall.refused.${why}`), 'error');
    return !why;
  }
  const num = (e: Event & { currentTarget: HTMLInputElement }) => Number(e.currentTarget.value.replace(',', '.'));
</script>

<div class="wsf-grid">
  {#if typed}<label>{t('physical.typology')}
    <select value={w.typology} onchange={(e) => edit({ typology: e.currentTarget.value })} data-testid="wall-typology-{name}">
      {#each WALL_TYPES as ty (ty)}<option value={ty}>{t(`physical.typ.${ty}`)}</option>{/each}
    </select>
  </label>{/if}
  <label>{t('planDraw.thickness')} (cm)<input type="number" min="5" step="1" value={Math.round(w.thickness * 100)} onchange={(e) => { const input = e.currentTarget; if (!edit({ thickness: num(e) / 100 })) input.value = String(Math.round(w.thickness * 100)); }} data-testid="wall-thickness-{name}" /></label>
  {#if masonry}
    <label title={t('wall.unitHint')}>{t('wall.unit')}
      <select value={w.masonry.unit} onchange={(e) => edit({ masonry: { unit: e.currentTarget.value as typeof w.masonry.unit, gamma: undefined } })} data-testid="wall-unit-{name}">
        {#each MASONRY_UNIT_KEYS as u (u)}<option value={u}>{t(`wall.unit.${u}`)}</option>{/each}
      </select>
    </label>
    <label title={t('wall.gammaHint')}>γ (kN/m³)<input type="number" min="1" step="0.5" value={masonryGamma(w.masonry)} onchange={(e) => { const v = num(e); if (v > 0) edit({ masonry: { gamma: v } }); }} data-testid="wall-gamma-{name}" /></label>
    {#if !CARRIED_WALLS.has(w.typology) || w.typology === 'infill'}
      <label title={t('wall.mortarHint')}>{t('wall.mortar')}
        <select value={w.masonry.mortar} onchange={(e) => edit({ masonry: { mortar: e.currentTarget.value as typeof w.masonry.mortar } })} data-testid="wall-mortar-{name}">
          {#each MORTARS as m (m)}<option value={m}>{m}</option>{/each}
        </select>
      </label>
    {/if}
    {#if w.typology === 'masonry'}
      <label>{t('sel.mas.kind')}
        <select value={w.masonry.kind} onchange={(e) => edit({ masonry: { kind: e.currentTarget.value as typeof w.masonry.kind } })} data-testid="wall-kind-{name}">
          {#each MASONRY_KINDS as k (k)}<option value={k}>{t(`sel.mas.kind.${k}`)}</option>{/each}
        </select>
      </label>
    {/if}
  {:else}
    <MaterialSelect value={w.materialId} family="concrete" onpick={(m) => edit({ materialId: m })} testid="wall-material-{name}" />
  {/if}
</div>
{#if w.typology === 'masonry' || w.typology === 'infill'}<p class="wsf-info">Em = {Math.round(em)} MPa</p>{/if}
{#if w.carried}<p class="wsf-info" data-testid="wall-carried-{name}">{tp(`wall.carried.${w.carried.on}`, { w: w.carried.w.toFixed(2) })}</p>{/if}
<p class="wsf-info">{t(`wall.typeHint.${w.typology}`)}</p>

<style>
  .wsf-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(7rem, 1fr)); gap: 6px; }
  .wsf-grid :global(label) { display: flex; flex-direction: column; gap: 2px; font-size: 0.66rem; color: var(--st-text-2); min-width: 0; }
  .wsf-grid :global(input), .wsf-grid :global(select) { font-size: 0.72rem; min-width: 0; }
  .wsf-info { margin: 4px 0 0; font-size: 0.64rem; color: var(--st-text-3); }
</style>
