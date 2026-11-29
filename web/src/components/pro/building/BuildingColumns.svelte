<script lang="ts">
  /**
   * Columns and walls, one step: they are drawn alike, and the shape says which is which (a wall
   * when its side is more than five times its thickness). What the next one is built of is chosen
   * here or in the bar over the plan, which share it; what is drawn is listed below, with the
   * storeys each one spans.
   */
  import { t } from '../../../lib/i18n';
  import TypologyPicker from './TypologyPicker.svelte';
  import BuildingColumnList from './BuildingColumnList.svelte';
  import { planDraw } from '../../../lib/store/plan-draw.svelte';
  import { TYPOLOGIES } from '../../../lib/model/physical/types';

  let { report }: { report: (text: string) => void } = $props();
  const c = planDraw.column;

  function draw() {
    planDraw.start('column');
    report(t('planDraw.started.column'));
  }
</script>

<section class="pk-card" data-testid="building-columns">
  <div class="bk-draw">
    <button class="pk-btn pk-btn-primary" onclick={draw} data-testid="building-columns-draw">{t('building.col.draw')}</button>
    <span class="pk-hint">{t('building.col.drawHint')}</span>
  </div>
  <TypologyPicker kind="column" bind:value={() => c.typology, (v) => planDraw.setTypology(v)} testid="building-col-typology" />
  {#if c.typology === 'concrete'}
    <div class="bk-as" role="radiogroup" aria-label={t('planDraw.becomes')} title={t('planDraw.becomesHint')}>
      {#each ['auto', 'column', 'wall'] as const as v (v)}<button class:on={c.as === v} role="radio" aria-checked={c.as === v} onclick={() => (c.as = v)} data-testid="building-col-as-{v}">{t(`planDraw.as.${v}`)}</button>{/each}
    </div>
  {/if}
  <div class="bk-row">
    <label class="bk-field">{t('building.col.wallTypology')}
      <select bind:value={c.wallTypology} data-testid="building-wall-typology">
        {#each TYPOLOGIES.wall ?? [] as tp (tp)}<option value={tp}>{t(`physical.typ.${tp}`)}</option>{/each}
      </select>
    </label>
    <label class="bk-check"><input type="checkbox" bind:checked={c.fixBase} data-testid="building-col-fix-base" /> {t('building.fixBase')}</label>
  </div>
</section>

<BuildingColumnList />

<style>
  .bk-as { display: inline-flex; gap: 2px; padding: 2px; margin: 4px 0; border-radius: 4px; background: var(--st-surface-2); }
  .bk-as button { border: none; background: none; color: var(--st-text-2); font-size: 0.68rem; padding: 2px 8px; border-radius: 3px; cursor: pointer; }
  .bk-as button.on { background: var(--st-surface-3); color: var(--st-text); }
  .bk-draw { display: flex; flex-direction: column; gap: 3px; margin: 0 0 8px; padding-bottom: 8px; border-bottom: 1px solid var(--st-hair); }
  .bk-row { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 6px 12px; margin: 4px 0; }
  .bk-field { display: flex; flex-direction: column; gap: 2px; font-size: 0.7rem; color: var(--st-text-2); }
  .bk-field select { font-size: 0.72rem; max-width: 12rem; }
  .bk-check { display: flex; align-items: center; gap: 4px; font-size: 0.7rem; color: var(--st-text-2); }
</style>
