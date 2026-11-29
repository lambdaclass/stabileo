<script lang="ts">
  /**
   * Beams, drawn over the storey's template: what the next one is (its typology, chosen here or in
   * the bar over the plan, which share it) and the beams drawn, with what each frames into.
   */
  import { t } from '../../../lib/i18n';
  import TypologyPicker from './TypologyPicker.svelte';
  import BuildingBeamList from './BuildingBeamList.svelte';
  import { planDraw } from '../../../lib/store/plan-draw.svelte';

  let { report }: { report: (text: string) => void } = $props();
  const b = planDraw.beam;

  function draw() {
    planDraw.start('beam');
    report(t('planDraw.started.beam'));
  }
</script>

<section class="pk-card" data-testid="building-beams">
  <div class="bk-draw">
    <button class="pk-btn pk-btn-primary" onclick={draw} data-testid="building-beams-draw">{t('building.beam.draw')}</button>
    <span class="pk-hint">{t('building.beam.drawHint')}</span>
  </div>
  <TypologyPicker kind="beam" bind:value={b.typology} testid="building-beam-typology" />
</section>

<BuildingBeamList />

<style>
  .bk-draw { display: flex; flex-direction: column; gap: 3px; margin: 0 0 8px; padding-bottom: 8px; border-bottom: 1px solid var(--st-hair); }
</style>
