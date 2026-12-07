<script lang="ts">
  /**
   * The steel sheets' place in the side panel: the code, where the check stands, each family with
   * how many of its pieces fail, and the way into the sheets. The sheets themselves open full screen
   * (`SteelSheetsWorkspace`).
   */
  import { untrack } from 'svelte';
  import { t, tp } from '../../../lib/i18n';
  import { modelStore, resultsStore } from '../../../lib/store';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import { roleCounts } from '../../../lib/steel-sheets/sheet';
  import { ROLE_ORDER } from '../../../lib/steel-sheets/groups';
  import RcTestingNotice from '../rc-sheets/RcTestingNotice.svelte';
  import SteelLeftOut from './SteelLeftOut.svelte';
  import { downloadSteelWorkbook } from '../../../lib/steel-sheets/download';
  import { activeCombinations } from '../../../lib/store/active-results';
  import SteelCodePicker from './SteelCodePicker.svelte';
  import SteelSheetsWorkspace from './SteelSheetsWorkspace.svelte';
  import SteelSheetsDocuments from './SteelSheetsDocuments.svelte';
  import SteelSheetProgress from './SteelSheetProgress.svelte';
  import type { SheetTab } from './tabs';

  let open = $state(false);
  let tab = $state<SheetTab>('column');
  const sheet = $derived(steelSheets.sheet);
  const solved = $derived(!!resultsStore.results3D);
  const combos = $derived.by(() => { void resultsStore.results3D; return activeCombinations().length; });

  $effect(() => {
    if (steelSheets.readable && (!steelSheets.sheet || steelSheets.resolvedSince || steelSheets.codeChanged) && !steelSheets.busy && !steelSheets.declined) untrack(() => steelSheets.verify());
  });

  function openAt(k: SheetTab) { tab = k; open = true; }
  /** The first family that has pieces, else the cut list. */
  const firstTab = (): SheetTab => ROLE_ORDER.find((r) => roleCounts(sheet?.pieces ?? [], r).n > 0) ?? 'cut';
</script>

<div class="ssp" data-testid="steel-sheets-panel">
  <div data-testid="steel-testing-notice"><RcTestingNotice /></div>
  <div class="ssp-code"><SteelCodePicker /></div>
  <p class="ssp-intro">{t('steelSheet.lede')}</p>
  {#if !open}<SteelSheetProgress />{/if}
  <SteelLeftOut />
  {#if steelSheets.error}<p class="ssp-err" role="alert" data-testid="steel-sheet-error">{t(steelSheets.error)}</p>{/if}

  {#if !solved && !sheet}
    <p class="ssp-note" data-testid="steel-sheet-need-solve">{t('steelSheet.needSolve')}</p>
    <button type="button" class="ssp-btn primary" onclick={() => steelSheets.recalculate()} disabled={steelSheets.busy} data-testid="steel-sheet-recalculate">{t('steelSheet.recalculate')}</button>
  {:else if sheet}
    {#if steelSheets.outOfDate}
      <p class="ssp-warn" data-testid="steel-sheet-stale">{#if steelSheets.manual.length}{tp('steelSheet.staleManual', { n: steelSheets.manual.length })}{:else}{t('steelSheet.stale')}{/if}</p>
      <button type="button" class="ssp-btn primary" onclick={() => steelSheets.recalculate()} disabled={steelSheets.busy} data-testid="steel-sheet-recalculate">{t('steelSheet.recalculate')}</button>
    {/if}
    <p class="ssp-basis">{combos ? tp('steelSheet.basis', { n: combos }) : t('steelSheet.basisSingle')}</p>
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
        <li><button type="button" onclick={() => openAt('cut')} data-testid="steel-open-cut"><span>{t('steelSheet.tab.cut')}</span><span class="cnt">{sheet.pieces.length}</span></button></li>
      </ul>
      <button type="button" class="ssp-btn primary" onclick={() => openAt(firstTab())} data-testid="steel-sheets-open">{t('steelSheet.open')}</button>
      <button type="button" class="ssp-btn" onclick={() => downloadSteelWorkbook(t)} disabled={steelSheets.outOfDate || steelSheets.busy} title={steelSheets.outOfDate ? t('steelSheet.exportStale') : undefined} data-testid="steel-panel-xlsx">{t('steelSheet.exportXlsx')}</button>
    {/if}
  {:else}
    <button type="button" class="ssp-btn primary" onclick={() => steelSheets.verify()} disabled={steelSheets.busy} data-testid="steel-sheet-verify">{t('steelSheet.verify')}</button>
  {/if}
  <SteelSheetsDocuments inventoryOpen={!sheet} />
</div>

{#if open}
  {#key modelStore.loadEpoch}<SteelSheetsWorkspace bind:tab onclose={() => (open = false)} />{/key}
{/if}

<style>
  .ssp { display: flex; flex-direction: column; gap: 8px; padding: 8px 10px; color: var(--st-text); }
  .ssp-intro { margin: 0; font-size: 0.74rem; line-height: 1.45; color: var(--st-text-2); }
  .ssp-note, .ssp-basis { margin: 0; font-size: 0.72rem; color: var(--st-text-3); }
  .ssp-warn { margin: 0; font-size: 0.72rem; color: var(--st-amber-text); }
  .ssp-err { margin: 0; font-size: 0.72rem; color: var(--st-red-text); }
  .ssp-fams { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 3px; }
  .ssp-fams button { width: 100%; display: flex; justify-content: space-between; border: 1px solid var(--st-hair); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 5px 8px; font: inherit; font-size: 0.76rem; cursor: pointer; }
  .ssp-fams button:disabled { opacity: 0.55; cursor: default; }
  .ssp-fams button:focus-visible, .ssp-btn:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .cnt { color: var(--st-text-3); font-size: 0.7rem; }
  .cnt .fail { color: var(--st-red-text); font-weight: 600; }
  .cnt .inc { color: var(--st-amber-text); font-weight: 600; }
  .ssp-btn { align-self: flex-start; font: inherit; font-size: 0.74rem; border: 1px solid var(--st-hair-strong); background: var(--st-surface-2); color: var(--st-text); border-radius: 4px; padding: 5px 12px; cursor: pointer; }
  .ssp-btn.primary { background: var(--st-accent-fill); border-color: var(--st-accent-fill); color: var(--st-text-on-accent); }
  .ssp-btn:disabled { opacity: 0.5; cursor: default; }
</style>
