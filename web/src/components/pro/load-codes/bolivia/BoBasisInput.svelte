<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { BASIS_DEFAULTS, CATEGORIES, type BoBasisInput, type Category } from '../../../../lib/codes/bolivia/inputs';

  let { value, onchange }: CodeInputProps<BoBasisInput> = $props();
</script>

<div class="al-sub" data-testid="bo-basis-input">
  <span class="al-sub-title">{t('loads.cl.basis.title')}<InfoTip text={t('loads.bo.basis.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.bo.basis.category')}</span>
      <select value={value?.category ?? BASIS_DEFAULTS.category} onchange={(e) => onchange({ ...value, category: e.currentTarget.value as Category })} data-testid="bo-basis-category">
        {#each CATEGORIES as c (c)}<option value={c}>{c} · {t(`loads.cl.category.${c}`)}</option>{/each}
      </select></label>
  </div>
</div>
