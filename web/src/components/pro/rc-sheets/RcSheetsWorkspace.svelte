<script lang="ts">
  import CodeCombinationsNotice from '../CodeCombinationsNotice.svelte';
  import { heldStatus } from '../../../lib/store/combination-gaps.svelte';
  import { shownFootings } from '../../../lib/rc-sheets/footing-layouts';
  import { t, tp, i18n, tpn } from '../../../lib/i18n';
  import { fullScreenWorkspace } from '../../../lib/store/fullscreen-workspace.svelte';
  import { extraBarsText } from '../../../lib/rc-sheets/line-geometry';
  import { sidesLabel, sidesText } from '../../../lib/rc-sheets/side-bars';
  import { dowelsText } from '../../../lib/rc-sheets/footing-dowels';
  import { adoptAll, downloadRcSheets, type SheetRow, type SheetRows } from '../../../lib/store/rc-sheets.svelte';
  import { footingPreview } from '../../../lib/store/rc-sheets-footing-preview.svelte';
  import { currentSheetRows, designSheets, followSheetEdits, sheetsRun, sheetsStale } from '../../../lib/store/rc-sheets-view.svelte';
  import RcSheetsProgress from './RcSheetsProgress.svelte';
  import RcUnifyPanel from './RcUnifyPanel.svelte';
  import RcGiveToLike from './RcGiveToLike.svelte';
  import SheetNotices from '../sheet-notices/SheetNotices.svelte';
  import SheetNoticesChip from '../sheet-notices/SheetNoticesChip.svelte';
  import { currentRcNotices } from '../../../lib/store/rc-sheets-notices';
  import { uiStore } from '../../../lib/store';
  import { decimalFor, makeFmt } from '../../../lib/rc-sheets/format';
  import { groupsArea, groupsLabel, meshArea, meshLabel, stirrupsLabel } from '../../../lib/rc-sheets/bars';
  import { SLAB_FACES } from '../../../lib/rc-sheets/slab-row';
  import { SHEET_TABS, TAB_FAMILIES, tabOf, type SheetFamily, type SheetTab } from '../../../lib/rc-sheets/types';
  import RcCodePicker from './RcCodePicker.svelte';
  import RcLineDetail from './RcLineDetail.svelte';
  import { lineRowStatus, type LineLayout } from '../../../lib/rc-sheets/beam-line';
  import RcSlabPlan from './RcSlabPlan.svelte';
  import RcStructurePlan from './RcStructurePlan.svelte';
  import { structurePlanOf } from '../../../lib/store/rc-structure-plan';
  import { slabSpanKind } from '../../../lib/rc-sheets/slab-plan';
  import { noArrangement, rowMark, rowNeeds } from '../../../lib/store/rc-sheets-resize';
  import RcRowDetail from './RcRowDetail.svelte';
  import RcVerticalTable from './RcVerticalTable.svelte';
  import RcVerdictCells from './RcVerdictCells.svelte';
  import { readLine, readRow } from '../../../lib/rc-sheets/governing';
  import { verticalItems } from '../../../lib/rc-sheets/vertical-list';
  import { meshText } from '../../../lib/rc-sheets/footing-mesh';
  import { FOOTING_SIZINGS } from '../../../lib/rc-sheets/footing-types';
  import { footingSizing, setFootingSizing } from '../../../lib/store/rc-sheets-footings';
  import RcFootingLayouts from './RcFootingLayouts.svelte';
  import RcPropertyLines from './RcPropertyLines.svelte';
  import { footingCover, onlyOverlaps } from '../../../lib/rc-sheets/footing-overlaps';
  import { criteriaOf } from '../../../lib/rc-sheets/criteria';
  import { floorsOf, levelOfStorey, storeyLabel, storeyOf, storeysUp, type StoreyFamily } from '../../../lib/rc-sheets/storeys';
  import RcScheduleView from './RcScheduleView.svelte';
  import { drawableLevels } from '../../../lib/rc-sheets/plans/sheets';
  import RcPlansExport from './RcPlansExport.svelte';
  import { rebarView, showRebarOf } from '../../../lib/store/rc-rebar-3d.svelte';
  import type { ElementRef } from '../../../lib/rc-sheets/schedule/views';
  import { tick, untrack } from 'svelte';
  import { rcSheetsNav } from '../../../lib/store/rc-sheets-nav.svelte';
  import { foundationResults } from '../../../lib/store/foundation-results.svelte';
  import { editedKeys, rcSheetsData, sheetCode } from '../../../lib/store/rc-sheets.svelte';
  import { designData } from '../../../lib/store/design-data';
  import { modelStore, resultsStore } from '../../../lib/store';
  import { sheetsSolve, solveAndDesign } from '../../../lib/store/rc-sheets-solve.svelte';
  import FailuresBar from '../FailuresBar.svelte';
  import RcSidePanes from './RcSidePanes.svelte';
  import RcPaneDivider from './RcPaneDivider.svelte';
  import { rcPanes } from '../../../lib/store/rc-panes.svelte';

  import { cardTable } from '../../../lib/ui/card-table';
  let { onclose, tab = $bindable<SheetTab>('beam'), row = null }: { onclose: () => void; tab?: SheetTab; row?: string | null } = $props();

  let level = $state('');
  let failingOnly = $state(false);
  let editedOnly = $state(false);
  let openKey = $state<string | null>(untrack(() => row));
  $effect(() => {
    if (!rcSheetsNav.failing) return;
    rcSheetsNav.clearFailing();
    untrack(() => { failingOnly = true; editedOnly = false; schedule = false; level = ''; openKey = null; structView = 'list'; slabView = 'panels'; });
  });
  let slabView = $state<'panels' | 'plan'>('panels');
  let structView = $state<'list' | 'plan'>('list');
  let schedule = $state(false);
  let plansOpen = $state(false);
  let highlight = $state<string[]>([]);

  const fmt = $derived(makeFmt(decimalFor(i18n.locale)));
  const EMPTY: SheetRows = { beam: [], line: [], column: [], slab: [], slabPlan: [], wall: [], punching: [], footing: [], stair: [], code: '', basis: 'combinations', combos: 0 };
  followSheetEdits();
  const stale = $derived(sheetsStale());
  const code = $derived.by(() => { void modelStore.designData; return sheetCode(); });
  const sizing = $derived.by(() => { void modelStore.designData; return footingSizing(rcSheetsData()); });
  const slabCover = $derived.by(() => { void modelStore.designData; return designData().covers.slab; });
  const endZones = $derived.by(() => { void modelStore.designData; return designData().columnEndZones === true; });
  const rows = $derived(sheetsRun.rows ?? EMPTY);
  const basisText = $derived(rows.basis === 'combinations' ? tpn('rcSheets.basis.combinations', rows.combos) : t(`rcSheets.basis.${rows.basis}`));
  const spansBy = $derived.by(() => {
    const m = new Map<number, SheetRows['beam']>();
    for (const r of rows.beam) { const g = r.demand.line?.group; if (g === undefined) continue; let a = m.get(g); if (!a) m.set(g, (a = [])); a.push(r); }
    return m;
  });
  const spansOf = (l: LineLayout) => spansBy.get(l.group) ?? [];
  const lineStatus = (l: LineLayout) => lineRowStatus(l, spansOf(l));
  const nothingFits = (r: ListRow) => noArrangement(r, r.family === 'line' ? spansOf(r) : []);
  const needs = (r: ListRow) => rowNeeds(r, r.family === 'line' ? spansOf(r) : []);
  type ListRow = SheetRow | (LineLayout & { family: 'line'; status: 'ok' | 'warn' | 'fail' });
  const footingView = $derived(shownFootings(rows, footingPreview.system));
  const paneRows = $derived<SheetRows>({ ...rows, footing: footingView });
  const tabRows = (k: SheetTab) => (k === 'beam' ? rows.line.map((l) => ({ ...l, family: 'line' as const, status: lineStatus(l) })) : k === 'footing' ? footingView : TAB_FAMILIES[k].flatMap((f) => rows[f] as ListRow[])) as ListRow[];
  const all = $derived(tabRows(tab));
  const vlevels = $derived(verticalItems(rows.column, rows.wall).map((it) => (it.kind === 'row' ? storey(it.row) : storey({ family: 'pier', level: it.pier.level }))));
  const notices = $derived.by(() => { void modelStore.modelVersion; void modelStore.model.groups; return currentRcNotices(sheetsRun.rows); });
  const order = $derived(floorsOf(rows));
  const storey = (r: { family: StoreyFamily; level?: string }) => storeyOf(r.family, r.level, order, rows.mid);
  const levels = $derived(storeysUp(tab === 'vertical' ? vlevels : all.map(storey), order));
  const edited = $derived.by(() => { void modelStore.designData; return editedKeys(); });
  const keep = (r: { key: string; family: StoreyFamily; level?: string; status: string }) => (!level || storey(r) === level) && (!failingOnly || r.status === 'fail') && (!editedOnly || edited.has(r.key));
  const shown = $derived(all.filter(keep));
  const vitems = $derived(tab === 'vertical' ? verticalItems(rows.column, rows.wall, keep) : []);
  const counts = $derived(Object.fromEntries(SHEET_TABS.map((k) => {
    const list = tabRows(k);
    return [k, { n: list.length, fail: list.filter((r) => r.status === 'fail').length }];
  })) as Record<SheetTab, { n: number; fail: number }>);
  const planFamily = $derived(tab === 'beam' || tab === 'vertical' ? tab : null);
  const structPlan = $derived(planFamily && structView === 'plan' && level ? structurePlanOf(planFamily, levelOfStorey(planFamily === 'beam' ? 'line' : 'column', level, order) ?? level, rows) : null);
  $effect(() => { if (planFamily && structView === 'plan' && !schedule && !level && levels.length) level = levels[0]!; });
  const levelPlan = $derived(level ? rows.slabPlan.find((p) => p.level === levelOfStorey('slab', level, order)) : rows.slabPlan[0]);
  const f1 = (v: number) => fmt(v, 1);
  const f2 = (v: number) => fmt(v, 2);

  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy() { node.remove(); } };
  }
  function onkey(e: KeyboardEvent) { if (e.key !== 'Escape') return; if (plansOpen) plansOpen = false; else onclose(); }
  const openRow = $derived(openKey ? shown.find((r) => r.key === openKey) : undefined);
  const pick = () => { highlight = []; };
  const matShare = $derived.by(() => { void modelStore.designData; return criteriaOf(designData().designOptions?.criteria).footingMatShare; });
  const matCover = $derived.by(() => { if (footingView.some((r) => r.group?.kind === 'mat')) return null; const c = footingCover(footingView.filter((r) => !r.cap)); return c && c.share > matShare ? c : null; });
  const planLevels = $derived(drawableLevels({ ...rows, footing: footingView }));
  const drawable = $derived(Object.values(planLevels).some(levels => levels.length));
  const drawable3D = $derived(rows.line.length + rows.column.length + rows.wall.length + rows.slabPlan.length + footingView.length > 0
    || rows.stair.some(row => !!row.design && row.demand.place));
  const proposals = $derived(shown.filter((r): r is Exclude<ListRow, { family: 'punching' }> => r.family !== 'punching'));
  function adoptShown() {
    if (!schedule && currentSheetRows(rows)) adoptAll(proposals);
  }
  async function openFromSchedule(el: ElementRef, marks: string[]) {
    const plan = el.key.startsWith('slabplan:');
    schedule = false;
    failingOnly = false;
    editedOnly = false;
    tab = tabOf(el.family);
    slabView = plan ? 'plan' : 'panels';
    structView = 'list';
    level = plan ? storey({ family: 'slab', level: el.level }) : '';
    openKey = plan ? null : el.key;
    highlight = marks;
    await tick();
    const target = plan ? document.querySelector('[data-testid="rc-plan-svg"]') : document.querySelector(`[data-testid="rc-row"][data-key="${CSS.escape(el.key)}"]`);
    target?.scrollIntoView({ block: 'start' });
  }
  async function openFromPlan(key: string) {
    structView = 'list';
    failingOnly = false;
    editedOnly = false;
    openKey = key;
    highlight = [];
    await tick();
    document.querySelector(`[data-testid="rc-row"][data-key="${CSS.escape(key)}"]`)?.scrollIntoView({ block: 'start' });
  }
  $effect(() => {
    const id = rcSheetsNav.footing;
    if (id === null || sheetsRun.progress || !sheetsRun.rows || stale) return;
    const key = foundationResults.rowKey(id);
    untrack(() => { rcSheetsNav.clearFooting(); if (!key) return; schedule = false; level = ''; void openFromPlan(key); });
  });
  $effect(() => fullScreenWorkspace.enter(onclose));

  const PANES_FROM = 1000;
  let desk = $state<HTMLElement | null>(null);
  let deskWidth = $state(0), mainWidth = $state(0);
  const beside = $derived(!!sheetsRun.rows && !sheetsRun.progress && !schedule && !uiStore.isMobile && deskWidth >= PANES_FROM);
  const planBeside = $derived(beside && rcPanes.fold !== 'side');
  const paneRow = $derived.by(() => {
    if (!openKey) return null;
    if (openRow) return { key: openRow.key, name: openRow.name, storey: storey(openRow), keys: [openRow.key] };
    const pier = vitems.flatMap((it) => (it.kind === 'pier' && it.pier.key === openKey ? [it.pier] : []))[0];
    return pier ? { key: pier.key, name: pier.name, storey: storey({ family: 'pier', level: pier.level }), keys: [...pier.walls, ...pier.columns].map((r) => r.key) } : null;
  });
  async function openFromPane(family: SheetFamily | 'line', key: string) {
    const r = paneRows[family].find((x) => x.key === key);
    if (!r) return;
    if (rcPanes.fold === 'main') rcPanes.setFold(null);
    tab = family === 'line' ? 'beam' : tabOf(family);
    slabView = 'panels';
    if (level && storey(r as { family: StoreyFamily; level?: string }) !== level) level = '';
    await openFromPlan(key);
  }

  let unifying = $state(false);
  let tabBar = $state<HTMLElement | null>(null);
  $effect(() => {
    void tab; void schedule;
    const bar = tabBar;
    void tick().then(() => {
      const on = bar?.querySelector<HTMLElement>('[aria-selected="true"]');
      if (bar && on) bar.scrollLeft = on.offsetLeft - bar.offsetLeft - (bar.clientWidth - on.offsetWidth) / 2;
    });
  });
  let head = $state<HTMLElement | null>(null);
  const FIT_STEPS = 3;
  // An expression, not a literal: with data-fit="0" written out the compiler drops every [data-fit="2"] rule as unused.
  const fitStart: number = 0;
  $effect(() => {
    const el = head;
    if (!el) return;
    const refit = () => {
      for (let step = 0; step <= FIT_STEPS; step++) {
        el.dataset.fit = String(step);
        if (el.scrollWidth <= el.clientWidth) break;
      }
    };
    refit();
    const ro = new ResizeObserver(refit);
    ro.observe(el);
    const mo = new MutationObserver(refit);
    mo.observe(el, { childList: true, subtree: true, characterData: true });
    return () => { ro.disconnect(); mo.disconnect(); };
  });
