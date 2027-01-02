<script lang="ts">
  import { unitQ } from '../../../lib/store/display-units.svelte';
  import InfoTip from '../../InfoTip.svelte';
  import UnitInput from '../../UnitInput.svelte';
  /**
   * Slabs, drawn on the storey's ceiling: what the next one is (typology and thickness, shared with
   * the bar over the plan), when the slabs are meshed, and the slabs placed whole that wait for
   * their mesh or can go back to one shell. Loads are drawn on the slabs from here too.
   */
  import { t, tp } from '../../../lib/i18n';
  import TypologyPicker from './TypologyPicker.svelte';
  import BuildingSlabList from './BuildingSlabList.svelte';
  import { planDraw } from '../../../lib/store/plan-draw.svelte';
  import { buildingSlabMeshes, removeBuildingSlabMeshes } from './slab-mesh-commands';
  import { deckOf } from '../../../lib/model/building/slab-catalogue';

  const sl = planDraw.slab;
  const ribbed = $derived(sl.typology === 'joist' || sl.typology === 'waffle');
  const setRib = (k: 'h' | 'c' | 'spacing' | 'rib') => (v: number) => { if (v > 0) sl.ribs[k] = v; };
  const meshes = $derived(buildingSlabMeshes());
  let simplified = $state<string | null>(null);
  function simplify() { simplified = removeBuildingSlabMeshes(meshes.meshed); }
</script>

<section class="pk-card" data-testid="building-slabs">
  <TypologyPicker kind="slab" bind:value={sl.typology} exclude={['ramp', 'stair']} dims={{ t: sl.thickness, ribs: sl.ribs, deck: deckOf(sl.deck) }} testid="building-slab-typology" />
  <div class="bs-grid">
    {#if ribbed}
      <label title={t('planDraw.ribsHint')}>h ({unitQ('sectionDim')})<UnitInput value={sl.ribs.h} qty="sectionDim" unit={false} onchange={setRib('h')} testid="building-slab-ribs-h" /></label>
      <label>{t('planDraw.topping')} ({unitQ('sectionDim')})<UnitInput value={sl.ribs.c} qty="sectionDim" unit={false} onchange={setRib('c')} testid="building-slab-ribs-c" /></label>
      <label>{t('planDraw.ribSpacing')} ({unitQ('sectionDim')})<UnitInput value={sl.ribs.spacing} qty="sectionDim" unit={false} onchange={setRib('spacing')} testid="building-slab-ribs-spacing" /></label>
      <label>{t('planDraw.ribWidth')} ({unitQ('sectionDim')})<UnitInput value={sl.ribs.rib} qty="sectionDim" unit={false} onchange={setRib('rib')} testid="building-slab-ribs-width" /></label>
      <label><span>{t('planDraw.solidStrip')} ({unitQ('sectionDim')})<InfoTip text={t('planDraw.solidStripHint')} /></span><UnitInput value={sl.ribs.solid ?? 0} qty="sectionDim" unit={false} onchange={(v) => { if (v >= 0) sl.ribs.solid = v; }} testid="building-slab-ribs-solid" /></label>
    {:else}
      <label>{t('planDraw.thickness')} ({unitQ('sectionDim')})<UnitInput value={sl.thickness} qty="sectionDim" unit={false} onchange={(v) => { if (v > 0) sl.thickness = v; }} testid="building-slab-thickness" /></label>
    {/if}
  </div>
  {#if meshes.waiting.length}<p class="pk-hint" data-testid="building-slabs-waiting">{tp('building.slabs.waiting', { n: meshes.waiting.length })}</p>{/if}
  {#if meshes.meshed.length}
    <div class="bs-simplify">
      <span class="pk-hint">{tp(__PUBLIC_FEATURES__.proPlatesUnified ? 'building.slabs.withMesh' : 'building.slabs.meshedCount', { n: meshes.meshed.length })}</span>
      <button class="pk-btn" onclick={simplify} data-testid="building-slabs-simplify">{t(__PUBLIC_FEATURES__.proPlatesUnified ? 'building.slabs.clearMesh' : 'building.slabs.simplify')}</button>
    </div>
  {/if}
  {#if simplified}<p class="pk-hint" role="status">{simplified}</p>{/if}
</section>

<BuildingSlabList />

<style>
  .bs-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr)); gap: 6px; margin: 4px 0 6px; }
  .bs-grid label { display: flex; flex-direction: column; gap: 2px; font-size: 0.7rem; color: var(--st-text-2); }
  .bs-grid :global(input) { font-size: 0.72rem; }
  .bs-simplify { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 6px; }
</style>
