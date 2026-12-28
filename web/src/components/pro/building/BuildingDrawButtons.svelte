<script lang="ts">
  /**
   * The step's drawing tools, held under the steps while the panel scrolls: each one with the figure
   * the pointer and the view's button take while it draws. Pressed while drawing, it stops.
   */
  import { t, tp } from '../../../lib/i18n';
  import { planDraw, type PlanDrawKind } from '../../../lib/store/plan-draw.svelte';
  import { drawGlyphOf } from '../../../lib/viewport3d/draw-glyphs';
  import DrawGlyph from '../../viewport/DrawGlyph.svelte';
  import { STEP_DRAWS, type BuildingTool } from '../../../lib/store/building-ui.svelte';

  let { tool }: { tool: BuildingTool } = $props();

  const LABEL: Record<PlanDrawKind, string> = { column: 'building.col.draw', beam: 'building.beam.draw', slab: 'building.slab.draw', stair: 'building.stairs.draw', load: 'building.slab.loads' };
  const TESTID: Record<PlanDrawKind, string> = { column: 'building-columns-draw', beam: 'building-beams-draw', slab: 'building-slabs-draw', stair: 'building-stairs-draw', load: 'building-loads-draw' };
  const list = $derived(STEP_DRAWS[tool].map((kind) => ({ kind, label: LABEL[kind], testid: TESTID[kind] })));

  function press(k: PlanDrawKind) {
    if (planDraw.kind === k) planDraw.stop();
    else planDraw.start(k);
  }
</script>

{#if list.length}
  <div class="bdb" role="group" aria-label={t('building.draw.tools')}>
    {#each list as d, i (d.kind)}
      {@const on = planDraw.kind === d.kind}
      <button class="bdb-btn" class:main={i === 0} class:on aria-pressed={on} onclick={() => press(d.kind)}
              title={on ? `${t('planDraw.exit')} (${t('planDraw.rightClickStops')})` : `${t(d.label)} (${t(`planDraw.key.${d.kind}`)})`} data-testid={d.testid}>
        <span class="bdb-glyph"><DrawGlyph glyph={drawGlyphOf(d.kind, planDraw.column)} size={15} /></span>
        <span class="bdb-label">{on ? tp('viewport.modeDrawing', { kind: t(`planDraw.kind.${d.kind}`) }) : t(d.label)}</span>
        {#if on}<span class="bdb-stop">{t('building.draw.stop')}</span>{:else}<kbd>{t(`planDraw.key.${d.kind}`)}</kbd>{/if}
      </button>
    {/each}
  </div>
{/if}

<style>
  .bdb { display: flex; flex-wrap: wrap; gap: 4px; margin-top: 6px; }
  .bdb-btn {
    display: inline-flex; align-items: center; gap: 6px; height: 26px; padding: 0 8px 0 4px; max-width: 100%;
    border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface-2);
    color: var(--st-text-2); font-size: 0.74rem; cursor: pointer; white-space: nowrap;
  }
  .bdb-btn:hover { background: var(--st-surface-3); color: var(--st-text); }
  .bdb-btn.main { color: var(--st-text); border-color: color-mix(in srgb, var(--st-accent) 45%, var(--st-hair-strong)); }
  .bdb-glyph { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 3px; color: var(--st-accent); background: var(--st-surface); }
  .bdb-label { overflow: hidden; text-overflow: ellipsis; }
  .bdb-btn kbd { font: inherit; font-size: 0.74rem; color: var(--st-text-3); border: 1px solid var(--st-hair-strong); border-radius: 3px; padding: 0 3px; }
  .bdb-btn.on { color: var(--st-text); border-color: var(--st-accent); background: color-mix(in srgb, var(--st-accent) 14%, var(--st-surface)); }
  .bdb-btn.on .bdb-glyph { background: var(--st-accent); color: var(--st-surface); }
  .bdb-stop { font-size: 0.74rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--st-accent); }
</style>
