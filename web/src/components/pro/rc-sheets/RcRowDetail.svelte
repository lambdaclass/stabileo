<script lang="ts">
  import { t } from '../../../lib/i18n';
  import type { SheetRow, SheetRows } from '../../../lib/store/rc-sheets.svelte';
  import type { SheetCode } from '../../../lib/rc-sheets/types';
  import RcSteps from './RcSteps.svelte';
  import RcChecks from './RcChecks.svelte';
  import RcCombos from './RcCombos.svelte';
  import RcInteraction from './RcInteraction.svelte';
  import { chosenAt, interactionOf, type Picked } from '../../../lib/rc-sheets/interaction-view';
  import RcRowEditor from './RcRowEditor.svelte';
  import RcGiveToLike from './RcGiveToLike.svelte';
  import RcColumnSection from './RcColumnSection.svelte';
  import RcColumnElevation from './RcColumnElevation.svelte';
  import RcMomentCurvature from './RcMomentCurvature.svelte';
  import RcSlabStrips from './RcSlabStrips.svelte';
  import RcSlabLayers from './RcSlabLayers.svelte';
  import RcWallDetail from './RcWallDetail.svelte';
  import RcWallOpenings from './RcWallOpenings.svelte';
  import RcSlabOpenings from './RcSlabOpenings.svelte';
  import RcSlabRibs from './RcSlabRibs.svelte';
  import RcPunchingSvg from './RcPunchingSvg.svelte';
  import RcResize from './RcResize.svelte';
  import RcFootingDetail from './RcFootingDetail.svelte';
  import RcStairDetail from './RcStairDetail.svelte';
  import RcFixedPoint from './RcFixedPoint.svelte';
  import RcFigureUnverified from './RcFigureUnverified.svelte';
  import { columnAxial, columnDemands, columnToBend } from '../../../lib/rc-sheets/moment-curvature/sections';
  import { designData } from '../../../lib/store/design-data';
  import { cylinderStrengthOf } from '../../../lib/store/rc-curvature.svelte';
  import { showRebarOf } from '../../../lib/store/rc-rebar-3d.svelte';
  import { notBuilt, notVerified } from '../../../lib/store/rc-sheets-resize';

  let { row: r, rows, code, endZones, slabCover, onleave, onopen }: { row: SheetRow; rows: SheetRows; code: SheetCode; endZones: boolean; slabCover: number; onleave: () => void; onopen?: (key: string) => void } = $props();
  const source = $derived((r.family === 'column' || r.family === 'wall') && !notBuilt(r) ? interactionOf(r, code) : null);
  let picked = $state.raw<Picked | null>(null);
  const chosen = $derived(source ? chosenAt(source, picked) : null);
  const acting = $derived(source && chosen !== null ? source.combos[chosen]?.state : undefined);
  const bent = $derived(r.family === 'column' && !notBuilt(r) ? columnToBend(r, rows.column, { fc: cylinderStrengthOf([r.key]), fy: designData().rebarFy }, { code, endZones }) : []);
  const pick = (at: number) => { picked = { at, combo: source?.combos[at]?.combo ?? '' }; };
</script>

{#if r.family !== 'punching'}<button type="button" class="rcs-btn rcw-3d" onclick={() => { showRebarOf(r); onleave(); }} data-testid="rc-view-3d">{t('rcSheets.r3d.show')}</button>{/if}
{#if r.family === 'column' || r.family === 'slab' || r.family === 'footing'}<RcGiveToLike {rows} of={r.key} />{/if}
{#if r.family === 'stair'}
  {#if notVerified(r)}<RcFigureUnverified />{/if}
  <RcStairDetail row={r} all={rows.stair} {onopen} />
{:else if r.family === 'footing'}
  {#if r.status === 'fail' && !r.isAdopted}<RcResize row={r} walls={rows.wall} {onleave} />{/if}
  {#if notVerified(r)}<RcFigureUnverified />{/if}
  <RcFootingDetail row={r} {code} />
{:else}
  <RcResize row={r} walls={rows.wall} {onleave} />
  {#if r.family !== 'punching'}<RcRowEditor row={r} />{/if}
{/if}
{#snippet diagram()}{#if source && chosen !== null}<RcInteraction {source} selected={chosen} onpick={pick} boundary={r.family === 'wall' ? r.seismic?.boundaryLength ?? 0 : 0} />{/if}{/snippet}
{#if r.family === 'column'}
  <RcFixedPoint row={r} />
  {#if notVerified(r)}<RcFigureUnverified />{/if}
  <div class="rcw-secs">
    <RcColumnSection row={r} all={rows.column} {code} {endZones} />
    <RcColumnElevation row={r} rows={rows.column} {code} {endZones} />
    {@render diagram()}
  </div>
  <RcMomentCurvature sections={bent} planes={r.demand.round ? ['x'] : ['x', 'y']} axial={r.family === 'column' ? columnAxial(r, acting) : 0} demand={columnDemands(r, acting)} />
{:else if r.family === 'slab'}
  {#if notVerified(r)}<RcFigureUnverified />{/if}
  <RcSlabStrips row={r} />
  <div class="rcw-secs"><RcSlabLayers row={r} cover={slabCover} /></div>
  {#if r.openingBars?.length}<RcSlabOpenings row={r} />{/if}
  {#if r.ribs?.length}<RcSlabRibs ribs={r.ribs} />{/if}
{:else if r.family === 'wall'}
  {#if notBuilt(r)}<p class="rcw-unverified" role="status" data-testid="rc-wall-unverified">{t('rcSheets.wallFig.unverified')}</p>{:else}{#if notVerified(r)}<RcFigureUnverified />{/if}<div class="rcw-secs"><RcWallDetail row={r} {code} /></div>{#if r.openingBars || r.lintels?.length}<RcWallOpenings row={r} />{/if}{/if}
{:else if r.family === 'punching' && r.figure}
  <div class="rcw-secs"><RcPunchingSvg fig={r.figure} name={r.name} /></div>
{/if}
{#if source && r.family !== 'column'}<div class="rcw-secs">{@render diagram()}</div>{/if}
<RcChecks lines={r.verifications} kind={r.family === 'beam' || r.family === 'column' ? r.family : undefined} />
{#if 'combos' in r}
  <details open={r.status === 'fail'}>
    <summary>{t('rcSheets.combo.title')} ({r.combos.rows.length})</summary>
    <RcCombos table={r.combos} selected={chosen} onpick={source ? pick : undefined} />
  </details>
{/if}
<details open>
  <summary>{t('rcSheets.steps')}</summary>
  <RcSteps groups={r.steps} />
</details>

<style>
  details { margin: 4px 0 8px; }
  .rcw-unverified { font-size: 0.72rem; color: var(--st-danger); margin: 4px 0 8px; }
  summary { cursor: pointer; font-size: 0.72rem; font-weight: 600; color: var(--st-text-2); margin-bottom: 4px; }
  .rcs-btn { font-size: 0.72rem; border: 1px solid var(--st-hair); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 3px 8px; cursor: pointer; }
  .rcw-3d { float: right; margin: 2px 0 4px 8px; }
  .rcw-secs { display: flex; flex-wrap: wrap; align-items: flex-start; gap: 8px; margin: 6px 0 8px; min-width: 0; }
</style>
