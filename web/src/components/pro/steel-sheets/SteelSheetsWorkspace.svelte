<script lang="ts">
  /**
   * The steel sheets full screen: a tab per family with a row per piece, each opening in place to
   * its checks, its profile and its stability assumptions, and the cut list. The proposals (the
   * lightest profile of each group's family that passes) are read in the background after each
   * check, and adopting them writes the profiles, solves and checks again as one undo step.
   */
  import { num } from '../../../lib/steel-sheets/format';
  import { t, tp } from '../../../lib/i18n';
  import { modelStore, uiStore } from '../../../lib/store';
  import { proposalCriteria, steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import { roleCounts } from '../../../lib/steel-sheets/sheet';
  import { codeValidated } from '../../../lib/steel-sheets/maturity';
  import RcTestingNotice from '../rc-sheets/RcTestingNotice.svelte';
  import SteelLeftOut from './SteelLeftOut.svelte';
  import { downloadSteelWorkbook } from '../../../lib/steel-sheets/download';
  import { fullScreenWorkspace } from '../../../lib/store/fullscreen-workspace.svelte';
  import { piecesCsv } from '../../../lib/steel-sheets/export';
  import { downloadText } from '../../../lib/store/file';
  import { activeCombinations } from '../../../lib/store/active-results';
  import { resultsStore } from '../../../lib/store';
  import SteelCodePicker from './SteelCodePicker.svelte';
  import SteelPieceTable from './SteelPieceTable.svelte';
  import SteelCutListView from './SteelCutListView.svelte';
  import SteelFixReport from './SteelFixReport.svelte';
  import SteelUnifyPanel from './SteelUnifyPanel.svelte';
  import SteelSheetProgress from './SteelSheetProgress.svelte';
  import { familyByWeight } from '../../../lib/engine/steel/profile-optimise';
  import type { ProfileFamily } from '../../../lib/data/steel-profiles';
  import { SHEET_TABS, type SheetTab } from './tabs';

  let { onclose, tab = $bindable<SheetTab>('column') }: { onclose: () => void; tab?: SheetTab } = $props();

  let level = $state('');
  let failingOnly = $state(false);
  let proposedOnly = $state(false);
  let openKey = $state<string | null>(null);
  let selected = $state<ReadonlySet<string>>(new Set());
  let showUnify = $state(false);
  let bulkProfile = $state('');

  const sheet = $derived(steelSheets.sheet);
  const validated = $derived(codeValidated(steelSheets.code));
  const combos = $derived.by(() => { void resultsStore.results3D; return activeCombinations().length; });
  const proposals = $derived(steelSheets.proposals);
  const criteria = $derived.by(() => { void modelStore.designData; return proposalCriteria(); });
  const levels = $derived.by(() => {
    const z = new Map((modelStore.model.grid?.levels ?? []).map((l) => [l.name, l.z]));
    const zOf = (l: string) => z.get(l) ?? (Number.parseFloat(l) || 0);
    return [...new Set((sheet?.pieces ?? []).filter((p) => tab === 'cut' || p.role === tab).map((p) => p.level ?? ''))].filter(Boolean).sort((a, b) => zOf(a) - zOf(b));
  });
  const shown = $derived((sheet?.pieces ?? []).filter((p) => p.role === tab
    && (!level || p.level === level)
    && (!failingOnly || p.verdict === 'fail')
    && (!proposedOnly || proposals.get(p.groupKey)?.kind === 'change')));
  /** The groups on screen with a proposal to change, or failing with theirs not read yet (found when adopted). */
  const toAdopt = $derived([...new Set(shown.map((p) => p.groupKey))].filter((k) => proposals.get(k)?.kind === 'change'
    || (!proposals.has(k) && shown.some((p) => p.groupKey === k && p.verdict === 'fail'))));

  const picked = $derived((sheet?.pieces ?? []).filter((p) => selected.has(p.key)));
  /** The groups of the picked pieces with a proposal to change, or failing with theirs not read yet. */
  const pickedToAdopt = $derived([...new Set(picked.map((p) => p.groupKey))].filter((k) => proposals.get(k)?.kind === 'change'
    || (!proposals.has(k) && picked.some((p) => p.groupKey === k && p.verdict === 'fail'))));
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

  function portal(node: HTMLElement) {
    document.body.appendChild(node);
    return { destroy() { node.remove(); } };
  }
  function onkey(e: KeyboardEvent) {
    if (e.key !== 'Escape') return;
    if (showUnify) showUnify = false;
    else if (openKey) openKey = null;
    else onclose();
  }
  $effect(() => fullScreenWorkspace.enter(onclose));
  function choose(k: SheetTab) { tab = k; level = ''; openKey = null; }
  function exportCsv() {
    if (!sheet || tab === 'cut') return;
    downloadText(piecesCsv(sheet.pieces, tab, proposals, t, (v) => t(v === 'ok' && !validated ? 'steelSheet.verdict.provisional' : `steelSheet.verdict.${v}`)), `${t(`steelSheet.role.${tab}`)}.csv`, 'text/csv');
  }
</script>

<svelte:window onkeydown={onkey} />

<div class="ssw st-pro-surface" class:st-panel-scrollbars={uiStore.panelScrollbars && !uiStore.isMobile} use:portal role="dialog" aria-modal="true" aria-label={t('steelSheet.title')} data-testid="steel-sheets-workspace">
  <header class="ssw-head">
    <strong class="ssw-name">{t('steelSheet.title')}</strong>
    <SteelCodePicker compact />
    <span class="ssw-dim">{combos ? tp('steelSheet.basis', { n: combos }) : t('steelSheet.basisSingle')}</span>
    {#if steelSheets.outOfDate}
      <span class="ssw-dim warn" data-testid="steel-sheet-stale">{t('steelSheet.staleShort')}</span>
      <button type="button" class="ssw-btn" onclick={() => steelSheets.recalculate()} disabled={steelSheets.busy} data-testid="steel-sheet-recalculate">{t('steelSheet.recalculate')}</button>
    {/if}
    {#if steelSheets.proposing}<span class="ssw-dim" role="status" data-testid="steel-proposing">{tp('steelSheet.proposing', steelSheets.proposing)}</span>{/if}
    {#if steelSheets.busy && !steelSheets.progress}<span class="ssw-dim" role="status">{t('steelSheet.busy')}</span>{/if}
    <div class="ssw-tabs" role="tablist">
      {#each SHEET_TABS as k (k)}
        {@const c = k === 'cut' ? null : roleCounts(sheet?.pieces ?? [], k)}
        <button type="button" role="tab" aria-selected={tab === k} class:on={tab === k} onclick={() => choose(k)} data-testid="steel-tab-{k}">
          {k === 'cut' ? t('steelSheet.tab.cut') : t(`steelSheet.role.${k}`)}
          {#if c}<small>{c.n}{c.fail ? ` · ${c.fail} ✗` : ''}</small>{/if}
        </button>
      {/each}
    </div>
    {#if tab !== 'cut'}
      <div class="ssw-tools">
        <label class="ssw-ctl"><span>{t('steelSheet.col.level')}</span>
          <select bind:value={level} data-testid="steel-level-filter">
            <option value="">{t('steelSheet.allLevels')}</option>
            {#each levels as l (l)}<option value={l}>{l}</option>{/each}
          </select>
        </label>
        <label class="ssw-ctl"><input type="checkbox" bind:checked={failingOnly} data-testid="steel-only-failing" /> {t('steelSheet.onlyFailing')}</label>
        <label class="ssw-ctl"><input type="checkbox" bind:checked={proposedOnly} data-testid="steel-only-proposed" /> {t('steelSheet.onlyProposed')}</label>
        <label class="ssw-ctl" title={t('steelSheet.criteria.targetTitle')}>{t('steelSheet.criteria.target')}
          <input class="num" type="number" min="50" max="100" step="5" value={Math.round((criteria.target ?? 1) * 100)} onchange={(e) => { const v = Number(e.currentTarget.value); if (v >= 50 && v <= 100) steelSheets.setCriteria({ target: v / 100 }); }} disabled={steelSheets.busy} data-testid="steel-criteria-target" />
        </label>
        <label class="ssw-ctl" title={t('steelSheet.criteria.depthTitle')}>{t('steelSheet.criteria.depth')}
          <input class="num" type="number" min="0" step="10" value={criteria.maxDepth ?? ''} placeholder="—" onchange={(e) => steelSheets.setCriteria({ maxDepth: Number(e.currentTarget.value) || 0 })} disabled={steelSheets.busy} data-testid="steel-criteria-depth" />
        </label>
        <button type="button" class="ssw-btn" title={t('steelSheet.fixFailingTitle')} onclick={() => steelSheets.correctFailing()} disabled={steelSheets.busy || steelSheets.outOfDate || failingGroups === 0} data-testid="steel-fix-failing">{tp('steelSheet.fixFailing', { n: failingGroups })}</button>
        <button type="button" class="ssw-btn" class:on={showUnify} aria-pressed={showUnify} onclick={() => (showUnify = !showUnify)} disabled={!sheet} data-testid="steel-unify-open">{t('steelSheet.unify.open')}</button>
        <button type="button" class="ssw-btn primary" title={t('steelSheet.adoptTitle')} onclick={() => steelSheets.adopt(toAdopt)} disabled={steelSheets.busy || steelSheets.outOfDate || toAdopt.length === 0} data-testid="steel-adopt">{tp('steelSheet.adopt', { n: toAdopt.length })}</button>
        <button type="button" class="ssw-btn" onclick={exportCsv} disabled={!sheet || steelSheets.outOfDate || steelSheets.busy} title={steelSheets.outOfDate ? t('steelSheet.exportStale') : undefined} data-testid="steel-export-csv">{t('steelSheet.exportCsv')}</button>
        <button type="button" class="ssw-btn" onclick={() => downloadSteelWorkbook(t)} disabled={!sheet || steelSheets.outOfDate || steelSheets.busy} title={steelSheets.outOfDate ? t('steelSheet.exportStale') : undefined} data-testid="steel-export-xlsx">{t('steelSheet.exportXlsx')}</button>
      </div>
    {/if}
    <button type="button" class="ssw-btn ssw-close" onclick={onclose} aria-label={t('steelSheet.close')} data-testid="steel-sheets-close">✕</button>
  </header>

  <div class="ssw-body">
    <div data-testid="steel-testing-notice"><RcTestingNotice /></div>
    <SteelSheetProgress />
    <SteelLeftOut />
    {#if steelSheets.error}<p class="ssw-err" role="alert">{t(steelSheets.error)}</p>{/if}
    {#if steelSheets.fix}<SteelFixReport run={steelSheets.fix} />{/if}
    {#if showUnify && sheet && tab !== 'cut'}<SteelUnifyPanel />{/if}
    {#if picked.length && tab !== 'cut'}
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
          <button type="button" class="ssw-btn" onclick={assignPicked} disabled={steelSheets.busy || !bulkProfile} title={t('steelSheet.bulk.assignTitle')} data-testid="steel-bulk-assign">{t('steelSheet.bulk.assign')}</button>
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
    {:else if tab === 'cut'}
      <SteelCutListView pieces={sheet.pieces} stale={steelSheets.outOfDate || steelSheets.busy} {validated} onopen={(p) => { tab = p.role; level = ''; failingOnly = false; proposedOnly = false; openKey = p.key; }} />
    {:else if shown.length === 0}
      <p class="ssw-empty" data-testid="steel-role-empty">{t(roleCounts(sheet.pieces, tab).n ? 'steelSheet.emptyFilter' : 'steelSheet.emptyRole')}</p>
    {:else}
      <SteelPieceTable pieces={shown} {sheet} {proposals} {validated} bind:openKey bind:selected onleave={onclose} />
    {/if}
    </div>
  </div>
</div>

<style>
  .ssw { position: fixed; inset: 0; z-index: 1000; background: var(--st-surface); color: var(--st-text); display: flex; flex-direction: column; }
  .ssw-head { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; padding: 8px 12px; border-bottom: 1px solid var(--st-hair); }
  .ssw-name { white-space: nowrap; }
  .ssw-dim { font-size: 0.72rem; color: var(--st-text-3); white-space: nowrap; }
  .ssw-dim.warn { color: var(--st-amber-text); }
  .ssw-tabs { display: flex; gap: 2px; margin-left: auto; }
  .ssw-tabs button { font: inherit; font-size: 0.76rem; padding: 5px 10px; background: none; border: 0; border-bottom: 2px solid transparent; color: var(--st-text-2); cursor: pointer; white-space: nowrap; }
  .ssw-tabs button.on { color: var(--st-text); border-bottom-color: var(--st-interactive); }
  .ssw-tabs small { color: var(--st-text-3); margin-left: 3px; }
  .ssw-tools { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
  .ssw-ctl { display: inline-flex; align-items: center; gap: 4px; font-size: 0.72rem; color: var(--st-text-2); white-space: nowrap; }
  .ssw-ctl .num { width: 56px; font: inherit; font-size: 0.72rem; height: 26px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  .ssw-ctl select { font: inherit; font-size: 0.72rem; height: 26px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  .ssw-btn { font: inherit; font-size: 0.74rem; border: 1px solid var(--st-hair-strong); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 4px 10px; cursor: pointer; white-space: nowrap; }
  .ssw-btn.primary { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .ssw-btn:disabled { opacity: 0.5; cursor: default; }
  .ssw-btn:focus-visible, .ssw-tabs button:focus-visible, .ssw-ctl select:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .ssw-close { min-width: 30px; }
  .ssw-btn.on { border-color: var(--st-interactive); }
  .ssw-bulk { display: flex; align-items: center; flex-wrap: wrap; gap: 8px 12px; padding: 6px 10px; border-radius: 6px; background: var(--st-selected-bg); font-size: 0.74rem; position: sticky; top: 0; z-index: 2; }
  .ssw-body { flex: 1; overflow: auto; padding: 10px 12px; display: flex; flex-direction: column; gap: 8px; }
  .ssw-err { margin: 0; font-size: 0.74rem; color: var(--st-red-text); }
  .ssw-empty { margin: 0; font-size: 0.76rem; color: var(--st-text-3); }
  .ssw-main { display: flex; flex-direction: column; gap: 8px; transition: opacity 0.15s; }
  .ssw-main.working { opacity: 0.5; pointer-events: none; }
  @media (max-width: 720px) { .ssw-tabs { margin-left: 0; width: 100%; overflow-x: auto; } }
</style>
