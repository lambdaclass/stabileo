<script lang="ts">
  /**
   * The storey being modelled: what is drawn on the plan goes to it, its columns and walls from its
   * level to the next one, its beams and slabs at that next one. Its template is the plan laid on its
   * level. The working level is the storey's floor, so the plan view and this list agree; a working
   * elevation between levels, set elsewhere, is left alone until a storey is picked.
   */
  import Hint from '../Hint.svelte';
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { sortedLevels } from '../../../lib/model/grid';
  import { storeyLabel } from '../../../lib/model/storeys';
  import { buildingUi } from '../../../lib/store/building-ui.svelte';
  import { underlayLevelFor } from '../../../lib/model/osnap';
  import { masterOf } from '../../../lib/model/similar-storeys';
  import { storeyScope } from '../../../lib/store/storey-scope.svelte';

  const levels = $derived(sortedLevels(modelStore.grid ?? undefined));
  const current = $derived(levels.find((l) => Math.abs(l.z - uiStore.nodeCreateZ) < 1e-6));
  const template = $derived(current ? modelStore.underlays.find((u) => u.levelId === current.id || Math.abs(u.z - current.z) < 1e-6) : undefined);
  /** With none of its own, the storey draws over the nearest one below, as the snaps do. */
  const borrowed = $derived.by(() => {
    if (!current || template) return undefined;
    const z = underlayLevelFor(modelStore.underlays, current.z);
    const u = z === null ? undefined : modelStore.underlays.find((x) => Math.abs(x.z - z) < 1e-6);
    const l = u && levels.find((x) => Math.abs(x.z - u.z) < 1e-6);
    return u ? { name: u.name, level: l?.name ?? `${u.z.toFixed(2)} m` } : undefined;
  });
  /** The equal storeys the active one belongs to, when it repeats one or is repeated. */
  const group = $derived.by(() => {
    if (!current) return [];
    const m = masterOf(levels, current.id);
    const g = levels.filter((l) => masterOf(levels, l.id) === m);
    return g.length > 1 ? g : [];
  });
</script>

<section class="pk-card st" data-testid="building-storey">
  <div class="st-row">
    <label class="st-field">{t('building.storey')}
      <select value={current?.id ?? ''} onchange={(e) => { const l = levels.find((x) => x.id === e.currentTarget.value); if (l) uiStore.setActiveLevel(l.z); }} data-testid="building-storey-select">
        {#if !current}<option value="" disabled>{t('building.storeyPick')}</option>{/if}
        {#each [...levels].reverse() as l (l.id)}<option value={l.id}>{storeyLabel(levels, l)}</option>{/each}
      </select>
    </label>
    {#if template}
      <span class="st-tpl" data-testid="building-storey-template">{tp('building.storeyTemplate', { name: template.name })}</span>
    {:else}
      <span class="st-tpl st-none" data-testid="building-storey-borrowed">{borrowed ? tp('building.storeyBorrowed', borrowed) : t('building.storeyNoTemplate')}</span>
      <button class="pk-btn" onclick={() => (buildingUi.tool = 'storeys')} data-testid="building-storey-add-template">{t('building.storeyAddTemplate')}</button>
    {/if}
  </div>
  {#if group.length}
    <div class="st-row st-group" data-testid="building-storey-group">
      <span>{tp('building.storeyGroup', { names: group.map((l) => l.name).join(', ') })}</span>
      <div class="st-seg" role="radiogroup" aria-label={t('storeys.scope')}>
        <button role="radio" aria-checked={storeyScope.scope !== 'similar'} class:on={storeyScope.scope !== 'similar'} onclick={() => (storeyScope.scope = 'this')} data-testid="storey-scope-this">{t('building.storeyOnlyThis')}</button>
        <button role="radio" aria-checked={storeyScope.scope === 'similar'} class:on={storeyScope.scope === 'similar'} onclick={() => (storeyScope.scope = 'similar')} data-testid="storey-scope-similar">{t('building.storeyWholeGroup')}</button>
      </div>
    </div>
  {/if}
  <Hint text={t('building.storeyHint')} />
</section>

<style>
  .st-row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 6px 12px; }
  .st-field { display: flex; flex-direction: column; gap: 2px; font-size: 0.7rem; color: var(--st-text-2); }
  .st-field select { font-size: 0.74rem; min-width: 12rem; }
  .st-tpl { font-size: 0.7rem; color: var(--st-text-2); padding-bottom: 3px; }
  .st-none { color: var(--st-text-3); }
  .st-group { margin-top: 6px; align-items: center; font-size: 0.7rem; color: var(--st-text-2); }
  .st-seg { display: inline-flex; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); overflow: hidden; }
  .st-seg button { border: 0; background: none; padding: 2px 8px; font-size: 0.68rem; color: var(--st-text-3); cursor: pointer; }
  .st-seg button + button { border-left: 1px solid var(--st-hair-strong); }
  .st-seg button.on { background: var(--st-selected-bg); color: var(--st-text); }
</style>
