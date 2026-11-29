<script lang="ts">
  /**
   * Slabs, drawn on the storey's ceiling: what the next one is (typology and thickness, shared with
   * the bar over the plan), when the slabs are meshed, and the slabs placed whole that wait for
   * their mesh or can go back to one shell. Loads are drawn on the slabs from here too.
   */
  import Hint from '../Hint.svelte';
  import { t, tp } from '../../../lib/i18n';
  import TypologyPicker from './TypologyPicker.svelte';
  import BuildingSlabList from './BuildingSlabList.svelte';
  import { planDraw } from '../../../lib/store/plan-draw.svelte';
  import { modelStore } from '../../../lib/store';
  import { simplifySlabs, slabsToMesh, slabsToSimplify } from '../../../lib/model/building/deferred-slabs';
  import { deckOf } from '../../../lib/model/building/slab-catalogue';

  let { report }: { report: (text: string) => void } = $props();
  const sl = planDraw.slab;
  const ribbed = $derived(sl.typology === 'joist' || sl.typology === 'waffle');
  const cmInput = (m: number) => Math.round(m * 1000) / 10;
  const setRib = (k: 'h' | 'c' | 'spacing' | 'rib') => (e: Event & { currentTarget: HTMLInputElement }) => { const v = Number(e.currentTarget.value); if (v > 0) sl.ribs[k] = v / 100; };
  const waiting = $derived.by(() => { void modelStore.model.groups; return slabsToMesh(); });
  const meshed = $derived.by(() => { void modelStore.model.groups; return slabsToSimplify(); });
  let simplified = $state<string | null>(null);
  function simplify() { const r = simplifySlabs(); simplified = tp('building.slabs.simplified', { n: r.slabs }); }
  function draw() {
    planDraw.start('slab');
    report(t('planDraw.started.slab'));
  }
</script>

<section class="pk-card" data-testid="building-slabs">
  <div class="bs-draw">
    <button class="pk-btn pk-btn-primary" onclick={draw} data-testid="building-slabs-draw">{t('building.slab.draw')}</button>
    <span class="pk-hint">{t('building.slab.drawHint')}</span>
    <button class="pk-btn" onclick={() => { planDraw.start('load'); report(t('building.slab.loadsStarted')); }} title={t('building.slab.loadsHint')} data-testid="building-loads-draw">{t('building.slab.loads')}</button>
  </div>
  <TypologyPicker kind="slab" bind:value={sl.typology} exclude={['ramp']} dims={{ t: sl.thickness, ribs: sl.ribs, deck: deckOf(sl.deck) }} testid="building-slab-typology" />
  <div class="bs-grid">
    {#if ribbed}
      <label title={t('planDraw.ribsHint')}>h (cm)<input type="number" min="5" step="1" value={cmInput(sl.ribs.h)} onchange={setRib('h')} data-testid="building-slab-ribs-h" /></label>
      <label>{t('planDraw.topping')} (cm)<input type="number" min="2" step="1" value={cmInput(sl.ribs.c)} onchange={setRib('c')} data-testid="building-slab-ribs-c" /></label>
      <label>{t('planDraw.ribSpacing')} (cm)<input type="number" min="20" step="1" value={cmInput(sl.ribs.spacing)} onchange={setRib('spacing')} data-testid="building-slab-ribs-spacing" /></label>
      <label>{t('planDraw.ribWidth')} (cm)<input type="number" min="5" step="1" value={cmInput(sl.ribs.rib)} onchange={setRib('rib')} data-testid="building-slab-ribs-width" /></label>
    {:else}
      <label>{t('planDraw.thickness')} (cm)<input type="number" min="5" step="1" value={Math.round(sl.thickness * 100)} onchange={(e) => { const v = Number(e.currentTarget.value); if (v > 0) sl.thickness = v / 100; }} data-testid="building-slab-thickness" /></label>
    {/if}
  </div>
  <Hint text={t('building.slabs.meshAtSolveHint')} />
  {#if waiting > 0}<p class="pk-hint" data-testid="building-slabs-waiting">{tp('building.slabs.waiting', { n: waiting })}</p>{/if}
  {#if meshed > 0}
    <div class="bs-simplify">
      <span class="pk-hint">{tp('building.slabs.meshedCount', { n: meshed })}</span>
      <button class="pk-btn" onclick={simplify} data-testid="building-slabs-simplify">{t('building.slabs.simplify')}</button>
    </div>
  {/if}
  {#if simplified}<p class="pk-hint" role="status">{simplified}</p>{/if}
</section>

<BuildingSlabList />

<style>
  .bs-draw { display: flex; flex-direction: column; gap: 3px; margin: 0 0 8px; padding-bottom: 8px; border-bottom: 1px solid var(--st-hair); }
  .bs-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(8.5rem, 1fr)); gap: 6px; margin: 4px 0 6px; }
  .bs-grid label { display: flex; flex-direction: column; gap: 2px; font-size: 0.7rem; color: var(--st-text-2); }
  .bs-grid input { font-size: 0.72rem; }
  .bs-simplify { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 6px; }
</style>
