<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { BASIS_DEFAULTS, type FactorTable, type NbrBasisInput } from '../../../../lib/codes/brazil/inputs';

  let { value, onchange }: CodeInputProps<NbrBasisInput> = $props();

  const v = $derived(value ?? {});
  const TABLES: FactorTable[] = ['nbr6118', 'nbr8800', 'nbr8681'];
</script>

<div class="al-sub" data-testid="nbr-basis-input">
  <span class="al-sub-title">{t('loads.nbr.basis.title')}<InfoTip text={t('loads.nbr.basis.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nbr.basis.table')}</span>
      <select value={v.table ?? BASIS_DEFAULTS.table} onchange={(e) => onchange({ ...v, table: e.currentTarget.value as FactorTable })} data-testid="nbr-basis-table">
        {#each TABLES as x (x)}<option value={x}>{t(`loads.nbr.basis.option.${x}`)}</option>{/each}
      </select></label>
  </div>
</div>
