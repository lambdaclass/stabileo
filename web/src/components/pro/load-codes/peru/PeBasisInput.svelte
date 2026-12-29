<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { BASIS_DEFAULTS, CATEGORIES, TABLES, type Category, type FactorTable, type PeBasisInput } from '../../../../lib/codes/peru/inputs';
  import { USE_FACTOR } from '../../../../lib/codes/peru/e030-spectrum';

  let { value, onchange }: CodeInputProps<PeBasisInput> = $props();

  const v = $derived(value ?? {});
</script>

<div class="al-sub" data-testid="pe-basis-input">
  <span class="al-sub-title">{t('loads.pe.basis.title')}<InfoTip text={t('loads.pe.basis.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.pe.basis.table')}</span>
      <select value={v.table ?? BASIS_DEFAULTS.table} onchange={(e) => onchange({ ...v, table: e.currentTarget.value as FactorTable })} data-testid="pe-basis-table">
        {#each TABLES as x (x)}<option value={x}>{t(`loads.pe.basis.option.${x}`)}</option>{/each}
      </select></label>
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.pe.basis.category')}</span>
      <select value={v.category ?? BASIS_DEFAULTS.category} onchange={(e) => onchange({ ...v, category: e.currentTarget.value as Category })} data-testid="pe-basis-category">
        {#each CATEGORIES as c (c)}<option value={c}>{c} · U = {USE_FACTOR[c]} · {t(`loads.pe.category.${c}`)}</option>{/each}
      </select></label>
  </div>
</div>
