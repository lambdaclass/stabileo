<script lang="ts">
  /**
   * The stairs and ramps placed, each a fold. Folded: its name, how it is modeled, its levels and
   * risers. Opened: its name, its section as it stands, and its values to edit again (`StairDraft`).
   */
  import { modelStore, uiStore } from '../../../lib/store';
  import { t } from '../../../lib/i18n';
  import { buildingUi } from '../../../lib/store/building-ui.svelte';
  import { elementFold } from '../../../lib/store/element-fold.svelte';
  import { deleteCirculation, storedCirculations } from '../../../lib/model/building/circulation-on-plan';
  import { selectPhysical } from '../../../lib/model/building/edit-physical';
  import { editCirculation, type CirculationEdit } from '../../../lib/model/building/element-edits';
  import ElementList from './elements/ElementList.svelte';
  import ElementItem from './elements/ElementItem.svelte';
  import StairDraft from './StairDraft.svelte';

  const rows = $derived.by(() => {
    void modelStore.model.groups; void modelStore.modelVersion;
    return storedCirculations().map((s) => ({ ...s, name: modelStore.model.groups.get(s.id)?.name ?? '', waist: s.quads[0] !== undefined ? modelStore.quads.get(s.quads[0])?.thickness ?? 0.15 : s.circulation.asLoads?.waist ?? 0.15 }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  });
  const fold = elementFold(() => rows.map((r) => r.id));

  function apply(id: number, c: CirculationEdit) {
    const was = fold.isPicked(id);
    const next = editCirculation(id, c, buildingUi.material('slab'));
    if (next === null) { uiStore.toast(t('building.elements.refused.stair'), 'error'); return; }
    fold.moved(id, next);
    if (was) selectPhysical([next]);
  }
</script>

<ElementList title={t('building.elements.stairs')} count={rows.length} testid="building-stairs-placed">
  {#each rows as r (r.id)}
    <ElementItem id={r.id} name={r.name} kind="stair"
      meta={`${t(r.circulation.asLoads ? 'building.stairs.asLoads' : 'building.stairs.asPlates')} · ${r.circulation.zFrom.toFixed(2)} → ${r.circulation.zTo.toFixed(2)}${r.layout.risers ? ` · ${r.layout.risers} ${t('building.elements.risers')}` : ''}`}
      selected={fold.isPicked(r.id)} open={fold.open === r.id} ontoggle={(o) => fold.toggle(r.id, o)} onselect={() => selectPhysical([r.id])} ondelete={() => deleteCirculation(r.id)}>
      {#key r.id}<StairDraft name={r.name} circulation={r.circulation} waist={r.waist} onapply={(c) => apply(r.id, c)} />{/key}
    </ElementItem>
  {/each}
</ElementList>
