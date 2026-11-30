<script lang="ts">
  /**
   * Beams, drawn over the storey's template: what the next one is (its typology, chosen here or in
   * the bar over the plan, which share it) and the beams drawn, with what each frames into.
   */
  import { t } from '../../../lib/i18n';
  import TypologyPicker from './TypologyPicker.svelte';
  import BuildingBeamList from './BuildingBeamList.svelte';
  import { planDraw } from '../../../lib/store/plan-draw.svelte';
  import { modelStore } from '../../../lib/store';
  import { profileByName } from '../../../lib/data/steel-profiles';

  const b = planDraw.beam;
  const sl = planDraw.slab;
  const slabDepth = $derived(sl.typology === 'joist' || sl.typology === 'waffle' ? sl.ribs.h : sl.thickness);
  const steel = $derived(b.typology === 'steel' ? profileByName(b.profile) : null);
  const section = $derived(b.sectionId !== null ? modelStore.sections.get(b.sectionId) : undefined);
  const beamDepth = $derived(steel ? steel.h / 1000 : section?.h ?? b.height);
  const beamWidth = $derived(steel ? steel.b / 1000 : section?.b ?? b.width);

</script>

<section class="pk-card" data-testid="building-beams">
  <p class="pk-hint bk-hint">{t('building.beam.drawHint')}</p>
  <TypologyPicker kind="beam" bind:value={b.typology} dims={{ b: beamWidth, h: beamDepth, t: slabDepth }} testid="building-beam-typology" />
</section>

<BuildingBeamList />

<style>
</style>
