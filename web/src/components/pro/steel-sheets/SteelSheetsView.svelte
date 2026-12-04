<script lang="ts">
  /**
   * The steel verification sheet: every steel member of the model checked to one code, in its
   * design groups. Steel is verified, not designed: the profile is the engineer's, the sheet says
   * whether each check holds and lets a failing group take another profile, then solves and checks
   * again, since a new profile moves the forces of an indeterminate structure.
   */
  import { untrack } from 'svelte';
  import { t, tp } from '../../../lib/i18n';
  import { resultsStore } from '../../../lib/store';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import { STEEL_SHEET_CODE_LIST, STEEL_SHEET_CODES, type SteelSheetCode } from '../../../lib/steel-sheets/codes';
  import { codeValidated } from '../../../lib/steel-sheets/maturity';
  import type { MemberVerdict } from '../../../lib/steel-sheets/checkers';
  import SteelSheetTable from './SteelSheetTable.svelte';
  import SteelGroupDetail from './SteelGroupDetail.svelte';
  import SteelFixReport from './SteelFixReport.svelte';
  import SteelTakeoff from '../desk/steel/SteelTakeoff.svelte';
  import MemoriaButton from '../design/MemoriaButton.svelte';
  import SheetsPanel from '../design/SheetsPanel.svelte';
  import ExchangePanel from '../design/ExchangePanel.svelte';
  import SteelPanel from '../steel/SteelPanel.svelte';
  import { modelStore } from '../../../lib/store';
  import { CIRSOC301_JS_ASSUMPTIONS } from '../../../lib/engine/design/adapters/cirsoc301-capabilities';
  import { EC3 } from '../../../lib/engine/design/other-codes/steel-codes';

  const sheet = $derived(steelSheets.sheet);
  const code = $derived(steelSheets.code);
  const validated = $derived(codeValidated(code));
  const solved = $derived(!!resultsStore.results3D);
  let selected = $state<string | null>(null);
  let filter = $state<'all' | MemberVerdict>('all');
  const group = $derived(sheet?.groups.find((g) => g.key === selected) ?? null);
  const FILTERS: Array<'all' | MemberVerdict> = ['all', 'fail', 'incomplete', 'ok'];
  const AISC_ASSUMPTIONS = ['steelSheet.aisc.basis', 'steelSheet.aisc.loadHeight', 'steelSheet.aisc.slenderness', 'steelSheet.aisc.lv'];
  const count = (f: 'all' | MemberVerdict) => (!sheet ? 0 : f === 'all' ? sheet.groups.length : sheet.groups.filter((g) => g.verdict === f).length);

  $effect(() => {
    if (steelSheets.readable && (!steelSheets.sheet || steelSheets.resolvedSince) && !steelSheets.busy) untrack(() => steelSheets.verify());
  });
</script>

