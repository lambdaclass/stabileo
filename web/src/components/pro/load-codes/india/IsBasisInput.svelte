<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { BASIS_DEFAULTS, TABLES, type FactorTable, type IsBasisInput } from '../../../../lib/codes/india/inputs';

  let { value, onchange }: CodeInputProps<IsBasisInput> = $props();

  const v = $derived(value ?? {});
</script>

<div class="al-sub" data-testid="is-basis-input">
  <span class="al-sub-title">{t('loads.is.basis.title')}<InfoTip text={t('loads.is.basis.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.is.basis.table')}</span>
      <select value={v.table ?? BASIS_DEFAULTS.table} onchange={(e) => onchange({ ...v, table: e.currentTarget.value as FactorTable })} data-testid="is-basis-table">
        {#each TABLES as x (x)}<option value={x}>{t(`loads.is.basis.option.${x}`)}</option>{/each}
      </select></label>
  </div>
</div>
