<script lang="ts">
  /**
   * The girders as they lie in plan, girder by span, each cell with its governing ratio; a click
   * opens it on the workbench and selects its members in the model. Slab and box decks list their
   * design lines.
   */
  import { t, tp } from '../../../lib/i18n';
  import { bridgeUi } from '../../../lib/store/bridge.svelte';
  import { governing, ratioStatus } from '../../../lib/bridge/checks';

  const checks = $derived(bridgeUi.checks);
  const grid = $derived.by(() => {
    const lines = [...new Set(checks.map((c) => c.line))].sort((a, b) => a - b);
    const spans = [...new Set(checks.map((c) => c.span))].sort((a, b) => a - b);
    const at = new Map(checks.map((c, i) => [`${c.line}:${c.span}`, i]));
    return { lines, spans, at };
  });
  const step = (d: number) => bridgeUi.pick((bridgeUi.focus + d + checks.length) % checks.length);
</script>

<div class="gp" data-testid="bridge-wb-picker">
  <div class="gp-nav">
    <button class="pk-btn pk-btn-icon" onclick={() => step(-1)} aria-label={t('bridge.wb.prev')} data-testid="bridge-wb-prev">‹</button>
    <span class="gp-now">{#if checks[bridgeUi.focus]}{@const c = checks[bridgeUi.focus]!}{c.kind === 'girder' ? tp('bridge.wb.girderSpan', { g: c.line + 1, s: c.span + 1 }) : `${t(`bridge.line.${c.kind}`)} ${c.t.toFixed(2)}`}{/if}</span>
    <button class="pk-btn pk-btn-icon" onclick={() => step(1)} aria-label={t('bridge.wb.next')} data-testid="bridge-wb-next">›</button>
  </div>
  <div class="gp-grid" style:grid-template-columns="auto repeat({grid.spans.length}, minmax(2.4rem, 1fr))">
    <span></span>
    {#each grid.spans as sp (sp)}<span class="gp-h">{sp >= 0 ? tp('bridge.wb.spanShort', { n: sp + 1 }) : ''}</span>{/each}
    {#each grid.lines as ln (ln)}
      {@const first = checks[grid.at.get(`${ln}:${grid.spans[0]}`) ?? 0]}
      <span class="gp-h row">{first?.kind === 'girder' ? tp('bridge.girderName', { n: ln + 1 }) : first ? `${t(`bridge.line.${first.kind}`)} ${first.t.toFixed(1)}` : ''}</span>
      {#each grid.spans as sp (sp)}
        {@const i = grid.at.get(`${ln}:${sp}`)}
        {#if i === undefined}<span></span>{:else}
          {@const w = governing(checks[i]!.rows)}
          <button class="gp-cell {ratioStatus(w.ratio, w.key)}" class:on={bridgeUi.focus === i} onclick={() => bridgeUi.pick(i)}
                  title={t(`bridge.check.${w.key}`)} data-testid="bridge-wb-cell-{ln}-{sp}">{w.ratio.toFixed(2)}</button>
        {/if}
      {/each}
    {/each}
  </div>
</div>

<style>
  .gp { display: flex; flex-direction: column; gap: 4px; min-width: 9rem; max-width: 16rem; flex: none; }
  .gp-nav { display: flex; align-items: center; gap: 4px; }
  .gp-now { flex: 1; text-align: center; font-size: 0.74rem; font-weight: 600; color: var(--st-text); }
  .gp-grid { display: grid; gap: 2px; align-items: stretch; }
  .gp-h { font-size: 0.74rem; color: var(--st-text-3); text-align: center; align-self: end; }
  .gp-h.row { text-align: right; align-self: center; padding-right: 3px; }
  .gp-cell { font-family: var(--st-mono); font-size: 0.74rem; padding: 3px 2px; border-radius: 3px; border: 1px solid var(--st-hair-strong); background: var(--st-surface-2); cursor: pointer; color: var(--st-text); }
  .gp-cell.ok { border-color: color-mix(in srgb, var(--st-ok) 60%, transparent); color: var(--st-ok); }
  .gp-cell.near { border-color: var(--st-warn); color: var(--st-warn); }
  .gp-cell.fail { border-color: var(--st-danger); background: var(--st-danger-bg); color: var(--st-danger); font-weight: 600; }
  .gp-cell:hover { background: var(--st-surface-3); }
  .gp-cell.on { outline: 2px solid var(--st-accent); outline-offset: 0; }
</style>