<div class="ssv" data-testid="steel-sheets">
  <header class="ssv-h">
    <div class="ssv-title">
      <h2>{t('steelSheet.title')}</h2>
      <p>{t('steelSheet.lede')}</p>
    </div>
    <label class="ssv-code">
      <span>{t('steelSheet.code')}</span>
      <select value={code} onchange={(e) => steelSheets.setCode(e.currentTarget.value as SteelSheetCode)} data-testid="steel-sheet-code">
        {#each STEEL_SHEET_CODE_LIST as c (c)}<option value={c}>{STEEL_SHEET_CODES[c].name} · {t(`steelSheet.country.${STEEL_SHEET_CODES[c].country}`)}</option>{/each}
      </select>
    </label>
  </header>

  {#if !validated}<p class="ssv-prov" data-testid="steel-sheet-provisional">{t('steelSheet.provisional')}</p>{/if}
  <details class="ssv-more" data-testid="steel-sheet-assumptions">
    <summary>{t('steelSheet.assumes')}</summary>
    {#if code === 'cirsoc301-2018'}
      <ul class="ssv-list">{#each CIRSOC301_JS_ASSUMPTIONS as key (key)}<li>{t(key)}</li>{/each}</ul>
    {:else if code === 'aisc360-22'}
      <ul class="ssv-list">{#each AISC_ASSUMPTIONS as key (key)}<li>{t(key)}</li>{/each}</ul>
    {:else}
      <p class="ssv-note">{t(EC3.coverageKey)}</p>
    {/if}
  </details>

  <div class="ssv-actions">
    <button onclick={() => steelSheets.verify()} disabled={!solved || steelSheets.busy} data-testid="steel-sheet-verify">{t('steelSheet.verify')}</button>
    <button onclick={() => steelSheets.recalculate()} disabled={steelSheets.busy} data-testid="steel-sheet-recalculate">{t('steelSheet.recalculate')}</button>
    <button class="primary" onclick={() => steelSheets.correctFailing()} disabled={steelSheets.busy || !sheet || sheet.counts.fail === 0} data-testid="steel-sheet-correct">{t('steelSheet.correct')}</button>
    {#if steelSheets.busy}<span class="ssv-busy" role="status">{t('steelSheet.busy')}</span>{/if}
  </div>

  {#if steelSheets.error}<p class="ssv-err" role="alert" data-testid="steel-sheet-error">{t(steelSheets.error)}</p>{/if}
  {#if !solved && !sheet}<p class="ssv-note" data-testid="steel-sheet-need-solve">{t('steelSheet.needSolve')}</p>{/if}
  {#if steelSheets.outOfDate}
    <p class="ssv-stale" data-testid="steel-sheet-stale">
      {#if steelSheets.manual.length}{tp('steelSheet.staleManual', { n: steelSheets.manual.length })}{:else}{t('steelSheet.stale')}{/if}
    </p>
  {/if}
  {#if steelSheets.fix}<SteelFixReport run={steelSheets.fix} />{/if}

  {#if sheet}
    {#if sheet.groups.length === 0}
      <p class="ssv-note" data-testid="steel-sheet-empty">{t('steelSheet.noSteel')}</p>
    {:else}
      <div class="ssv-counts" data-testid="steel-sheet-counts">
        <span>{tp('steelSheet.count.ok', { n: sheet.counts.ok })}</span>
        <span class="fail">{tp('steelSheet.count.fail', { n: sheet.counts.fail })}</span>
        <span class="inc">{tp('steelSheet.count.incomplete', { n: sheet.counts.incomplete + sheet.counts.skipped })}</span>
      </div>
      <div class="ssv-filters" role="group" aria-label={t('steelSheet.filter')}>
        {#each FILTERS as f (f)}
          <button class:on={filter === f} aria-pressed={filter === f} onclick={() => (filter = f)} data-testid="steel-sheet-filter-{f}">{t(`steelSheet.filter.${f}`)} ({count(f)})</button>
        {/each}
      </div>
      <SteelSheetTable groups={sheet.groups} {selected} {validated} {filter} onselect={(k) => (selected = selected === k ? null : k)} />
      {#if group}<SteelGroupDetail {group} {validated} outOfDate={steelSheets.outOfDate} />{/if}
    {/if}
  {/if}

  <details class="ssv-more" data-testid="steel-sheet-takeoff">
    <summary>{t('steelSheet.takeoff')}</summary>
    <SteelTakeoff />
  </details>
  <details class="ssv-more" data-testid="steel-sheet-documents">
    <summary>{t('steelSheet.documents')}</summary>
    <MemoriaButton />
    <SheetsPanel auditNotice={false} resolve={() => null} projectName={modelStore.model.detailing?.titleBlock?.project || t('detailing.doc.project')} />
    <ExchangePanel projectName={modelStore.model.detailing?.titleBlock?.project || modelStore.model.name} />
  </details>
  <details class="ssv-more" data-testid="steel-limits">
    <summary>{t('steelSheet.inventory')}</summary>
    <SteelPanel />
  </details>
</div>

<style>
  .ssv { display: flex; flex-direction: column; gap: 10px; padding: 12px 14px; color: var(--st-text); }
  .ssv-h { display: flex; justify-content: space-between; align-items: flex-start; gap: 12px; flex-wrap: wrap; }
  .ssv-title h2 { margin: 0; font-size: 0.95rem; font-weight: 600; }
  .ssv-title p { margin: 2px 0 0; font-size: 0.74rem; color: var(--st-text-3); max-width: 60ch; }
  .ssv-code { display: flex; flex-direction: column; gap: 3px; font-size: 0.62rem; letter-spacing: 0.06em; text-transform: uppercase; color: var(--st-text-3); }
  .ssv-code select { font: inherit; font-size: 0.78rem; letter-spacing: 0; text-transform: none; font-weight: 600; height: 30px; padding: 0 8px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  .ssv-prov { margin: 0; padding: 6px 10px; border-radius: 4px; font-size: 0.72rem; background: var(--st-provisional-bg); color: var(--st-provisional-text); }
  .ssv-actions { display: flex; gap: 6px; align-items: center; flex-wrap: wrap; }
  .ssv-actions button, .ssv-filters button { font: inherit; font-size: 0.74rem; padding: 5px 10px; border-radius: 4px; border: 1px solid var(--st-hair-strong); background: var(--st-surface); color: var(--st-text); cursor: pointer; }
  .ssv-actions button.primary { background: var(--st-interactive); border-color: var(--st-interactive); color: var(--st-text-on-accent); }
  .ssv-actions button:disabled { opacity: 0.5; cursor: default; }
  .ssv-actions button:focus-visible, .ssv-filters button:focus-visible, .ssv-code select:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
  .ssv-busy, .ssv-note { font-size: 0.74rem; color: var(--st-text-3); margin: 0; }
  .ssv-err { margin: 0; font-size: 0.74rem; color: var(--st-red-text); }
  .ssv-stale { margin: 0; padding: 6px 10px; border-radius: 4px; font-size: 0.72rem; background: var(--st-warn-bg); color: var(--st-amber-text); }
  .ssv-counts { display: flex; gap: 12px; font-size: 0.74rem; color: var(--st-text-2); }
  .ssv-counts .fail { color: var(--st-red-text); }
  .ssv-counts .inc { color: var(--st-amber-text); }
  .ssv-filters { display: flex; gap: 4px; flex-wrap: wrap; }
  .ssv-more { border-top: 1px solid var(--st-hair); padding-top: 6px; font-size: 0.76rem; }
  .ssv-more summary { cursor: pointer; color: var(--st-text-2); }
  .ssv-list { margin: 4px 0 0; padding-left: 18px; color: var(--st-text-2); }
  .ssv-filters button.on { background: var(--st-selected-bg); border-color: var(--st-interactive); }
</style>
