<script lang="ts">
  import { t } from '../../../lib/i18n';
  import { steelSheets } from '../../../lib/store/steel-sheets.svelte';
  import { STEEL_SHEET_CODE_LIST, STEEL_SHEET_CODES, type SteelSheetCode } from '../../../lib/steel-sheets/codes';
  import { CIRSOC301_JS_ASSUMPTIONS } from '../../../lib/engine/design/adapters/cirsoc301-capabilities';
  import { CE_STEEL_SHEET, EC3, IS800_SHEET, NTC_STEEL_SHEET } from '../../../lib/engine/design/other-codes/steel-codes';
  import Tip from './Tip.svelte';

  let { compact = false, about = '' }: { compact?: boolean; about?: string } = $props();
  const AISC_ASSUMPTIONS = ['steelSheet.aisc.basis', 'steelSheet.aisc.loadHeight', 'steelSheet.aisc.slenderness', 'steelSheet.aisc.lv'];
  const NSR_ASSUMPTIONS = ['steelSheet.nsr.scope', 'steelSheet.aisc.loadHeight', 'steelSheet.nsr.slenderness', 'steelSheet.aisc.lv'];
  const NCH_ASSUMPTIONS = ['steelSheet.nch427.scope', 'steelSheet.aisc.loadHeight', 'steelSheet.aisc.lv'];
  const NTC_ASSUMPTIONS = ['steelSheet.ntcAcero.scope', 'steelSheet.aisc.loadHeight', 'steelSheet.aisc.lv'];
  const NEC_ASSUMPTIONS = ['steelSheet.necAc.scope', 'steelSheet.aisc.loadHeight', 'steelSheet.aisc.lv'];
  const CYTHYE_ASSUMPTIONS = ['steelSheet.cythye.scope', 'steelSheet.aisc.loadHeight', 'steelSheet.aisc.lv'];
  const SNI_ASSUMPTIONS = ['steelSheet.sni1729.scope', 'steelSheet.aisc.loadHeight', 'steelSheet.aisc.lv'];
  const BNBC_ASSUMPTIONS = ['steelSheet.bnbc.scope', 'steelSheet.aisc.loadHeight', 'steelSheet.aisc.lv'];
  const assumes = $derived(
    steelSheets.code === 'cirsoc301-2018' ? CIRSOC301_JS_ASSUMPTIONS.map((k) => t(k)).join(' · ')
      : steelSheets.code === 'aisc360-22' ? AISC_ASSUMPTIONS.map((k) => t(k)).join(' · ')
      : steelSheets.code === 'nsr10-f2' ? NSR_ASSUMPTIONS.map((k) => t(k)).join(' · ')
      : steelSheets.code === 'is800-2007' ? t(IS800_SHEET.coverageKey)
      : steelSheets.code === 'ce2021-steel' ? t(CE_STEEL_SHEET.coverageKey)
      : steelSheets.code === 'ntc2018-steel' ? t(NTC_STEEL_SHEET.coverageKey)
      : steelSheets.code === 'nbr8800-2024' ? t('nbr88.scope')
      : steelSheets.code === 'nbr8800-2008' ? t('steelSheet.nbr8800.scope')
      : steelSheets.code === 'e090-2006' ? t('steelSheet.e090.scope')
      : steelSheets.code === 'nch427-2016' ? NCH_ASSUMPTIONS.map((k) => t(k)).join(' · ')
      : steelSheets.code === 'ntc-acero-2023' ? NTC_ASSUMPTIONS.map((k) => t(k)).join(' · ')
      : steelSheets.code === 'nec15-steel' ? NEC_ASSUMPTIONS.map((k) => t(k)).join(' · ')
      : steelSheets.code === 'cythye-2018' ? CYTHYE_ASSUMPTIONS.map((k) => t(k)).join(' · ')
      : steelSheets.code === 'sni1729-2020' ? SNI_ASSUMPTIONS.map((k) => t(k)).join(' · ')
      : steelSheets.code === 'bnbc2020-steel' ? BNBC_ASSUMPTIONS.map((k) => t(k)).join(' · ')
        : t(EC3.coverageKey),
  );
</script>

<label class="scp" class:compact>
  <span>{t('steelSheet.code')}</span>
  <span class="scp-r">
    <select value={steelSheets.code} onchange={(e) => steelSheets.setCode(e.currentTarget.value as SteelSheetCode)} disabled={steelSheets.busy} data-testid="steel-sheet-code">
      {#each STEEL_SHEET_CODE_LIST as c (c)}<option value={c}>{STEEL_SHEET_CODES[c].name}{compact ? '' : ` · ${t(`steelSheet.country.${STEEL_SHEET_CODES[c].country}`)}`}</option>{/each}
    </select>
    {#if !compact}<Tip text={[about, assumes].filter(Boolean).join(' ')} testid="steel-sheet-assumptions" />{/if}
  </span>
</label>

<style>
  .scp { display: flex; align-items: center; gap: 8px; width: 100%; font-size: 0.72rem; color: var(--st-text-3); }
  .scp.compact { width: auto; }
  .scp-r { display: inline-flex; align-items: center; gap: 6px; }
  .scp select { font: inherit; font-size: 0.76rem; font-weight: 600; height: 28px; padding: 0 6px; background: var(--st-bg); color: var(--st-text); border: 1px solid var(--st-hair-strong); border-radius: 4px; }
  .scp select:focus-visible { outline: 2px solid var(--st-interactive); outline-offset: 1px; }
</style>
