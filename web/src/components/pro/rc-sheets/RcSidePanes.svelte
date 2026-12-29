<script lang="ts">
  import { t } from '../../../lib/i18n';
  import type { SheetRows } from '../../../lib/store/rc-sheets.svelte';
  import { MAX_PANES, rcPanes, type PaneView, type SidePane } from '../../../lib/store/rc-panes.svelte';
  import { mapResults } from '../../../lib/store/rc-level-map';
  import { FOUNDATIONS, floorsOf, levelOfStorey, storeyLabel, storeyOf, storeysUp, type StoreyFamily } from '../../../lib/rc-sheets/storeys';
  import type { SheetFamily } from '../../../lib/rc-sheets/types';
  import RcLevelMap from './RcLevelMap.svelte';
  import RcFrameElevation from './RcFrameElevation.svelte';
  import RcSlabPlan from './RcSlabPlan.svelte';

  export interface PaneRow { key: string; name: string; storey: string; keys: readonly string[] }
  let { rows, row, storey, onopen }: { rows: SheetRows; row: PaneRow | null; storey: string; onopen: (family: SheetFamily | 'line', key: string) => void } = $props();

  const GROUPS: Array<{ label: string; views: PaneView[] }> = [
    { label: 'rcSheets.pane.group.plan', views: ['plan', 'bars'] },
    { label: 'rcSheets.pane.group.slabs', views: ['use', 'bottomX', 'bottomY', 'topX', 'topY', 'stripsX', 'stripsY', 'deflection'] },
    { label: 'rcSheets.pane.group.foundation', views: ['footingBars', 'pressure'] },
    { label: 'rcSheets.pane.group.model', views: [
      'frame',
      'cage',
    ] },
  ];
  const order = $derived(floorsOf(rows));
  const storeyIn = (family: StoreyFamily, r: { level?: string }) => storeyOf(family, r.level, order, rows.mid);
  const storeys = $derived(storeysUp([
    ...rows.line.map((r) => storeyIn('line', r)), ...rows.column.map((r) => storeyIn('column', r)), ...rows.wall.map((r) => storeyIn('wall', r)),
    ...rows.slab.map((r) => storeyIn('slab', r)), ...rows.footing.map(() => FOUNDATIONS),
  ], order));
  const selected = $derived(new Set(row?.keys ?? []));
  const follow = $derived(row && storeys.includes(row.storey) ? row.storey : storey && storeys.includes(storey) ? storey : storeys.find((s) => s !== FOUNDATIONS) ?? storeys[0] ?? '');
  const ofFoundations = (v: PaneView) => v === 'pressure' || v === 'footingBars';
  const shown = (p: SidePane) => (ofFoundations(p.view) ? FOUNDATIONS : follow);
  const results = $derived(mapResults());
  let result = $state('');
  const chosen = $derived(results.some((r) => r.id === result) ? result : results[0]?.id ?? '');
  const slabPlanOf = (s: string) => rows.slabPlan.find((p) => p.level === levelOfStorey('slab', s, order));
</script>

<div class="rsp-stack" data-testid="rc-side-panes" data-count={rcPanes.panes.length} class:row={rcPanes.fold === 'main'}>
  {#each rcPanes.panes as p (p.id)}
    {@const at = shown(p)}
    <section class="pane" data-testid="rc-pane" data-view={p.view}>
      <header>
        <select value={p.view} onchange={(e) => rcPanes.setView(p.id, e.currentTarget.value as PaneView)} aria-label={t('rcSheets.pane.view')} data-testid="rc-pane-view">
          {#each GROUPS as g (g.label)}<optgroup label={t(g.label)}>{#each g.views as v (v)}<option value={v}>{t(`rcSheets.pane.view.${v}`)}</option>{/each}</optgroup>{/each}
        </select>
        {#if !ofFoundations(p.view) && p.view !== 'frame'}
          <span class="at" data-testid="rc-pane-storey" data-storey={at}>{storeyLabel(at, t)}</span>
        {/if}
        {#if p.view === 'deflection' && results.length}
          <select class="res" value={chosen} onchange={(e) => (result = e.currentTarget.value)} aria-label={t('rcSheets.combo.title')} data-testid="rc-pane-result">
            {#each results as r (r.id)}<option value={r.id}>{r.name}</option>{/each}
          </select>
        {/if}
        <span class="end">
          {#if rcPanes.panes.length < MAX_PANES && p === rcPanes.panes[rcPanes.panes.length - 1]}<button type="button" onclick={() => rcPanes.add()} title={t('rcSheets.pane.add')} aria-label={t('rcSheets.pane.add')} data-testid="rc-pane-add">+</button>{/if}
          <button type="button" onclick={() => rcPanes.remove(p.id)} title={t('rcSheets.pane.close')} aria-label={t('rcSheets.pane.close')} data-testid="rc-pane-close">✕</button>
        </span>
      </header>
      <div class="body" class:scroll={p.view === 'bars'}>
        {#if p.view === 'cage'}
          {#await import('./RcRebarPane.svelte') then { default: RcRebarPane }}<RcRebarPane {rows} {row} storey={at} />{/await}
        {:else if p.view === 'frame'}<RcFrameElevation {rows} {selected} {onopen} />
        {:else if p.view === 'bars'}
          {@const plan = slabPlanOf(at)}
          {#if plan}{#key plan.level}<RcSlabPlan {plan} />{/key}{:else}<p class="none">{t('rcSheets.pane.noSlabs')}</p>{/if}
        {:else}
          <RcLevelMap {rows} storey={at} view={p.view} result={chosen} {selected} {onopen} />
        {/if}
      </div>
    </section>
  {/each}
</div>

<style>
  .rsp-stack { flex: 1; min-width: 0; min-height: 0; display: flex; flex-direction: column; gap: 1px; background: var(--st-hair); }
  .rsp-stack.row { flex-direction: row; }
  .pane { flex: 1 1 0; min-width: 0; min-height: 0; display: flex; flex-direction: column; background: var(--st-surface); }
  header { display: flex; align-items: center; gap: 6px; padding: 5px 8px; border-bottom: 1px solid var(--st-hair); background: var(--st-surface-2); min-width: 0; }
  select { min-width: 0; font-size: 0.72rem; padding: 2px 4px; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair); border-radius: 4px; }
  .at { font-size: 0.72rem; color: var(--st-text-2); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .res { flex: 0 1 12rem; }
  .end { margin-left: auto; display: flex; gap: 4px; flex: none; }
  .end button { width: 24px; height: 24px; border: 1px solid var(--st-hair); border-radius: 4px; background: var(--st-surface); color: var(--st-text-2); font-size: 0.78rem; cursor: pointer; }
  .end button:hover { color: var(--st-text); }
  .body { flex: 1; min-height: 0; position: relative; }
  .body.scroll { overflow: auto; padding: 6px; }
  .none { padding: 20px; text-align: center; font-size: 0.74rem; color: var(--st-text-2); }
</style>
