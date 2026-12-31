<script lang="ts">
  import CodeCombinationsNotice from '../CodeCombinationsNotice.svelte';
  /**
   * The steel sheets' place in the side panel, laid out as the RC sheets': the code, where the check
   * stands, each family with how many of its pieces fail, the order, the way into the sheets and the
   * design data they read. The sheets themselves open full screen (`SteelSheetsWorkspace`).
   */
  import { untrack } from 'svelte';
  import { t, tp } from '../../../lib/i18n';
  import { modelStore, resultsStore } from '../../../lib/store';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import { roleCounts } from '../../../lib/steel-sheets/sheet';
  import { ROLE_ORDER } from '../../../lib/steel-sheets/groups';
  import { missingData } from '../../../lib/steel-sheets/missing';
  import { num } from '../../../lib/steel-sheets/format';
  import SheetNotices from '../sheet-notices/SheetNotices.svelte';
  import SheetNoticesChip from '../sheet-notices/SheetNoticesChip.svelte';
  import { currentSteelNotices } from '../../../lib/store/steel-sheets-notices';
  import Icon from '../../ribbon/Icon.svelte';
  import { downloadSteelWorkbook } from '../../../lib/steel-sheets/download';
  import { activeCombinations } from '../../../lib/store/active-results';
  import { usesNbrStability } from '../../../lib/store/steel-demand-basis';
  import NbrStability from './NbrStability.svelte';
  import SteelCodePicker from './SteelCodePicker.svelte';
  import SteelSheetsWorkspace from './SteelSheetsWorkspace.svelte';
  import SteelSheetProgress from './SteelSheetProgress.svelte';
  import Tip from './Tip.svelte';
  import SteelDesignData from './SteelDesignData.svelte';
  import type { SheetTab } from './tabs';
  import { steelFailingNav } from '../../../lib/store/steel-sheets-failing.svelte';
  import { steelSheetsNav } from '../../../lib/store/steel-sheets-nav.svelte';

  let open = $state(false);
  let tab = $state<SheetTab>('column');
  let dataOpen = $state(false);
  const notices = $derived(currentSteelNotices());
  const sheet = $derived(steelSheets.sheet);
  const solved = $derived(!!resultsStore.results3D);
  const combos = $derived.by(() => { void resultsStore.results3D; return activeCombinations().length; });
  const missing = $derived(missingData(sheet));
  const tonnes = $derived((sheet?.pieces ?? []).reduce((s, p) => s + p.kgPerM * p.cutLength, 0) / 1000);

  $effect(() => {
    if (steelSheets.readable && (!steelSheets.sheet || steelSheets.resolvedSince || steelSheets.codeChanged) && !steelSheets.busy && !steelSheets.declined) untrack(() => steelSheets.verify());
  });

  function openAt(k: SheetTab) { tab = k; open = true; }
  $effect(() => { if (steelFailingNav.pending) open = true; });
  $effect(() => { if (steelSheetsNav.pending) openAt(steelSheetsNav.take()!); });
  const firstTab = (): SheetTab => ROLE_ORDER.find((r) => roleCounts(sheet?.pieces ?? [], r).n > 0) ?? 'order';
</script>

