<script lang="ts">
  /**
   * The building's data before anything is drawn: the codes, the material of each kind of element,
   * the reinforcement and the covers. A kind already drawn in another material is offered the new
   * one, on every level.
   */
  import { modelStore, uiStore } from '../../../lib/store';
  import { t, tp } from '../../../lib/i18n';
  import { te } from '../../../lib/i18n/engine-text';
  import { buildingUi } from '../../../lib/store/building-ui.svelte';
  import { familyOfMaterial } from '../../../lib/model/building/typology-defaults';
  import { BUILDING_MATERIAL_KINDS, REBAR_GRADES, type BuildingMaterialKind } from '../../../lib/model/design-data';
  import { designData, patchDesignData } from '../../../lib/store/design-data';
  import { regulationsStore } from '../../../lib/store/regulations.svelte';
  import { proNav } from '../../../lib/store/pro-nav.svelte';
  import { assignConcrete } from '../../../lib/model/building/assign-concrete';
  import { physicalGroups } from '../../../lib/store/physical';
  import ProDesignDataPanel from '../ProDesignDataPanel.svelte';
  import RebarGradeOptions from '../RebarGradeOptions.svelte';
  import { rebarRegionOfFamily } from '../../../lib/data/reinforcing-steels';
  import { loadFamilyOfRegulations } from '../../../lib/codes/families/stacks';
  import ProConcreteByLevel from '../ProConcreteByLevel.svelte';
  import ProMaterialModal from '../material/ProMaterialModal.svelte';
  import { toMaterialFields, type MaterialChoice } from '../../../lib/material/material-choice';

  const materials = $derived([...modelStore.materials.values()]);
  const of = (kind: BuildingMaterialKind) => materials.filter((m) => familyOfMaterial(m) === (kind === 'steel' ? 'steel' : kind === 'timber' ? 'timber' : 'concrete'));
  const kinds = $derived(BUILDING_MATERIAL_KINDS.filter((k) => k !== 'timber' || of('timber').length > 0));
  const d = $derived.by(() => { void modelStore.designData; return designData(); });
  const codes = $derived([...new Set(regulationsStore.stamps.map((s) => {
    const label = te(s.label);
    return label.includes(String(s.edition)) ? label : `${label} ${s.edition}`.trim();
  }))].join(' · '));

  const PLACED = ['column', 'wall', 'beam', 'slab'] as const;
  type Placed = (typeof PLACED)[number];
  const isPlaced = (k: BuildingMaterialKind): k is Placed => (PLACED as readonly string[]).includes(k);
  /** How many elements of a kind are drawn in a concrete other than the one stated for it. */
  const elsewhere = $derived.by(() => {
    void modelStore.model.groups; void modelStore.designData;
    const out: Partial<Record<Placed, number>> = {};
    for (const k of PLACED) {
      const want = buildingUi.material(k);
      out[k] = physicalGroups().filter((g) => g.physical.kind === k
        && [...(g.members.elements ?? []).map((id) => modelStore.elements.get(id)?.materialId), ...(g.members.quads ?? []).map((id) => modelStore.quads.get(id)?.materialId), ...(g.members.plates ?? []).map((id) => modelStore.plates.get(id)?.materialId)]
          .some((m) => m !== undefined && m !== want && familyOfMaterial(modelStore.materials.get(m) ?? { id: 0, name: '' }) === 'concrete')).length;
    }
    return out;
  });
  let applied = $state<string | null>(null);
  function apply(k: Placed) {
    const n = assignConcrete(k, buildingUi.material(k));
    applied = tp('building.site.applied', { n, kind: t(`building.site.kind.${k}`) });
  }
  const NEW = 'new';
  const CATEGORIES: Record<'concrete' | 'steel' | 'timber', readonly string[]> = { concrete: ['hormigon'], steel: ['acero', 'conformado', 'inox'], timber: ['madera'] };
  const familyOf = (k: BuildingMaterialKind) => (k === 'steel' ? 'steel' : k === 'timber' ? 'timber' : 'concrete');
  let adding = $state<BuildingMaterialKind | null>(null);
  function pick(k: BuildingMaterialKind, el: HTMLSelectElement) {
    if (el.value !== NEW) { buildingUi.setMaterial(k, Number(el.value)); return; }
    el.value = String(shown(k));
    adding = k;
  }
  function added(choice: MaterialChoice) {
    const k = adding;
    if (!k) return;
    buildingUi.setMaterial(k, modelStore.addMaterial(toMaterialFields(choice) as never));
  }
  const shown = (k: BuildingMaterialKind) => (of(k).length ? buildingUi.material(k) : '');
  function grade(name: string) {
    const g = REBAR_GRADES.find((x) => x.name === name);
    if (g) patchDesignData({ rebarGrade: g.name, rebarFy: g.fy });
  }
