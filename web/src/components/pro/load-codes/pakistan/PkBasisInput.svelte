<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { BASIS_DEFAULTS, RISK_CATEGORIES, type PkBasisInput, type RiskCategory } from '../../../../lib/codes/pakistan/inputs';
  import { IMPORTANCE_SEISMIC } from '../../../../lib/codes/asce7/seismic';

  let { value, onchange }: CodeInputProps<PkBasisInput> = $props();

  const v = $derived(value ?? {});
</script>

<div class="al-sub" data-testid="pk-basis-input">
  <span class="al-sub-title">{t('loads.pk.basis.title')}<InfoTip text={t('loads.pk.basis.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.asce7.ui.riskCategory')}</span>
      <select value={v.riskCategory ?? BASIS_DEFAULTS.riskCategory} onchange={(e) => onchange({ ...v, riskCategory: e.currentTarget.value as RiskCategory })} data-testid="pk-basis-risk">
        {#each RISK_CATEGORIES as c (c)}<option value={c}>{c} · Ie = {IMPORTANCE_SEISMIC[c]} · {t(`loads.pk.risk.${c}`)}</option>{/each}
      </select></label>
  </div>
</div>