</script>

<svelte:window onkeydown={onkey} />

<div class="rcw st-pro-surface" class:st-panel-scrollbars={uiStore.panelScrollbars && !uiStore.isMobile} use:portal role="dialog" aria-modal="true" aria-label={t('rcSheets.title')} data-testid="rc-sheets-workspace">
  <header class="rcw-head" title={basisText} bind:this={head} data-testid="rc-head" data-fit={fitStart}>
    <strong class="rcw-name">{t('rcSheets.title')}</strong>
    <span class="rcw-code" data-testid="rc-code"><RcCodePicker compact /></span>
    <span class="rcw-dim rcw-basis">{basisText}</span>
    {#if stale && !sheetsRun.progress}<span class="rcw-dim rcw-stale" data-testid="rc-stale">{t('rcSheets.staleShort')}</span><button type="button" class="rcs-btn" onclick={() => (resultsStore.results3D ? designSheets() : solveAndDesign())} disabled={sheetsSolve.busy} data-testid="rc-redesign">{t('rcSheets.redesign')}</button>{/if}
    <div class="rcw-tabs" role="tablist" bind:this={tabBar}>
      {#each SHEET_TABS as k (k)}
        <button type="button" role="tab" aria-selected={!schedule && tab === k} class:on={!schedule && tab === k} data-testid={`rc-tab-${k}`} title={t(`rcSheets.tab.${k}`)} onclick={() => { tab = k; schedule = false; level = ''; openKey = null; highlight = []; }}>
          {#if k === 'vertical'}<span class="tl-long">{t('rcSheets.tab.vertical')}</span><span class="tl-short">{t('rcSheets.tab.verticalShort')}</span>{:else}{t(`rcSheets.tab.${k}`)}{/if} <small>{counts[k].n}{counts[k].fail ? ` · ${counts[k].fail} ✗` : ''}</small>
        </button>
      {/each}
      <button type="button" role="tab" aria-selected={schedule} class:on={schedule} data-testid="rc-tab-schedule" onclick={() => { schedule = true; openKey = null; }}>{t('rcSheets.bbs.title')}</button>
    </div>
    <div class="rcw-tools">
      {#if !schedule}
      <label class="rcw-ctl" title={t('rcSheets.col.level')} data-testid="rc-level-filter"><span class="wide">{t('rcSheets.col.level')}</span>
        <select bind:value={level} aria-label={t('rcSheets.col.level')}>
          <option value="">{t('rcSheets.allLevels')}</option>
          {#each levels as l (l)}<option value={l}>{storeyLabel(l, t)}</option>{/each}
        </select>
      </label>
      <label class="rcw-ctl" title={t('rcSheets.onlyFailing')}><input type="checkbox" bind:checked={failingOnly} aria-label={t('rcSheets.onlyFailing')} /> <span class="wide">{t('rcSheets.onlyFailing')}</span><span class="narrow">{t('rcSheets.status.fail')}</span></label>
      <label class="rcw-ctl" title={t('rcSheets.onlyEdited')}><input type="checkbox" bind:checked={editedOnly} aria-label={t('rcSheets.onlyEdited')} data-testid="rc-only-edited" /> <span class="wide">{t('rcSheets.onlyEdited')}</span><span class="narrow">{t('rcSheets.onlyEdited')}</span></label>
      <button type="button" class="rcs-btn" title={t('rcSheets.adoptAll')} onclick={adoptShown} disabled={!proposals.length || !currentSheetRows(rows)}><span class="wide">{t('rcSheets.adoptAll')}</span><span class="narrow">{t('rcSheets.adoptAllShort')}</span></button>
      <button type="button" class="rcs-btn" title={t('rcSheets.unify.title')} aria-expanded={unifying} onclick={() => (unifying = !unifying)} disabled={!sheetsRun.rows || !currentSheetRows(rows)} data-testid="rc-unify-open">{t('rcSheets.unify.open')}</button>
      {/if}
      <button type="button" class="rcs-btn" title={t('rcSheets.plans.export')} onclick={() => (plansOpen = true)} disabled={!sheetsRun.rows || !drawable} data-testid="rc-plans-export"><span class="wide">{t('rcSheets.plans.export')}</span><span class="narrow">{t('rcSheets.plans.exportShort')}</span></button>
      <button type="button" class="rcs-btn" onclick={() => { rebarView.row = null; rebarView.level = ''; rebarView.on = true; onclose(); }} disabled={!drawable3D} title={t('rcSheets.r3d.title')} aria-label={t('rcSheets.r3d.title')} data-testid="rc-view-3d-all"><span class="wide">{t('rcSheets.r3d.title')}</span><span class="narrow">3D</span></button>
      <button type="button" class="rcs-btn" title={t('rcSheets.export')} onclick={() => downloadRcSheets(rows, t)} data-testid="rc-export-workbook" disabled={stale || !rows.beam.length && !rows.column.length && !rows.slab.length && !rows.wall.length && !rows.punching.length && !rows.footing.length && !rows.stair.length}><span class="wide">{t('rcSheets.export')}</span><span class="narrow">{t('rcSheets.exportShort')}</span></button>
    </div>
    <SheetNoticesChip {notices} />
    <button type="button" class="rcs-btn rcw-close" onclick={onclose} aria-label={t('rcSheets.close')} data-testid="rc-close">✕</button>
  </header>
  <div class="rcw-notices"><CodeCombinationsNotice /><SheetNotices {notices} /></div>

  {#if plansOpen}
    <RcPlansExport {rows} current={openRow && openRow.family !== 'punching' ? { key: openRow.key, name: openRow.name } : null} onclose={() => (plansOpen = false)} />
  {/if}
  <div class="rcw-desk" bind:this={desk} bind:clientWidth={deskWidth}>
  {#if beside && rcPanes.fold === 'main'}<button type="button" class="rcw-fold" onclick={() => rcPanes.setFold(null)} data-testid="rc-unfold-main"><span>{t('rcSheets.pane.sheet')}</span></button>{/if}
  <div class="rcw-body" class:gone={beside && rcPanes.fold === 'main'} bind:clientWidth={mainWidth} style:--rcw-w="{mainWidth}px" style:flex={beside && !rcPanes.fold ? `0 0 ${rcPanes.split * 100}%` : undefined}>
    {#if unifying && sheetsRun.rows && !schedule}<RcUnifyPanel {rows} {fmt} onclose={() => (unifying = false)} />{/if}
    {#if sheetsRun.progress}
      <div class="rcw-empty"><RcSheetsProgress progress={sheetsRun.progress} /></div>
    {:else if !sheetsRun.rows && !resultsStore.results3D}
      <p class="rcw-empty" data-testid="rc-not-solved">{t(sheetsSolve.busy ? 'rcSheets.solving' : 'rcSheets.solveFirst')}</p>
      <button type="button" class="rcs-btn primary" onclick={() => solveAndDesign()} disabled={sheetsSolve.busy} data-testid="rc-solve-design">{t('rcSheets.solveAndDesign')}</button>
    {:else if !sheetsRun.rows}
      <button type="button" class="rcs-btn primary" onclick={designSheets} data-testid="rc-design">{t('rcSheets.design')}</button>
    {:else if schedule}
      <RcScheduleView {rows} onopen={openFromSchedule} />
    {:else if !all.length}
      <p class="rcw-empty" data-testid="rc-empty">{t(rows.basis === 'none' ? 'rcSheets.solveFirst' : `rcSheets.empty.${tab}`)}</p>
    {:else}
      {#if tab === 'slab' && (!planBeside || slabView === 'plan')}
        <div class="rcw-views" role="tablist" aria-label={t('rcSheets.slabView.label')}>
          <button type="button" role="tab" aria-selected={slabView === 'panels'} class:on={slabView === 'panels'} onclick={() => (slabView = 'panels')} data-testid="rc-slab-view-panels">{t('rcSheets.slabView.panels')}</button>
          <button type="button" role="tab" aria-selected={slabView === 'plan'} class:on={slabView === 'plan'} onclick={() => { slabView = 'plan'; if (!level && levelPlan) level = storey({ family: 'slab', level: levelPlan.level }); }} disabled={!rows.slabPlan.length} data-testid="rc-slab-view-plan">{t('rcSheets.slabView.plan')}</button>
        </div>
      {/if}
      {#if planFamily && (!planBeside || structView === 'plan')}
        <div class="rcw-views" role="tablist" aria-label={t('rcSheets.structView.label')}>
          <button type="button" role="tab" aria-selected={structView === 'list'} class:on={structView === 'list'} onclick={() => (structView = 'list')} data-testid="rc-struct-view-list">{t('rcSheets.structView.list')}</button>
          <button type="button" role="tab" aria-selected={structView === 'plan'} class:on={structView === 'plan'} onclick={() => { structView = 'plan'; if (!level && levels.length) level = levels[0]!; }} data-testid="rc-struct-view-plan">{t('rcSheets.slabView.plan')}</button>
        </div>
      {/if}
      {#if tab === 'footing'}
        <RcFootingLayouts layouts={rows.footingLayouts ?? []} adopted={rows.foundation ?? null} bind:preview={footingPreview.system}>
          {#snippet sizingField()}
            <select id="rfl-sizing" value={sizing} onchange={(e) => setFootingSizing((e.currentTarget as HTMLSelectElement).value as typeof sizing)} data-testid="rc-footing-sizing">
              {#each FOOTING_SIZINGS as m (m)}<option value={m}>{t(`rcSheets.footSizing.${m}`)}</option>{/each}
            </select>
          {/snippet}
          {#snippet lines()}<RcPropertyLines rows={footingView} />{/snippet}
        </RcFootingLayouts>
        {#if matCover}<p class="rcw-mat" data-testid="rc-footing-mat">{tp('rcSheets.foot.matCover', { share: Math.round(matCover.share * 100), limit: Math.round(matShare * 100), footings: Math.round(matCover.footings), plan: Math.round(matCover.plan) })}</p>{/if}
      {/if}
      {#if tab === 'slab' && slabView === 'plan'}
        {#if levelPlan}{#key levelPlan.level}<RcSlabPlan plan={levelPlan} {highlight} />{/key}{:else}<p class="hint" data-testid="rc-slab-plan-missing">{tp('rcSheets.planFig.missingLevel', { level: storeyLabel(level, t) })}</p>{/if}
      {:else if structPlan}
        {#key `${structPlan.family}:${structPlan.level}`}<RcStructurePlan plan={structPlan} onopen={openFromPlan} />{/key}
      {:else if tab === 'vertical'}
        <RcVerticalTable items={vitems} {rows} {code} {endZones} {slabCover} {edited} bind:openKey onpick={pick} onleave={onclose} />
      {:else}
      <table class="rcw-table st-cards" use:cardTable data-testid={`rc-table-${tab}`}>
        <thead>
          {#if tab === 'beam'}
            <tr><th>{t('rcSheets.col.name')}</th><th>{t('rcSheets.col.level')}</th><th class="n">{t('rcSheets.line.spans')}</th><th class="n">L</th>
              <th>{t('rcSheets.line.runBottom')}</th><th>{t('rcSheets.line.runTop')}</th><th>{t('rcSheets.line.supports')}</th><th>{t('rcSheets.line.spans')} +</th><th>{t('rcSheets.col.stirrups')}</th><th class="n">{t('rcSheets.col.ratio')}</th><th>{t('rcSheets.col.governs')}</th><th>{t('rcSheets.col.status')}</th></tr>
          {:else if tab === 'punching'}
            <tr><th>{t('rcSheets.col.name')}</th><th>{t('rcSheets.col.level')}</th><th>{t('rcSheets.s.punchPosition')}</th><th class="n">Vu</th><th class="n">φVc</th><th class="n">{t('rcSheets.col.ratio')}</th><th>{t('rcSheets.col.governs')}</th><th>{t('rcSheets.col.status')}</th></tr>
          {:else if tab === 'stair'}
            <tr><th>{t('rcSheets.col.name')}</th><th>{t('rcSheets.col.level')}</th><th>{t('rcSheets.stair.col.flight')}</th><th class="n">ℓ</th><th class="n">h</th>
              <th>{t('rcSheets.stair.bars.main')}</th><th>{t('rcSheets.stair.bars.top')}</th><th>{t('rcSheets.stair.bars.dist')}</th><th class="n">{t('rcSheets.col.ratio')}</th><th>{t('rcSheets.col.governs')}</th><th>{t('rcSheets.col.status')}</th></tr>
          {:else if tab === 'footing'}
            <tr><th>{t('rcSheets.col.name')}</th><th>{t('rcSheets.col.level')}</th><th>{t('rcSheets.foot.kind')}</th><th>B × L × h</th><th class="n">N</th><th class="n">{t('rcSheets.foot.soil')}</th>
              <th>{t('rcSheets.foot.mesh.x')}</th><th>{t('rcSheets.foot.mesh.y')}</th><th>{t('rcSheets.foot.dowels')}</th><th class="n">{t('rcSheets.col.ratio')}</th><th>{t('rcSheets.col.governs')}</th><th>{t('rcSheets.col.status')}</th></tr>
          {:else}
            <tr><th>{t('rcSheets.col.name')}</th><th>{t('rcSheets.col.level')}</th><th>{t('rcSheets.col.slabKind')}</th><th class="n">h</th><th>Lx × Ly</th>
              {#each SLAB_FACES as f (f)}<th>{t(`rcSheets.face.${f}`)}</th>{/each}<th class="n">{t('rcSheets.col.ratio')}</th><th>{t('rcSheets.col.governs')}</th><th>{t('rcSheets.col.status')}</th></tr>
          {/if}
        </thead>
        <tbody>
          {#each shown as r (r.key)}
            {@const mark = rowMark(r, r.family === 'line' ? spansOf(r) : [], edited.has(r.key))}
            <tr class="row st-{heldStatus(r.status)}" class:open={openKey === r.key} class:none={mark?.kind === 'none' || mark?.kind === 'needs'} onclick={() => { openKey = openKey === r.key ? null : r.key; highlight = []; }} data-testid="rc-row" data-key={r.key}>
              <td class="nm">{r.name}{#if mark?.kind === 'none' || mark?.kind === 'needs'}<span class="tag none" title={t(mark.title)} data-testid={mark.kind === 'none' ? 'rc-no-arrangement-tag' : 'rc-needs-input-tag'}>✕</span>{:else if mark?.kind === 'proposal'}<span class="tag" title={t('rcSheets.showingProposal')}>P</span>{:else if mark?.kind === 'edited'}<span class="tag" title={t('rcSheets.editedByHand')} data-testid="rc-edited-tag">✎</span>{/if}</td>
              <td>{storeyLabel(storey(r), t)}</td>
              {#if r.family === 'line'}
                {@const extra = extraBarsText(r, t('rcSheets.line.bentShort'))}
                <td class="n">{r.spans.length}</td>
                <td class="n">{f2(r.length)}</td>
                <td>{r.adopted.bottom.count} Ø{r.adopted.bottom.dia}</td>
                <td>{r.adopted.top.count} Ø{r.adopted.top.dia}</td>
                <td data-testid="rc-line-supports">{extra.supports}</td>
                <td data-testid="rc-line-spans">{extra.spans}{#if r.bentNotes.length && !r.bars.some((b) => b.kind === 'bent')} <span class="dim" title={r.bentNotes.map((n) => tp(`rcSheets.line.noBent.${n.reason}`, { span: n.span !== undefined ? r.spans[n.span]?.name ?? '' : '', clause: n.clause ?? '' })).join(' ')} data-testid="rc-line-no-bent">{` · ${t('rcSheets.line.noBentShort')}`}</span>{/if}{#if r.sides?.length}<div class="dim" data-testid="rc-line-sides">{t('rcSheets.line.kind.side')}: {[...new Set(r.sides.map((x) => sidesText(x.perSide, x.dia)))].join(' · ')}</div>{/if}</td>
                <td>{[...new Set((r.adopted.stirrups ?? []).map((x) => stirrupsLabel(x)))].join(' · ')}</td>
              {:else if r.family === 'beam'}
                <td>{fmt(r.b * 100, 0)}×{fmt(r.h * 100, 0)}</td>
                <td class="n">{f1(Math.max(r.demand.start.pos.value, r.demand.span.pos.value, r.demand.end.pos.value))}</td>
                <td class="n">{f1(Math.max(r.demand.start.neg.value, r.demand.span.neg.value, r.demand.end.neg.value, r.demand.negAny.value))}</td>
                <td class="n">{f1(r.demand.vu.value)}</td>
                <td class="n">{f1(r.demand.tu.value)}</td>
                <td><span class="need">{f2(r.req.bottom)}</span> {groupsLabel(r.adopted.bottom)} <span class="dim">({f2(groupsArea(r.adopted.bottom))})</span></td>
                <td><span class="need">{f2(r.req.top)}</span> {groupsLabel(r.adopted.top)} <span class="dim">({f2(groupsArea(r.adopted.top))})</span></td>
                <td>{stirrupsLabel(r.adopted.stirrups)}</td>
                <td data-testid="rc-beam-sides">{sidesLabel(r.adopted.torsionLong, f2)}{#if !r.req.torsionNeglected}&nbsp;<span class="dim">({f2(r.req.al)})</span>{/if}</td>
              {:else if r.family === 'punching'}
                <td data-testid="rc-punch-position">{r.position === 'interior' || r.position === 'edge' || r.position === 'corner' ? t(`rcSheets.punchPos.${r.position}`) : '—'}</td>
                <td class="n">{f1(r.vu)}</td>
                <td class="n">{f1(r.phiVc)}</td>
              {:else if r.family === 'stair'}
                {@const bar = (b: { dia: number; spacing: number } | undefined) => (b ? meshLabel(b) : '—')}
                <td data-testid="rc-stair-flight">{#if r.demand.spec.ramp}{fmt(r.section.run, 2)} × {fmt(r.section.rise, 2)} m{:else}{r.demand.spec.steps} × {fmt(r.demand.spec.riser * 100, 1)}/{fmt(r.demand.spec.tread * 100, 1)}{/if}{#if r.demand.source === 'model'}<span class="dim" title={t('rcSheets.stair.fromModel')}> · {t('rcSheets.stair.model')}</span>{/if}</td>
                <td class="n">{r.design ? f2(r.design.geometry.span) : '—'}</td>
                <td class="n">{fmt(r.demand.spec.waist * 100, 0)}</td>
                <td>{bar(r.adopted.main)}</td>
                <td>{bar(r.adopted.top)}</td>
                <td>{bar(r.adopted.dist)}</td>
              {:else if r.family === 'footing'}
                <td data-testid="rc-footing-kind" data-kind={r.cap ? 'pileCap' : r.group ? r.group.kind : r.combined ? 'combined' : r.edge?.position ?? 'centred'}>{r.cap ? t('rcSheets.footKind.pileCap') : r.group ? t(`rcSheets.footKind.${r.group.kind}`) : r.combined ? t('rcSheets.footKind.combined') : t(`rcSheets.footPos.${r.edge?.position ?? 'centred'}`)}{#if r.cap}<span class="dim"> · {r.cap.piles.length} Ø{Math.round(r.cap.diameter * 100)}</span>{/if}{#if r.edge}<span class="dim"> · {t(`rcSheets.footBal.short.${r.edge.balance}`)}</span>{/if}{#if r.group}<span class="dim"> · {r.group.columns.length}</span>{/if}</td>
                <td>{r.B > 0 ? `${fmt(r.B * 100, 0)}×${fmt(r.L * 100, 0)}×${fmt(r.h * 100, 0)}` : '—'}</td>
                <td class="n">{r.demand.service ? f1(r.demand.service.N + (r.demand.carried?.service?.N ?? 0)) : '—'}</td>
                <td class="n">{r.bearing ? `${fmt(r.bearing.qMax, 0)} / ${r.bearing.allowable ? fmt(r.bearing.allowable, 0) : '—'}` : '—'}</td>
                <td>{meshText(r.adopted.x)}</td>
                <td>{meshText(r.adopted.y)}</td>
                <td>{r.adopted.dowels && !r.uncovered ? dowelsText(r) : '—'}</td>
              {:else if r.family === 'slab'}
                {@const kind = slabSpanKind(r, rows.slabPlan)}
                <td title={t(`rcSheets.slabKind.${kind}.long`)} data-testid="rc-slab-kind" data-kind={kind}>{t(`rcSheets.slabKind.${kind}`)}</td>
                <td class="n">{fmt(r.h * 100, 0)}</td>
                <td>{f2(r.lx)} × {f2(r.ly)}</td>
                {#each SLAB_FACES as f (f)}
                  <td><span class="need">{f2(r.faces[f].asReq)}</span> {r.adopted[f].dia ? meshLabel(r.adopted[f]) : '—'} <span class="dim">({f2(meshArea(r.adopted[f]))})</span></td>
                {/each}
              {/if}
              <RcVerdictCells reading={r.family === 'line' ? readLine(r, spansOf(r)) : readRow(r)} />
              <td class="stc" data-testid="rc-row-status">{t(needs(r) ?? (nothingFits(r) ? 'rcSheets.status.noArrangement' : r.family === 'footing' && onlyOverlaps(r) ? 'rcSheets.status.overlap' : `rcSheets.status.${heldStatus(r.status)}`))}</td>
            </tr>
            {#if openKey === r.key}
              <tr class="detail">
                <td colspan="14"><div class="rcw-detail">
                  {#if r.family === 'line'}
                    <button type="button" class="rcs-btn rcw-3d" onclick={() => { showRebarOf(r); onclose(); }} data-testid="rc-view-3d">{t('rcSheets.r3d.show')}</button>
                    <RcGiveToLike {rows} of={r.key} />
                    <RcLineDetail line={r} spans={spansOf(r)} onleave={onclose} {highlight} />
                  {:else}
                    <RcRowDetail row={r} {rows} {code} {endZones} {slabCover} onleave={onclose} onopen={(key) => (openKey = key)} />
                  {/if}
                </div></td>
              </tr>
            {/if}
          {/each}
        </tbody>
      </table>
      {/if}
    {/if}
  </div>
  {#if beside && rcPanes.fold !== 'side'}
    {#if !rcPanes.fold}<RcPaneDivider {desk} />{/if}
    <RcSidePanes rows={paneRows} row={paneRow} storey={level} onopen={openFromPane} />
  {:else if beside}<button type="button" class="rcw-fold" onclick={() => rcPanes.setFold(null)} data-testid="rc-unfold-side"><span>{t('rcSheets.pane.views')}</span></button>{/if}
  </div>
  <FailuresBar foot />
</div>

<style>
  .rcw { position: fixed; inset: 0; z-index: 1000; background: var(--st-surface); color: var(--st-text); display: flex; flex-direction: column; }
  .rcw-head { display: flex; align-items: center; flex-wrap: nowrap; gap: 8px; padding: 8px 12px; border-bottom: 1px solid var(--st-hair); }
  .rcw-name { flex: none; white-space: nowrap; }
  .rcw-code { flex: none; }
  .rcw-basis { flex: 1 1 0; min-width: 0; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .rcw-tools { flex: none; display: flex; align-items: center; gap: 8px; white-space: nowrap; }
  .rcw-close { flex: none; min-width: 30px; min-height: 28px; font-size: 0.85rem; }
  .narrow { display: none; }
  .rcw-head:not([data-fit="0"]) .rcw-basis { display: none; }
  .rcw-head:not([data-fit="0"]) .rcw-tabs { margin-left: auto; }
  .rcw-head:not([data-fit="0"]) .rcw-code :global(.rcc > span) { display: none; }
  .rcw-head:not([data-fit="0"]) .rcw-tools .wide { display: none; }
  .rcw-head:not([data-fit="0"]) .rcw-tools .narrow { display: inline; }
  .rcw-head[data-fit="2"] .rcw-tabs small, .rcw-head[data-fit="3"] .rcw-tabs small { display: none; }
  .rcw-head[data-fit="2"] .rcw-name, .rcw-head[data-fit="3"] .rcw-name { display: none; }
  .tl-short { display: none; }
  .rcw-head[data-fit="2"] .tl-long, .rcw-head[data-fit="3"] .tl-long { display: none; }
  .rcw-head[data-fit="2"] .tl-short, .rcw-head[data-fit="3"] .tl-short { display: inline; }
  .rcw-head[data-fit="2"] .rcw-code, .rcw-head[data-fit="3"] .rcw-code { flex: 0 1 auto; min-width: 9rem; }
  .rcw-head[data-fit="2"] .rcw-code :global(:is(.rcc, select)), .rcw-head[data-fit="3"] .rcw-code :global(:is(.rcc, select)) { width: 100%; min-width: 0; }
  .rcw-head[data-fit="2"] .rcw-tabs button, .rcw-head[data-fit="3"] .rcw-tabs button { padding-left: 6px; padding-right: 6px; }
  .rcw-head[data-fit="2"] .rcw-tools, .rcw-head[data-fit="3"] .rcw-tools { gap: 5px; }
  .rcw-head[data-fit="3"] { flex-wrap: wrap; }
  .rcw-head[data-fit="3"] .rcw-code { flex: 1 1 0; max-width: max-content; }
  .rcw-head[data-fit="3"] .rcw-tools { margin-left: auto; }
  .rcw-head[data-fit="3"] .rcw-tabs { order: 1; flex: 1 1 100%; min-width: 0; margin-left: 0; overflow-x: auto; scrollbar-width: thin; }
  .rcw-head strong { font-family: var(--st-display); font-size: 0.9rem; }
  .rcw-dim { font-size: 0.72rem; color: var(--st-text-3); }
  .rcw-stale { color: var(--st-warn); }
  .rcw-code { font-size: 0.72rem; font-weight: 600; border: 1px solid var(--st-hair); border-radius: 4px; padding: 1px 6px; color: var(--st-text); }
  .rcw-tabs { flex: none; display: flex; flex-wrap: nowrap; gap: 2px; }
  .rcw-tabs button { flex: none; white-space: nowrap; }
  .rcw-tabs button { border: 1px solid var(--st-hair); background: var(--st-surface-2); color: var(--st-text-2); border-radius: 4px; padding: 3px 10px; font-size: 0.76rem; cursor: pointer; }
  .rcw-tabs button.on { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .rcw-tabs small { opacity: 0.75; }
  .rcw-ctl { display: flex; align-items: center; gap: 4px; font-size: 0.72rem; color: var(--st-text-2); }
  .rcw-ctl select { font-size: 0.72rem; background: var(--st-surface); color: var(--st-text); border: 1px solid var(--st-hair); border-radius: 4px; }
  .rcs-btn { font-size: 0.72rem; border: 1px solid var(--st-hair); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 3px 8px; cursor: pointer; }
  .rcs-btn:disabled { opacity: 0.5; cursor: default; }
  .rcw-3d { float: right; margin: 2px 0 4px 8px; }
  .rcw-notices:not(:empty) { padding: 6px 12px 0; }
  .rcw-desk { flex: 1; min-height: 0; display: flex; }
  .rcw-body { flex: 1; min-width: 0; min-height: 0; overflow: auto; padding: 8px 12px 16px; box-sizing: border-box; }
  .rcw-body.gone { display: none; }
  .rcw-fold { flex: none; width: 26px; padding: 12px 0; border: solid var(--st-hair); border-width: 0 1px; background: var(--st-surface-2); color: var(--st-text-2); font-size: 0.72rem; cursor: pointer; }
  .rcw-fold:hover { color: var(--st-text); background: var(--st-surface); }
  .rcw-fold span { writing-mode: vertical-rl; }
  .rcw-empty { color: var(--st-text-2); font-size: 0.8rem; max-width: 60ch; }
  .rcw-table { width: 100%; border-collapse: collapse; font-size: 0.74rem; }
  th { position: sticky; top: 0; z-index: 1; background: var(--st-surface-2); text-align: left; font-weight: 600; color: var(--st-text-2); padding: 4px 6px; border-bottom: 1px solid var(--st-hair); white-space: nowrap; }
  td { padding: 3px 6px; border-bottom: 1px solid var(--st-hair); white-space: nowrap; }
  tr.row { cursor: pointer; scroll-margin-top: 32px; }
  tr.row:hover { background: var(--st-surface-2); }
  tr.open { background: var(--st-surface-2); }
  .n { text-align: right; font-family: var(--st-mono); }
  .need { font-family: var(--st-mono); color: var(--st-text-3); margin-right: 4px; }
  .need::after { content: ' →'; }
  .dim { color: var(--st-text-3); }
  .nm { font-weight: 600; }
  .tag { margin-left: 4px; font-size: 0.62rem; border: 1px solid var(--st-hair); border-radius: 3px; padding: 0 3px; color: var(--st-text-3); }
  .stc { font-weight: 600; }
  tr.st-ok .stc { color: var(--st-ok); }
  tr.st-held .stc { color: var(--st-warn); }
  tr.st-warn .stc { color: var(--st-text-2); }
  tr.st-fail .stc { color: var(--st-danger); }
  .tag.none { color: var(--st-danger); border-color: var(--st-danger); }
  tr.none td:not(.nm):not(.stc) { color: var(--st-text-3); font-style: italic; }
  tr.detail td { white-space: normal; padding: 8px; background: var(--st-surface); }
  .rcw-detail { position: sticky; left: 8px; max-width: calc(var(--rcw-w, 100vw) - 48px); min-width: 0; }
  tr.detail :global(.rce) { margin-bottom: 8px; }
  .rcw-views { display: flex; gap: 2px; margin-bottom: 6px; }
  .rcw-views button { border: 1px solid var(--st-hair); background: var(--st-surface-2); color: var(--st-text-2); border-radius: 4px; padding: 3px 10px; font-size: 0.74rem; cursor: pointer; }
  .rcw-views button.on { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .rcw-views button:disabled { opacity: 0.5; cursor: default; }
  .rcw-mat { margin: 6px 0; font-size: 0.75rem; color: var(--st-warn); max-width: 90ch; }
</style>
