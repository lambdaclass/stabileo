<script lang="ts">
  import { planDirection } from '../../../lib/axes/plan-names';
  import CodeCombinationsNotice from '../CodeCombinationsNotice.svelte';
  import { heldStatus } from '../../../lib/store/combination-gaps.svelte';
  import { t, tp, i18n } from '../../../lib/i18n';
  import { uiStore } from '../../../lib/store';
  import { fullScreenWorkspace } from '../../../lib/store/fullscreen-workspace.svelte';
  import { portal } from '../../../lib/utils/portal';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { type MasonryReading, type MasonryState } from '../../../lib/store/masonry-sheets.svelte';
  import type { MasonryDesign } from '../../../lib/masonry-sheets/design';
  import SheetNotices from '../sheet-notices/SheetNotices.svelte';
  import SheetNoticesChip from '../sheet-notices/SheetNoticesChip.svelte';
  import { masonryNotices } from '../../../lib/masonry-sheets/notices';
  import MasonrySettings from './MasonrySettings.svelte';
  import MasonryWallDetail from './MasonryWallDetail.svelte';

  let { state: reading, onclose }: { state: MasonryState; onclose: () => void } = $props();
  let openKey = $state<string | null>(null);
  const notices = $derived(masonryNotices(reading, t, tp));
  let failing = $state(false);
  let storey = $state(0);
  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const dia = $derived((mm: number) => fmt(mm, Number.isInteger(mm) ? 0 : 1));
  const read = $derived<MasonryReading | null>(reading.kind === 'read' ? reading : null);
  const shown = $derived((read?.sheet.designs ?? []).filter((d) => (!failing || d.status === 'fail') && (!storey || d.wall.storey === storey)));
  const tied = $derived(shown.some((d) => d.column || d.beam));
  const size = (d: MasonryDesign) => `${fmt(d.wall.L)} × ${fmt(d.wall.h)} × ${fmt(d.wall.t * 100, 0)}`;
  const status = (d: MasonryDesign) => (d.status === 'fail' ? 'fail' : d.status === 'ok' || d.status === 'nearLimit' ? 'ok' : 'none');
  $effect(() => fullScreenWorkspace.enter(onclose));
  function onkey(e: KeyboardEvent) { if (e.key === 'Escape') { if (openKey) openKey = null; else onclose(); } }
</script>