<div class="ssp" data-testid="steel-sheets-panel">
  <div class="ssp-top"><SteelCodePicker about={t('steelSheet.lede')} /><SheetNoticesChip {notices} /></div>
  <CodeCombinationsNotice />
  <SheetNotices {notices} />
  <NbrStability />
  {#if !open}<SteelSheetProgress />{/if}
  {#if steelSheets.error}<p class="ssp-err" role="alert" data-testid="steel-sheet-error">{t(steelSheets.error)}</p>{/if}

  {#if !solved && !sheet}
    <p class="ssp-note" data-testid="steel-sheet-need-solve">{t('steelSheet.needSolve')}</p>
    <button type="button" class="ssp-btn primary" onclick={() => steelSheets.recalculate()} disabled={steelSheets.busy} data-testid="steel-sheet-recalculate">{t('steelSheet.recalculate')}</button>
  {:else if sheet}
    {#if steelSheets.outOfDate}
      <p class="ssp-warn" data-testid="steel-sheet-stale">{#if steelSheets.manual.length}{tp('steelSheet.staleManual', { n: steelSheets.manual.length })}{:else}{t('steelSheet.stale')}{/if}</p>
      <button type="button" class="ssp-btn primary" onclick={() => steelSheets.recalculate()} disabled={steelSheets.busy} data-testid="steel-sheet-recalculate">{t('steelSheet.recalculate')}</button>
    {/if}
    <p class="ssp-basis">{combos ? tp('steelSheet.basis', { n: combos }) : t('steelSheet.basisSingle')}{#if missing.firstOrder}<span class="ssp-fo" data-testid="steel-missing-first-order"> · {tp('steelSheet.missing.firstOrderShort', { n: missing.firstOrder })}</span><Tip text={t('steelSheet.missing.firstOrderHint')} />{/if}</p>
    {#if sheet.pieces.length === 0}
      <p class="ssp-note" data-testid="steel-sheet-empty">{t('steelSheet.noSteel')}</p>
    {:else}
      <ul class="ssp-fams">
        {#each ROLE_ORDER as role (role)}
          {@const c = roleCounts(sheet.pieces, role)}
          <li><button type="button" onclick={() => openAt(role)} disabled={!c.n} data-testid="steel-open-{role}">
            <span>{t(`steelSheet.role.${role}`)}</span>
            <span class="cnt">{c.n}{#if c.fail} · <b class="fail">{c.fail} ✗</b>{/if}{#if c.incomplete} · <b class="inc">{c.incomplete} ?</b>{/if}</span>
          </button></li>
        {/each}
        <li><button type="button" onclick={() => openAt('order')} data-testid="steel-open-order"><span>{t('steelSheet.tab.order')}</span><span class="cnt">{num(tonnes, 2)} t</span></button></li>
        <li><button type="button" onclick={() => openAt('cut')} data-testid="steel-open-cut"><span>{t('steelSheet.tab.cut')}</span><span class="cnt">{sheet.pieces.length}</span></button></li>
        <li><button type="button" onclick={() => openAt('joints')} data-testid="steel-open-joints"><span>{t('desk.tab.joint')}</span></button></li>
        <li><button type="button" onclick={() => openAt('composite')} data-testid="steel-open-composite"><span>{t('mat.scope.composite')}</span></button></li>
        {#if usesNbrStability()}<li><button type="button" onclick={() => openAt('vibration')} data-testid="steel-open-vibration"><span>{t('vib.title')}</span></button></li>
          <li><button type="button" onclick={() => openAt('fatigue')} data-testid="steel-open-fatigue"><span>{t('fat.title')}</span></button></li>{/if}
      </ul>
      <div class="ssp-actions">
        <button type="button" class="ssp-btn primary" onclick={() => openAt(firstTab())} data-testid="steel-sheets-open">{t('steelSheet.open')}</button>
        <button type="button" class="ssp-btn" onclick={() => downloadSteelWorkbook(t)} disabled={steelSheets.outOfDate || steelSheets.busy} title={steelSheets.outOfDate ? t('steelSheet.exportStale') : undefined} data-testid="steel-panel-xlsx">{t('steelSheet.exportXlsx')}</button>
      </div>
    {/if}
  {:else}
    <button type="button" class="ssp-btn primary" onclick={() => steelSheets.verify()} disabled={steelSheets.busy} data-testid="steel-sheet-verify">{t('steelSheet.verify')}</button>
  {/if}

  <details class="ssp-more" bind:open={dataOpen} data-testid="steel-design-data-fold">
    <summary class="ssp-dd-btn" data-testid="steel-dd-edit"><Icon name="settings" size={14} /><span>{t('designData.title')}</span>{#if missing.joints || missing.angles}<span class="ssp-due" data-testid="steel-dd-due">{t('steelSheet.missing.badge')}</span>{/if}<span class="ssp-dd-caret" aria-hidden="true">›</span></summary>
    {#if dataOpen}<SteelDesignData {missing} />{/if}
  </details>
</div>

{#if open}
  {#key modelStore.loadEpoch}<SteelSheetsWorkspace bind:tab onclose={() => (open = false)} />{/key}
{/if}

<style>
  .ssp-top { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
  .ssp { display: flex; flex-direction: column; gap: 8px; padding: 8px 10px; color: var(--st-text); }
  .ssp-intro { margin: 0; font-size: 0.76rem; line-height: 1.45; color: var(--st-text-2); }
  .ssp-note, .ssp-basis { margin: 0; font-size: 0.72rem; color: var(--st-text-3); }
  .ssp-warn { margin: 0; font-size: 0.72rem; color: var(--st-amber-text); }
  .ssp-err { margin: 0; font-size: 0.72rem; color: var(--st-red-text); }
  .ssp-fams { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; }
  .ssp-fams button { width: 100%; display: flex; justify-content: space-between; border: 1px solid var(--st-hair); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 5px 8px; font: inherit; font-size: 0.76rem; cursor: pointer; }
  .ssp-fams button:disabled { opacity: 0.55; cursor: default; }
  .ssp-fams button:focus-visible, .ssp-btn:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .cnt { color: var(--st-text-3); font-size: 0.7rem; font-variant-numeric: tabular-nums; }
  .cnt .fail { color: var(--st-red-text); font-weight: 600; }
  .cnt .inc { color: var(--st-amber-text); font-weight: 600; }
  .ssp-actions { display: flex; flex-wrap: wrap; gap: 6px; }
  .ssp-btn { align-self: flex-start; font: inherit; font-size: 0.74rem; border: 1px solid var(--st-hair-strong); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 5px 12px; cursor: pointer; }
  .ssp-btn.primary { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .ssp-btn:disabled { opacity: 0.5; cursor: default; }
  .ssp-more { border-top: 1px solid var(--st-hair); padding-top: 8px; }
  .ssp-dd-btn { list-style: none; display: flex; align-items: center; gap: 7px; padding: 6px 10px; border: 1px solid var(--st-hair-strong); border-radius: var(--st-radius); background: var(--st-surface-2); color: var(--st-text); font-size: 0.76rem; font-weight: 500; cursor: pointer; }
  .ssp-dd-btn::-webkit-details-marker { display: none; }
  .ssp-dd-btn:hover { border-color: var(--st-accent); }
  .ssp-dd-btn:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 2px; }
  .ssp-basis { display: flex; flex-wrap: wrap; align-items: center; gap: 4px; }
  .ssp-fo { color: var(--st-amber-text); }
  .ssp-due { margin-left: auto; padding: 0 7px; border-radius: 8px; background: color-mix(in srgb, var(--st-warn) 18%, transparent); color: var(--st-amber-text); font-size: 0.68rem; font-weight: 600; }
  .ssp-due + .ssp-dd-caret { margin-left: 6px; }
  .ssp-dd-caret { margin-left: auto; color: var(--st-text-3); transition: transform 0.15s; }
  .ssp-more[open] > .ssp-dd-btn { border-color: var(--st-accent); }
  .ssp-more[open] .ssp-dd-caret { transform: rotate(90deg); }
</style>
