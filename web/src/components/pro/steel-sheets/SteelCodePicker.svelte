<script lang="ts">
  import { t } from '../../../lib/i18n';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import { STEEL_SHEET_CODE_LIST, STEEL_SHEET_CODES, type SteelSheetCode } from '../../../lib/steel-sheets/codes';

  let { compact = false }: { compact?: boolean } = $props();
</script>

<label class="scp" class:compact>
  <span>{t('steelSheet.code')}</span>
  <select value={steelSheets.code} onchange={(e) => steelSheets.setCode(e.currentTarget.value as SteelSheetCode)} disabled={steelSheets.busy} data-testid="steel-sheet-code">
    {#each STEEL_SHEET_CODE_LIST as c (c)}<option value={c}>{STEEL_SHEET_CODES[c].name}{compact ? '' : ` · ${t(`steelSheet.country.${STEEL_SHEET_CODES[c].country}`)}`}</option>{/each}
  </select>
</label>

<style>
  .scp { display: flex; align-items: center; justify-content: space-between; gap: 8px; width: 100%; font-size: 0.72rem; color: var(--st-text-3); }
  .scp.compact { width: auto; }
  .scp select { font: inherit; font-size: 0.76rem; font-weight: 600; height: 28px; padding: 0 6px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  .scp select:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
</style>