<svelte:window onkeydown={onkey} />
<div class="msw st-pro-surface" class:st-panel-scrollbars={uiStore.panelScrollbars && !uiStore.isMobile} use:portal role="dialog" aria-modal="true" aria-label={t('masonrySheet.title')} data-testid="masonry-workspace">
  <header>
    <strong>{t('masonrySheet.title')}</strong>
    {#if read && read.storeys > 1}
      <label><span>{t('rcSheets.col.level')}</span><select bind:value={storey} data-testid="masonry-storey"><option value={0}>{t('steelSheet.allLevels')}</option>{#each Array.from({ length: read.storeys }, (_, i) => i + 1) as n (n)}<option value={n}>{n}</option>{/each}</select></label>
    {/if}
    <label><input type="checkbox" bind:checked={failing} data-testid="masonry-only-failing" /> {t('steelSheet.onlyFailing')}</label>
    <SheetNoticesChip {notices} />
    <button type="button" class="x" onclick={onclose} aria-label={t('rcSheets.close')} data-testid="masonry-close">✕</button>
  </header>
  <div class="body">
    <CodeCombinationsNotice />
    <SheetNotices {notices} />
    <MasonrySettings />
    {#if reading.kind !== 'read'}<p class="empty" data-testid="masonry-state">{t(`masonrySheet.${reading.kind}`)}</p>
    {:else}
      {#if reading.sheet.storeys.length}
        <table class="storeys" data-testid="masonry-storeys">
          <thead><tr><th>{t('rcSheets.col.level')}</th><th>{t('masonrySheet.direction')}</th><th class="n">ΣVm</th><th class="n">VE</th><th class="n">Σ(L·t)/Ap</th><th class="n">Z·U·S·N/56</th></tr></thead>
          <tbody>
            {#each reading.sheet.storeys as s (`${s.storey}${s.direction}`)}
              {@const shear = s.rows[0]}{@const density = s.rows[1]}
              <tr><td>{s.storey}</td><td>{planDirection(s.direction.toUpperCase())}</td>
                <td class="n" class:fail={shear?.status === 'fail'}>{fmt(shear?.capacity ?? 0, 0)} kN</td><td class="n">{fmt(shear?.demand ?? 0, 0)} kN</td>
                <td class="n" class:fail={density?.status === 'fail'}>{density ? fmt(density.capacity ?? 0, 4) : '—'}</td><td class="n">{density ? fmt(density.demand ?? 0, 4) : '—'}</td></tr>
            {/each}
          </tbody>
        </table>
      {/if}
      <div class="scroll">
        <table class="walls">
          <thead><tr><th>{t('masonrySheet.wall')}</th><th class="wide">{t('rcSheets.col.level')}</th><th>L × h (m) × t (cm)</th>{#if tied}<th class="wide">{t('masonrySheet.columns')}</th><th class="wide">{t('masonrySheet.beam')}</th>{/if}<th class="wide">{t('sel.mas.bars')}</th><th class="n wide">V (kN)</th><th class="n">{t('rcSheets.col.ratio')}</th><th class="wide">{t('masonrySheet.governs')}</th><th>{t('rcSheets.col.status')}</th></tr></thead>
          <tbody>
            {#each shown as d (d.wall.key)}
              {@const st = status(d)}
              <tr class="row" class:open={openKey === d.wall.key} onclick={() => (openKey = openKey === d.wall.key ? null : d.wall.key)} data-testid="masonry-row" data-key={d.wall.key}>
                <td><button type="button" aria-expanded={openKey === d.wall.key}>{d.wall.name}</button></td><td class="wide">{d.wall.level ?? d.wall.storey}</td><td>{size(d)}</td>
                {#if tied}<td class="wide">{d.column ? `${d.wall.columns.length} × ${fmt(d.column.d * 100, 0)} cm · ${d.column.bars} Ø${dia(d.column.barDia)}` : '—'}</td><td class="wide">{d.beam ? `${d.beam.bars} Ø${dia(d.beam.barDia)}` : '—'}</td>{/if}
                <td class="wide">{[d.horizontal ? `${d.horizontal.bars} Ø${dia(d.horizontal.barDia)} c/${fmt(d.horizontal.s * 100, 0)}` : '', d.vertical ? `Ø${dia(d.vertical.dia)} c/${fmt(d.vertical.s * 100, 0)}` : ''].filter(Boolean).join(' · ') || '—'}</td>
                <td class="n wide">{fmt(d.shear.demand, 0)}</td><td class="n"><b>{d.ratio === null ? '—' : fmt(d.ratio)}</b></td><td class="wide">{d.governing?.titleKey ? t(d.governing.titleKey) : ''}</td>
                <td class="st-{heldStatus(st)}" data-testid="masonry-row-status">{t(`rcSheets.status.${heldStatus(st)}`)}</td>
              </tr>
              {#if openKey === d.wall.key}<tr><td colspan="10" class="cell"><MasonryWallDetail design={d} storey={read?.sheet.designs.filter((x) => x.wall.storey === d.wall.storey) ?? []} onpick={(key) => (openKey = key)} /></td></tr>{/if}
            {/each}
          </tbody>
        </table>
      </div>
      {#if !shown.length}<p class="empty">{t('steelSheet.emptyFilter')}</p>{/if}
    {/if}
  </div>
</div>

<style>
  .msw { position: fixed; inset: 0; z-index: 1000; display: flex; flex-direction: column; background: var(--st-surface); color: var(--st-text); }
  header { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 16px; padding: 8px 12px; border-bottom: 1px solid var(--st-hair); }
  header label { display: inline-flex; align-items: center; gap: 6px; font-size: 0.76rem; color: var(--st-text-2); }
  select { font: inherit; height: 28px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  .x { margin-left: auto; min-width: 32px; min-height: 32px; border: 1px solid var(--st-hair-strong); border-radius: 4px; background: var(--st-surface-2); color: var(--st-text); cursor: pointer; }
  .body { flex: 1; min-height: 0; overflow: auto; padding: 10px 12px; display: grid; gap: 12px; align-content: start; }
  .scroll { overflow-x: auto; }
  table { border-collapse: collapse; font-size: 0.78rem; }
  .walls { width: 100%; }
  th { text-align: left; font-weight: 600; color: var(--st-text-2); padding: 5px 8px; border-bottom: 1px solid var(--st-hair-strong); white-space: nowrap; }
  td { padding: 5px 8px; border-bottom: 1px solid var(--st-hair); }
  .n { text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; }
  .row { cursor: pointer; }
  .row:hover, .row.open { background: var(--st-surface-2); }
  .row button { padding: 0; border: 0; background: none; font: inherit; font-weight: 600; color: inherit; cursor: pointer; text-align: left; }
  .cell { padding: 0; }
  @media (max-width: 820px) { .walls .wide { display: none; } .walls th, .walls td { padding-inline: 5px; } .walls .cell { padding: 0; } }
  .st-ok { color: var(--st-ok); font-weight: 600; }
  .st-held { color: var(--st-warn); font-weight: 600; }
  .st-fail, .fail { color: var(--st-danger); font-weight: 600; }
  .st-none { color: var(--st-text-2); }
  .empty { margin: 0; font-size: 0.78rem; color: var(--st-text-2); }
</style>
