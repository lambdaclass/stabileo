<script lang="ts">
  import { heldCsv, heldWords } from '../../../lib/store/combination-gaps.svelte';
  import CodeCombinationsNotice from '../CodeCombinationsNotice.svelte';
  /**
   * The steel sheets full screen: a tab per family with a row per piece, each opening in place to
   * its checks, its profile and its stability assumptions; the order to the mill and the cut list.
   * The proposals (the lightest profile of each group's family that passes, a pair of angles when no
   * single one does) are read in the background after each check, and adopting them writes the
   * profiles, solves and checks again as one undo step. The design data opens beside the sheet.
   */
  import { num } from '../../../lib/steel-sheets/format';
  import { t, tp } from '../../../lib/i18n';
  import { modelStore, uiStore } from '../../../lib/store';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import { roleCounts } from '../../../lib/steel-sheets/sheet';
  import { codeValidated } from '../../../lib/steel-sheets/maturity';
  import { unevaluated } from '../../../lib/steel-sheets/proposals';
  import { missingData } from '../../../lib/steel-sheets/missing';
  import SheetNotices from '../sheet-notices/SheetNotices.svelte';
  import SheetNoticesChip from '../sheet-notices/SheetNoticesChip.svelte';
  import { currentSteelNotices } from '../../../lib/store/steel-sheets-notices';
  import { downloadSteelWorkbook } from '../../../lib/steel-sheets/download';
  import { fullScreenWorkspace } from '../../../lib/store/fullscreen-workspace.svelte';
  import { piecesCsv } from '../../../lib/steel-sheets/export';
  import { downloadText } from '../../../lib/store/file';
  import { activeCombinations } from '../../../lib/store/active-results';
  import { resultsStore } from '../../../lib/store';
  import SteelCodePicker from './SteelCodePicker.svelte';
  import SteelPieceTable from './SteelPieceTable.svelte';
  import SteelCutListView from './SteelCutListView.svelte';
  import SteelOrderView from './SteelOrderView.svelte';
  import SteelFixReport from './SteelFixReport.svelte';
  import SteelUnifyPanel from './SteelUnifyPanel.svelte';
  import SteelSheetProgress from './SteelSheetProgress.svelte';
  import SteelDesignData from './SteelDesignData.svelte';
  import Tip from './Tip.svelte';
  import { familyByWeight } from '../../../lib/engine/steel/profile-optimise';
  import type { ProfileFamily } from '../../../lib/data/steel-profiles';
  import SteelFatigue from './SteelFatigue.svelte';
  import SteelVibration from './SteelVibration.svelte';
  import ProConnectionsTab from '../ProConnectionsTab.svelte';
  import CompositeEditor from '../desk/materials/CompositeEditor.svelte';
  import MaterialResults from '../desk/materials/MaterialResults.svelte';
  import SpecialFloorsEditor from '../desk/special/SpecialFloorsEditor.svelte';
  import { usesNbrStability } from '../../../lib/store/steel-demand-basis';
  import { isRoleTab, sheetTabs, tabLabel, type SheetTab } from './tabs';
  import FailuresBar from '../FailuresBar.svelte';
  import { steelFailingNav } from '../../../lib/store/steel-sheets-failing.svelte';
  import { untrack } from 'svelte';

  let { onclose, tab = $bindable<SheetTab>('column') }: { onclose: () => void; tab?: SheetTab } = $props();

  let level = $state('');
  let failingOnly = $state(false);
  $effect(() => {
    const asked = steelFailingNav.pending;
    if (!asked) return;
    steelFailingNav.clear();
    untrack(() => { tab = asked; failingOnly = isRoleTab(asked); proposedOnly = false; level = ''; openKey = null; });
  });
  let proposedOnly = $state(false);
  let openKey = $state<string | null>(null);
  let selected = $state<ReadonlySet<string>>(new Set());
  let showUnify = $state(false);
  let showData = $state(false);
  let bulkProfile = $state('');

  const sheet = $derived(steelSheets.sheet);
  const notices = $derived(currentSteelNotices());
  const isRole = $derived(isRoleTab(tab));
  const tabs = $derived(sheetTabs(usesNbrStability()));
  $effect(() => { if (!tabs.includes(tab)) tab = 'beam'; });
  const validated = $derived(codeValidated(steelSheets.code));
  const combos = $derived.by(() => { void resultsStore.results3D; return activeCombinations().length; });
  const proposals = $derived(steelSheets.proposals);
  const missing = $derived(missingData(sheet));
  const zOf = $derived.by(() => {
    const z = new Map((modelStore.model.grid?.levels ?? []).map((l) => [l.name, l.z]));
    return (l: string) => z.get(l) ?? (Number.parseFloat(l) || 0);
  });
  const levelsOf = (keep: (role: string) => boolean) => [...new Set((sheet?.pieces ?? []).filter((p) => keep(p.role)).map((p) => p.level ?? ''))].filter(Boolean).sort((a, b) => zOf(a) - zOf(b));
  const levels = $derived(levelsOf((r) => !isRole || r === tab));
  const shown = $derived((sheet?.pieces ?? []).filter((p) => p.role === tab
    && (!level || p.level === level)
    && (!failingOnly || p.verdict === 'fail')
    && (!proposedOnly || proposals.get(p.groupKey)?.kind === 'change')));
  /** The groups on screen with a proposal to change, or failing with theirs not read yet (found when adopted). */
  const adoptable = (keys: Iterable<string>, pieces: typeof shown) => [...new Set(keys)].filter((k) => proposals.get(k)?.kind === 'change'
    || (!proposals.has(k) && pieces.some((p) => p.groupKey === k && p.verdict === 'fail')));
  const toAdopt = $derived(adoptable(shown.map((p) => p.groupKey), shown));
  const adoptKg = $derived(toAdopt.reduce((s, k) => { const p = proposals.get(k); return s + (p?.kind === 'change' ? p.deltaKg : 0); }, 0));
  /** Groups on screen kept at their weight because a check of theirs had no data to run. */
  const floored = $derived((sheet?.groups ?? []).filter((g) => shown.some((p) => p.groupKey === g.key) && g.members.some(unevaluated)).length);
  const adoptWhy = $derived(
    steelSheets.outOfDate ? t('steelSheet.adopt.stale')
      : toAdopt.length ? t('steelSheet.adoptTitle')
        : steelSheets.proposing ? tp('steelSheet.proposing', steelSheets.proposing)
          : floored ? tp('steelSheet.adopt.floored', { n: floored })
            : t('steelSheet.adopt.none'),
  );

  const picked = $derived((sheet?.pieces ?? []).filter((p) => selected.has(p.key)));
  const pickedToAdopt = $derived(adoptable(picked.map((p) => p.groupKey), picked));
  /** One catalogue family for all the picked pieces, else none: a profile is offered from it only. */
  const pickedFamily = $derived.by(() => {
    const fams = new Set(picked.map((p) => p.profile?.family ?? ''));
    return fams.size === 1 && !fams.has('') ? ([...fams][0] as ProfileFamily) : null;
  });
  const bulkChoices = $derived(pickedFamily ? familyByWeight(pickedFamily) : []);
  const failingGroups = $derived((sheet?.groups ?? []).filter((g) => g.verdict === 'fail' && g.profile).length);
  async function assignPicked() {
    const profile = bulkChoices.find((p) => p.name === bulkProfile);
    if (!profile) return;
    await steelSheets.assignProfile(picked.flatMap((p) => p.elementIds), profile);
    selected = new Set();
    bulkProfile = '';
  }
  async function adoptPicked() {
    await steelSheets.adopt(pickedToAdopt);
    selected = new Set();
  }
  function openUnify() {
    showUnify = !showUnify;
    if (showUnify && !steelSheets.unify) steelSheets.planUnify();
  }

  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy() { node.remove(); } };
  }
  function onkey(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    if (showData) showData = false;
    else if (showUnify) showUnify = false;
    else if (openKey) openKey = null;
    else onclose();
  }
  $effect(() => fullScreenWorkspace.enter(onclose));
  function choose(k: SheetTab) { tab = k; level = ''; openKey = null; }
  function exportCsv() {
    if (!sheet || !isRoleTab(tab)) return;
    const said = heldWords(t);
    downloadText(heldCsv(piecesCsv(sheet.pieces, tab, proposals, t, (v) => said(v === 'ok' && !validated ? 'steelSheet.verdict.provisional' : `steelSheet.verdict.${v}`))), `${t(`steelSheet.role.${tab}`)}.csv`, 'text/csv');
  }
  const openPiece = (p: { role: SheetTab; key: string }) => { tab = p.role; level = ''; failingOnly = false; proposedOnly = false; openKey = p.key; };
