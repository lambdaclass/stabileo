<script lang="ts">
  /**
   * The step's drawing tools, held under the steps while the panel scrolls: each one with the figure
   * the pointer and the view's button take while it draws. Pressed while drawing, it stops.
   */
  import { t, tp } from '../../../lib/i18n';
  import { planDraw, type PlanDrawKind } from '../../../lib/store/plan-draw.svelte';
  import { drawGlyphOf } from '../../../lib/viewport3d/draw-glyphs';
  import DrawGlyph from '../../viewport/DrawGlyph.svelte';
  import type { BuildingTool } from '../../../lib/store/building-ui.svelte';

  let { tool, report }: { tool: BuildingTool; report: (text: string) => void } = $props();

  /** What each step draws, its own first; the test id each one keeps. */
  const TOOLS: Partial<Record<BuildingTool, Array<{ kind: PlanDrawKind; label: string; started: string; testid: string }>>> = {
    columns: [{ kind: 'column', label: 'building.col.draw', started: 'planDraw.started.column', testid: 'building-columns-draw' }],
    beams: [{ kind: 'beam', label: 'building.beam.draw', started: 'planDraw.started.beam', testid: 'building-beams-draw' }],
    slabs: [
      { kind: 'slab', label: 'building.slab.draw', started: 'planDraw.started.slab', testid: 'building-slabs-draw' },
      { kind: 'load', label: 'building.slab.loads', started: 'building.slab.loadsStarted', testid: 'building-loads-draw' },
    ],
    stairs: [{ kind: 'stair', label: 'building.stairs.draw', started: 'planDraw.started.stair', testid: 'building-stairs-draw' }],
    review: [{ kind: 'load', label: 'building.slab.loads', started: 'building.slab.loadsStarted', testid: 'building-loads-draw' }],
  };
  const list = $derived(TOOLS[tool] ?? []);

  function press(k: PlanDrawKind, started: string) {
    if (planDraw.kind === k) { planDraw.stop(); return; }
    planDraw.start(k);
    report(t(started));
  }
</script>

{#if list.length}
  <div class="bdb" role="group" aria-label={t('building.draw.tools')}>
    {#each list as d, i (d.kind)}
      {@const on = planDraw.kind === d.kind}
      <button class="bdb-btn" class:main={i === 0} class:on aria-pressed={on} onclick={() => press(d.kind, d.started)}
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
    color: var(--st-text-2); font-size: 0.68rem; cursor: pointer; white-space: nowrap;
  }
  .bdb-btn:hover { background: var(--st-surface-3); color: var(--st-text); }
  .bdb-btn.main { color: var(--st-text); border-color: color-mix(in srgb, var(--st-accent) 45%, var(--st-hair-strong)); }
  .bdb-glyph { display: inline-grid; place-items: center; width: 20px; height: 20px; border-radius: 3px; color: var(--st-accent); background: var(--st-surface); }
  .bdb-label { overflow: hidden; text-overflow: ellipsis; }
  .bdb-btn kbd { font: inherit; font-size: 0.58rem; color: var(--st-text-3); border: 1px solid var(--st-hair-strong); border-radius: 3px; padding: 0 3px; }
  .bdb-btn.on { color: var(--st-text); border-color: var(--st-accent); background: color-mix(in srgb, var(--st-accent) 14%, var(--st-surface)); }
  .bdb-btn.on .bdb-glyph { background: var(--st-accent); color: var(--st-surface); }
  .bdb-stop { font-size: 0.6rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--st-accent); }
</style>