</script>

<section class="pk-card bs" data-testid="building-site">
  <h4 class="pk-heading">{t('building.site.materials')}</h4>
  <table class="bs-table">
    <tbody>
      {#each kinds as k (k)}
        {@const list = of(k)}
        <tr data-testid="building-site-row-{k}">
          <th scope="row">{t(`building.site.kind.${k}`)}</th>
          <td>
            <select value={shown(k)} onchange={(e) => pick(k, e.currentTarget)} data-testid="building-material-{k}">
              {#if list.length === 0}<option value="" disabled>{t(k === 'steel' ? 'building.site.noSteel' : 'building.general.noConcrete')}</option>{/if}
              {#each list as m (m.id)}<option value={m.id}>{m.name}</option>{/each}
              <option value={NEW} data-testid="building-material-new-{k}">{t('building.site.addNew')}</option>
            </select>
          </td>
          <td class="bs-apply">
            {#if isPlaced(k) && (elsewhere[k] ?? 0) > 0}
              <button class="pk-btn" onclick={() => apply(k)} title={t('building.site.applyHint')} data-testid="building-apply-{k}">{tp('building.site.apply', { n: elsewhere[k] ?? 0 })}</button>
            {/if}
          </td>
        </tr>
      {/each}
      {#if uiStore.buildingDesignInputsAvailable}
        <tr>
          <th scope="row">{t('building.general.rebar')}</th>
          <td>
            <select value={d.rebarGrade} onchange={(e) => grade(e.currentTarget.value)} data-testid="building-rebar-grade">
              <RebarGradeOptions current={d.rebarGrade} first={rebarRegionOfFamily(loadFamilyOfRegulations(regulationsStore.roles))} />
            </select>
          </td>
          <td></td>
        </tr>
      {/if}
    </tbody>
  </table>
  {#if applied}<p class="pk-hint" role="status" data-testid="building-site-applied">{applied}</p>{/if}
  <button class="pk-btn bs-new" onclick={() => (uiStore.proActiveTab = 'materials')} data-testid="building-site-materials">{t('building.site.moreMaterials')}</button>
</section>

{#if adding}
  {#key adding}
    <ProMaterialModal open categories={CATEGORIES[familyOf(adding)]} allowCustom onApply={added} onClose={() => (adding = null)} />
  {/key}
{/if}

<section class="pk-card bs" data-testid="building-codes-card">
  <h4 class="pk-heading">{t('building.general.codes')}</h4>
  <p class="bs-codes" data-testid="building-codes">{codes || t('building.general.noCodes')}</p>
  <button class="pk-btn" onclick={() => proNav.openRegulations()} data-testid="building-codes-edit">{t('building.general.codesEdit')}</button>
</section>

{#if uiStore.buildingDesignInputsAvailable}
  <details class="pk-card bs-more" data-testid="building-general-more">
    <summary>{t('building.general.more')} <span class="pk-hint">· {tp('building.general.moreSummary', { c: Math.round(d.covers.beam * 1000), e: t(`designData.exp.${d.exposure.beam}`) })}</span></summary>
    <ProDesignDataPanel />
  </details>
{:else}
  <ProConcreteByLevel />
{/if}

<style>
  .bs-table { width: 100%; border-collapse: collapse; font-size: 0.74rem; }
  .bs-table th { text-align: right; font-weight: 400; color: var(--st-text-2); padding: 2px 8px 2px 0; white-space: nowrap; width: 1%; }
  .bs-table td { padding: 2px 0; }
  .bs-table select { font-size: 0.74rem; min-width: 8rem; }
  .bs-apply { text-align: right; }
  .bs-apply .pk-btn { font-size: 0.74rem; }
  .bs-new { margin-top: 6px; font-size: 0.74rem; }
  .bs-codes { margin: 0 0 6px; font-size: 0.74rem; color: var(--st-text); }
  .bs-more summary { cursor: pointer; font-size: 0.74rem; color: var(--st-text-2); }
</style>