</script>

<svelte:window onkeydown={onkey} />

<div class="ssw st-pro-surface" class:st-panel-scrollbars={uiStore.panelScrollbars && !uiStore.isMobile} use:portal role="dialog" aria-modal="true" aria-label={t('steelSheet.title')} data-testid="steel-sheets-workspace">
  <header class="ssw-head">
    <strong class="ssw-name">{t('steelSheet.title')}</strong>
    <SteelCodePicker compact />
    <span class="ssw-dim ssw-basis">{combos ? tp('steelSheet.basis', { n: combos }) : t('steelSheet.basisSingle')}</span>
    {#if missing.firstOrder}<span class="ssw-dim warn" data-testid="steel-missing-first-order">{tp('steelSheet.missing.firstOrderShort', { n: missing.firstOrder })}</span><Tip text={t('steelSheet.missing.firstOrderHint')} />{/if}
    {#if steelSheets.outOfDate}
      <span class="ssw-dim warn" data-testid="steel-sheet-stale">{t('steelSheet.staleShort')}</span>
      <button type="button" class="ssw-btn" onclick={() => steelSheets.recalculate()} disabled={steelSheets.busy} data-testid="steel-sheet-recalculate">{t('steelSheet.recalculate')}</button>
    {/if}
    {#if steelSheets.proposing}<span class="ssw-dim" role="status" data-testid="steel-proposing">{tp('steelSheet.proposing', steelSheets.proposing)}</span>{/if}
    {#if steelSheets.busy && !steelSheets.progress}<span class="ssw-dim" role="status">{t('steelSheet.busy')}</span>{/if}
    <div class="ssw-tabs" role="tablist">
      {#each tabs as k (k)}
        {@const c = isRoleTab(k) ? roleCounts(sheet?.pieces ?? [], k) : null}
        <button type="button" role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => choose(k)} data-testid="steel-tab-{k}">
          {t(tabLabel(k))}
          {#if c}<small>{c.n}{c.fail ? ` · ${c.fail} ✗` : ''}</small>{/if}
        </button>
      {/each}
    </div>
    <button type="button" class="ssw-btn" class:on={showData} aria-pressed={showData} onclick={() => (showData = !showData)} data-testid="steel-dd-toggle">{t('designData.title')}{#if missing.joints || missing.angles}<span class="ssw-due" data-testid="steel-dd-due">{t('steelSheet.missing.badge')}</span>{/if}</button>
    <SheetNoticesChip {notices} />
    <button type="button" class="ssw-btn ssw-close" onclick={onclose} aria-label={t('steelSheet.close')} data-testid="steel-sheets-close">✕</button>
    {#if isRole}
      <div class="ssw-tools">
        <label class="ssw-ctl"><span>{t('steelSheet.col.level')}</span>
          <select bind:value={level} data-testid="steel-level-filter">
            <option value="">{t('steelSheet.allLevels')}</option>
            {#each levels as l (l)}<option value={l}>{l}</option>{/each}
          </select>
        </label>
        <label class="ssw-ctl"><input type="checkbox" bind:checked={failingOnly} data-testid="steel-only-failing" /> {t('steelSheet.onlyFailing')}</label>
        <label class="ssw-ctl"><input type="checkbox" bind:checked={proposedOnly} data-testid="steel-only-proposed" /> {t('steelSheet.onlyProposed')}</label>
        <span class="ssw-sep"></span>
        <span class="ssw-act">
          <button type="button" class="ssw-btn primary" onclick={() => steelSheets.adopt(toAdopt)} disabled={steelSheets.busy || steelSheets.outOfDate || toAdopt.length === 0} data-testid="steel-adopt">
            {tp('steelSheet.adopt', { n: toAdopt.length })}{#if adoptKg} <span class="kg">{adoptKg > 0 ? '+' : '−'}{num(Math.abs(adoptKg), 0)} kg</span>{/if}
          </button>
          <Tip text={adoptWhy} testid="steel-adopt-why" />
        </span>
        <span class="ssw-act">
          <button type="button" class="ssw-btn" onclick={() => steelSheets.correctFailing()} disabled={steelSheets.busy || steelSheets.outOfDate || failingGroups === 0} data-testid="steel-fix-failing">{tp('steelSheet.fixFailing', { n: failingGroups })}</button>
          <Tip text={t('steelSheet.fixFailingTitle')} />
        </span>
        <button type="button" class="ssw-btn" class:on={showUnify} aria-pressed={showUnify} onclick={openUnify} disabled={!sheet} data-testid="steel-unify-open">{t('steelSheet.unify.open')}</button>
        <button type="button" class="ssw-btn" onclick={exportCsv} disabled={!sheet || steelSheets.outOfDate || steelSheets.busy} title={steelSheets.outOfDate ? t('steelSheet.exportStale') : undefined} data-testid="steel-export-csv">{t('steelSheet.exportCsv')}</button>
        <button type="button" class="ssw-btn" onclick={() => downloadSteelWorkbook(t)} disabled={!sheet || steelSheets.outOfDate || steelSheets.busy} title={steelSheets.outOfDate ? t('steelSheet.exportStale') : undefined} data-testid="steel-export-xlsx">{t('steelSheet.exportXlsx')}</button>
      </div>
    {/if}
  </header>

  <div class="ssw-frame">
    <div class="ssw-body">
      <CodeCombinationsNotice />
      <SheetNotices {notices} />
      <SteelSheetProgress />
      {#if steelSheets.error}<p class="ssw-err" role="alert">{t(steelSheets.error)}</p>{/if}
      {#if steelSheets.fix}<SteelFixReport run={steelSheets.fix} />{/if}
      {#if showUnify && sheet && isRole}<SteelUnifyPanel oncriteria={() => (showData = true)} onclose={() => (showUnify = false)} />{/if}
      {#if picked.length && isRole}
        <div class="ssw-bulk" role="toolbar" aria-label={t('steelSheet.bulk.label')} data-testid="steel-bulk">
          <strong>{tp('steelSheet.bulk.selected', { n: picked.length })}</strong>
          <button type="button" class="ssw-btn primary" onclick={adoptPicked} disabled={steelSheets.busy || steelSheets.outOfDate || pickedToAdopt.length === 0} data-testid="steel-bulk-adopt">{tp('steelSheet.adopt', { n: pickedToAdopt.length })}</button>
          {#if pickedFamily}
            <label class="ssw-ctl">{t('steelSheet.bulk.profile')}
              <select bind:value={bulkProfile} data-testid="steel-bulk-profile">
                <option value="">—</option>
                {#each bulkChoices as p (p.name)}<option value={p.name}>{p.name} · {num(p.weight, 1)} kg/m</option>{/each}
              </select>
            </label>
            <button type="button" class="ssw-btn" onclick={assignPicked} disabled={steelSheets.busy || !bulkProfile} data-testid="steel-bulk-assign">{t('steelSheet.bulk.assign')}</button>
            <Tip text={t('steelSheet.bulk.assignTitle')} />
          {:else}
            <span class="ssw-dim">{t('steelSheet.bulk.mixed')}</span>
          {/if}
          <button type="button" class="ssw-btn" onclick={() => (selected = new Set())} data-testid="steel-bulk-clear">{t('steelSheet.bulk.clear')}</button>
        </div>
      {/if}
      <div class="ssw-main" class:working={!!steelSheets.progress} aria-busy={!!steelSheets.progress}>
      {#if !sheet}
        <p class="ssw-empty" data-testid="steel-sheet-need-solve">{t('steelSheet.needSolve')}</p>
        <button type="button" class="ssw-btn primary" onclick={() => steelSheets.recalculate()} disabled={steelSheets.busy}>{t('steelSheet.recalculate')}</button>
      {:else if tab === 'order'}
        <SteelOrderView pieces={sheet.pieces} levels={levelsOf(() => true)} onopen={openPiece} />
      {:else if tab === 'cut'}
        <SteelCutListView pieces={sheet.pieces} stale={steelSheets.outOfDate || steelSheets.busy} {validated} onopen={openPiece} />
      {:else if tab === 'vibration'}
        <SteelVibration pieces={sheet.pieces} {validated} onopen={openPiece} />
      {:else if tab === 'fatigue'}
        <SteelFatigue pieces={sheet.pieces} {validated} onopen={openPiece} />
      {:else if tab === 'joints'}
        <ProConnectionsTab />
      {:else if tab === 'composite'}
        <CompositeEditor open />
        <MaterialResults families={['composite']} sheet />
        <SpecialFloorsEditor only={['composite']} />
      {:else if shown.length === 0}
        <p class="ssw-empty" data-testid="steel-role-empty">{t(roleCounts(sheet.pieces, tab as never).n ? 'steelSheet.emptyFilter' : 'steelSheet.emptyRole')}</p>
      {:else}
        <SteelPieceTable pieces={shown} {sheet} {proposals} {validated} bind:openKey bind:selected onleave={onclose} />
      {/if}
      </div>
    </div>
    {#if showData}
      <aside class="ssw-data" aria-label={t('designData.title')} data-testid="steel-dd-drawer">
        <div class="ssw-data-h"><strong>{t('designData.title')}</strong><button type="button" class="ssw-btn" onclick={() => (showData = false)} aria-label={t('steelSheet.close')}>✕</button></div>
        <SteelDesignData {missing} />
      </aside>
    {/if}
  </div>
  <FailuresBar foot />
</div>

<style>
  .ssw { position: fixed; inset: 0; z-index: 1000; background: var(--st-surface); color: var(--st-text); display: flex; flex-direction: column; }
  .ssw-head { position: relative; display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; padding: 8px 54px 8px 12px; border-bottom: 1px solid var(--st-hair); }
  .ssw-name { white-space: nowrap; }
  /* The side panel says it too: the tools come first on a laptop. */
  @media (max-width: 1560px) { .ssw-basis { display: none; } }
  .ssw-dim { font-size: 0.72rem; color: var(--st-text-3); white-space: nowrap; }
  .ssw-dim.warn { color: var(--st-amber-text); }
  .ssw-tabs { display: flex; gap: 2px; margin-left: auto; }
  .ssw-tabs button { font: inherit; font-size: 0.76rem; padding: 5px 10px; background: none; border: 0; border-bottom: 2px solid transparent; color: var(--st-text-2); cursor: pointer; white-space: nowrap; }
  .ssw-tabs button.on { color: var(--st-text); border-bottom-color: var(--st-interactive); }
  .ssw-tabs small { color: var(--st-text-3); margin-left: 3px; }
  .ssw-tools { flex-basis: 100%; display: flex; align-items: center; gap: 8px 12px; flex-wrap: wrap; }
  .ssw-sep { flex: 1; }
  .ssw-act { display: inline-flex; align-items: center; gap: 4px; }
  .ssw-ctl { display: inline-flex; align-items: center; gap: 4px; font-size: 0.72rem; color: var(--st-text-2); white-space: nowrap; }
  .ssw-ctl select { font: inherit; font-size: 0.72rem; height: 26px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  .ssw-btn { font: inherit; font-size: 0.74rem; border: 1px solid var(--st-hair-strong); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 4px 10px; cursor: pointer; white-space: nowrap; }
  .ssw-btn.primary { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .ssw-btn:disabled { opacity: 0.5; cursor: default; }
  .ssw-btn .kg { margin-left: 6px; font-variant-numeric: tabular-nums; opacity: 0.85; }
  .ssw-btn:focus-visible, .ssw-tabs button:focus-visible, .ssw-ctl select:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .ssw-close { position: absolute; top: 8px; right: 12px; min-width: 30px; }
  .ssw-due { margin-left: 6px; padding: 0 6px; border-radius: 8px; background: color-mix(in srgb, var(--st-warn) 18%, transparent); color: var(--st-amber-text); font-size: 0.66rem; font-weight: 600; }
  .ssw-btn.on { border-color: var(--st-interactive); }
  .ssw-bulk { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; padding: 6px 10px; border-radius: 6px; background: var(--st-selected-bg); font-size: 0.74rem; position: sticky; top: 0; z-index: 2; }
  .ssw-frame { flex: 1; min-height: 0; display: flex; }
  .ssw-body { flex: 1; min-width: 0; overflow: auto; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; }
  .ssw-data { width: 320px; flex: none; overflow: auto; border-left: 1px solid var(--st-hair); padding: 10px 12px; background: var(--st-surface); }
  .ssw-data-h { display: flex; align-items: center; justify-content: space-between; font-size: 0.8rem; }
  .ssw-err { margin: 0; font-size: 0.74rem; color: var(--st-red-text); }
  .ssw-empty { margin: 0; font-size: 0.76rem; color: var(--st-text-3); }
  .ssw-main { display: flex; flex-direction: column; gap: 8px; transition: opacity 0.15s; }
  .ssw-main.working { opacity: 0.5; pointer-events: none; }
  @media (max-width: 720px) {
    .ssw-tabs { margin-left: 0; width: 100%; overflow-x: auto; }
    .ssw-data { position: absolute; inset: 0 0 0 auto; width: min(100%, 360px); border-left-color: var(--st-hair-strong); }
  }
</style>
