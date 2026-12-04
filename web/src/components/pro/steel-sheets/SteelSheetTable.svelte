<script lang="ts">
  import { t, tp } from '../../../lib/i18n';
  import { SHEET_COLUMNS, columnRatios } from '../../../lib/steel-sheets/columns';
  import type { SheetGroup } from '../../../lib/steel-sheets/sheet';
  import type { MemberVerdict } from '../../../lib/steel-sheets/checkers';
  import SteelRatioBar from './SteelRatioBar.svelte';

  let { groups, selected, validated, filter, onselect }: {
    groups: readonly SheetGroup[];
    selected: string | null;
    validated: boolean;
    filter: 'all' | MemberVerdict;
    onselect: (key: string) => void;
  } = $props();

  const shown = $derived(filter === 'all' ? groups : groups.filter((g) => g.verdict === filter));
  const verdictKey = (v: MemberVerdict) => (v === 'ok' && !validated ? 'steelSheet.verdict.provisional' : `steelSheet.verdict.${v}`);
</script>

<div class="sst-wrap">
  <table class="sst" data-testid="steel-sheet-table">
    <thead>
      <tr>
        <th>{t('steelSheet.col.group')}</th>
        <th>{t('steelSheet.col.profile')}</th>
        {#each SHEET_COLUMNS as c (c)}<th class="num">{t(`steelSheet.col.${c}`)}</th>{/each}
        <th>{t('steelSheet.col.governs')}</th>
        <th>{t('steelSheet.col.verdict')}</th>
      </tr>
    </thead>
    <tbody>
      {#each shown as g (g.key)}
        {@const cols = columnRatios(g)}
        <tr class:on={selected === g.key} class={g.verdict} onclick={() => onselect(g.key)} data-testid="steel-sheet-group-{g.key}">
          <td>
            <button class="sst-g" aria-pressed={selected === g.key}>{g.name ?? t(`steelSheet.role.${g.role}`)}</button>
            <span class="sst-n">{tp('steelSheet.members', { n: g.members.length })}</span>
          </td>
          <td class="sst-p">{g.sectionName}{#if g.mixed}<span class="sst-n"> {t('steelSheet.mixed')}</span>{/if}</td>
          {#each SHEET_COLUMNS as c (c)}<td class="num"><SteelRatioBar ratio={cols[c]} {validated} testid="steel-sheet-{g.key}-{c}" /></td>{/each}
          <td class="sst-gov">
            {#if g.governing?.governing}
              <SteelRatioBar ratio={g.governing.governing.ratio} {validated} />
              <span class="sst-n">{g.governing.governing.clause}{#if g.governing.governing.combination} · {g.governing.governing.combination}{/if}</span>
            {:else}—{/if}
          </td>
          <td><span class="sst-v {g.verdict}" class:prov={g.verdict === 'ok' && !validated} data-testid="steel-sheet-verdict-{g.key}">{t(verdictKey(g.verdict))}</span></td>
        </tr>
      {:else}
        <tr><td colspan={SHEET_COLUMNS.length + 4} class="sst-empty">{t('steelSheet.emptyFilter')}</td></tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .sst-wrap { overflow-x: auto; }
  .sst { width: 100%; border-collapse: collapse; font-size: 0.76rem; }
  .sst th { text-align: left; font-weight: 500; font-size: 0.66rem; letter-spacing: 0.04em; text-transform: uppercase; color: var(--st-text-3); padding: 6px 8px; border-bottom: 1px solid var(--st-hair-strong); white-space: nowrap; }
  .sst td { padding: 6px 8px; border-bottom: 1px solid var(--st-hair); vertical-align: middle; color: var(--st-text); }
  .sst tr { cursor: pointer; }
  .sst tbody tr:hover { background: var(--st-surface-2); }
  .sst tr.on { background: var(--st-selected-bg); }
  .sst .num { text-align: right; }
  .sst-g { background: none; border: 0; padding: 0; font: inherit; font-weight: 600; color: var(--st-text); cursor: pointer; }
  .sst-g:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 2px; }
  .sst-n { display: block; font-size: 0.68rem; color: var(--st-text-3); }
  .sst-p { white-space: nowrap; font-variant-numeric: tabular-nums; }
  .sst-gov { min-width: 120px; }
  .sst-v { display: inline-block; padding: 2px 7px; border-radius: 10px; font-size: 0.68rem; font-weight: 600; white-space: nowrap; background: var(--st-surface-3); color: var(--st-text-2); }
  .sst-v.ok { background: var(--st-ok); color: var(--st-text-on-accent); }
  .sst-v.prov { background: var(--st-provisional-bg); color: var(--st-provisional-text); }
  .sst-v.fail { background: var(--st-danger-bg); color: var(--st-red-text); }
  .sst-v.incomplete { background: var(--st-warn-bg); color: var(--st-amber-text); }
  .sst-empty { text-align: center; color: var(--st-text-3); padding: 18px; }
</style>
