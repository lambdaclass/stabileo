<script lang="ts">
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { BASIS_DEFAULTS, GROUPS, type NsrBasisInput, type UseGroup } from '../../../../lib/codes/colombia/inputs';
  import { IMPORTANCE } from '../../../../lib/codes/colombia/nsr-spectrum';
  import { WIND_IMPORTANCE } from '../../../../lib/codes/colombia/nsr-wind';

  let { value, onchange }: CodeInputProps<NsrBasisInput> = $props();

  const v = $derived(value ?? {});
  const group = $derived(v.group ?? BASIS_DEFAULTS.group);
</script>

<div class="al-sub" data-testid="nsr-basis-input">
  <span class="al-sub-title">{t('loads.nsr.basis.title')}<InfoTip text={t('loads.nsr.basis.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.nsr.basis.group')}</span>
      <select value={group} onchange={(e) => onchange({ ...v, group: e.currentTarget.value as UseGroup })} data-testid="nsr-basis-group">
        {#each GROUPS as g (g)}<option value={g}>{g} · {t(`loads.nsr.basis.group${g}`)}</option>{/each}
      </select></label>
  </div>
  <p class="pk-hint" data-testid="nsr-basis-importance">{tp('loads.nsr.basis.importance', { seismic: IMPORTANCE[group], wind: WIND_IMPORTANCE[group] })}</p>
</div>
