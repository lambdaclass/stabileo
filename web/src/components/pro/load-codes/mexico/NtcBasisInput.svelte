<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import { BASIS_DEFAULTS, type Group, type NtcBasisInput } from '../../../../lib/codes/mexico/inputs';

  let { value, onchange }: CodeInputProps<NtcBasisInput> = $props();

  const v = $derived(value ?? {});
  const GROUPS: Group[] = ['B', 'A', 'temporary'];
</script>

<div class="al-sub" data-testid="ntc-basis-input">
  <span class="al-sub-title">{t('loads.ntc.basis.title')}<InfoTip text={t('loads.ntc.basis.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.ntc.basis.group')}</span>
      <select value={v.group ?? BASIS_DEFAULTS.group} onchange={(e) => onchange({ ...v, group: e.currentTarget.value as Group })} data-testid="ntc-basis-group">
        {#each GROUPS as g (g)}<option value={g}>{t(`loads.ntc.basis.group.${g}`)}</option>{/each}
      </select></label>
  </div>
</div>
