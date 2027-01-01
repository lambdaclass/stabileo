<script lang="ts">
  import { fmtAt, lengthSaid } from '../../../lib/store/display-units.svelte';
  import { heightValue } from '../../../lib/axes/plan-names';
  /**
   * The stairs and ramps placed, each a fold. Folded: its name, how it is modeled, its levels and
   * risers. Opened: its name, its section as it stands, and its values to edit again (`StairDraft`).
   * A plate typed a stair or ramp in Specifications is one too, edited with the same card as there.
   */
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { buildingUi } from '../../../lib/store/building-ui.svelte';
  import { elementFold } from '../../../lib/store/element-fold.svelte';
  import { deleteCirculation, storedCirculations } from '../../../lib/model/building/circulation-on-plan';
  import { selectPhysical } from '../../../lib/model/building/edit-physical';
  import { deleteSlopePlate, plateElements, slopeOfGroup, slopePlateIds } from '../../../lib/model/building/plate-types';
  import PlateSystemCard from '../spec/PlateSystemCard.svelte';
  import { editCirculationWhy, type CirculationEdit } from '../../../lib/model/building/element-edits';
  import ElementList from './elements/ElementList.svelte';
  import ElementItem from './elements/ElementItem.svelte';
  import StairDraft from './StairDraft.svelte';
  import { buildingIssues } from '../../../lib/model/building/review';

  const rows = $derived.by(() => {
    void modelStore.model.groups; void modelStore.modelVersion;
    return storedCirculations().map((s) => ({ ...s, name: modelStore.model.groups.get(s.id)?.name ?? '', waist: s.quads[0] !== undefined ? modelStore.quads.get(s.quads[0])?.thickness ?? 0.15 : s.circulation.asLoads?.waist ?? 0.15 }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  });
  const slopes = $derived.by(() => {
    void modelStore.model.groups; void modelStore.modelVersion;
    return plateElements(slopePlateIds(), []).filter((e) => e.family === 'slope').sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  });
  const fold = elementFold(() => [...rows.map((r) => r.id), ...slopes.map((e) => e.id)]);
  /** The slab each stair modeled with plates rests on, a joint the analysis cannot solve yet. */
  const onSlab = $derived.by(() => { void modelStore.model.groups; void modelStore.modelVersion; return new Map(buildingIssues().filter((i) => i.kind === 'stairOnSlab' && i.group !== undefined).map((i) => [i.group!, i.slab ?? ''])); });

  function apply(id: number, c: CirculationEdit) {
    const was = fold.isPicked(id);
    const r = editCirculationWhy(id, c, buildingUi.material('slab'));
    if (!('id' in r)) { uiStore.toast(r.refused === 'transfer' ? tp('building.elements.refused.stairTransfer', { name: modelStore.model.groups.get(id)?.name ?? '' }) : t('building.elements.refused.stair'), 'error'); return; }
    const next = r.id;
    fold.moved(id, next);
    if (was) selectPhysical([next]);
  }
</script>

<ElementList title={t('building.elements.stairs')} count={rows.length + slopes.length} testid="building-stairs-placed">
  {#each rows as r (r.id)}
    <ElementItem id={r.id} name={r.name} kind="stair"
      meta={`${t(r.circulation.asLoads ? 'building.stairs.asLoads' : 'building.stairs.asPlates')} · ${fmtAt(heightValue(r.circulation.zFrom), 'length', 2)} → ${lengthSaid(heightValue(r.circulation.zTo))}${r.layout.risers ? ` · ${r.layout.risers} ${t('building.elements.risers')}` : ''}`}
      selected={fold.isPicked(r.id)} open={fold.open === r.id} ontoggle={(o) => fold.toggle(r.id, o)} onselect={() => selectPhysical([r.id])} ondelete={() => deleteCirculation(r.id)}>
      {#if onSlab.has(r.id)}
        <div class="ei-row"><p class="pk-warn sl-warn" data-testid="stair-on-slab-{r.name}">{tp('building.review.stairOnSlab', { name: r.name, slab: onSlab.get(r.id) ?? '' })}</p>
          <button class="pk-btn" onclick={() => apply(r.id, { asLoads: true })} data-testid="stair-to-loads-{r.name}">{t('building.review.stairAsLoads')}</button></div>
      {/if}
      {#key r.id}<StairDraft name={r.name} circulation={r.circulation} waist={r.waist} onapply={(c) => apply(r.id, c)} />{/key}
    </ElementItem>
  {/each}
  {#each slopes as e (e.id)}
    <ElementItem id={e.id} name={e.name} kind="stair" meta={`${t(`physical.typ.${e.type}`)} · ${(slopeOfGroup(e.id) * 180 / Math.PI).toFixed(1)}°`}
      selected={fold.isPicked(e.id)} open={fold.open === e.id} ontoggle={(o) => fold.toggle(e.id, o)} onselect={() => selectPhysical([e.id])} ondelete={() => deleteSlopePlate(e.id)}>
      <PlateSystemCard el={e} />
    </ElementItem>
  {/each}
</ElementList>

<style>
  .sl-warn { flex: 1; margin: 0; font-size: 0.66rem; }
</style>
