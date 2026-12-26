<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { BASIS_DEFAULTS, CATEGORIES, type BdBasisInput, type OccupancyCategory } from '../../../../lib/codes/bangladesh/inputs';
  import { IMPORTANCE } from '../../../../lib/codes/bangladesh/bnbc-spectrum';
  import { IMPORTANCE as WIND_IMPORTANCE } from '../../../../lib/codes/bangladesh/bnbc-wind';

  let { value, onchange }: CodeInputProps<BdBasisInput> = $props();

  const v = $derived(value ?? {});
</script>

<div class="al-sub" data-testid="bd-basis-input">
  <span class="al-sub-title">{t('loads.bd.basis.title')}<InfoTip text={t('loads.bd.basis.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.bd.basis.category')}</span>
      <select value={v.category ?? BASIS_DEFAULTS.category} onchange={(e) => onchange({ ...v, category: e.currentTarget.value as OccupancyCategory })} data-testid="bd-basis-category">
        {#each CATEGORIES as c (c)}<option value={c}>{c} · I = {IMPORTANCE[c]} / {WIND_IMPORTANCE[c]} · {t(`loads.bd.category.${c}`)}</option>{/each}
      </select></label>
  </div>
</div>
