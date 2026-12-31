<script lang="ts">
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import AnnexCountry from './AnnexCountry.svelte';
  import { ANNEXES, type EcBasisInput } from '../../../../lib/codes/eurocode/annexes';
  import { permanentRule } from '../../../../lib/codes/eurocode/basis';
  import { i18n } from '../../../../lib/i18n';
  import { regionName } from '../../../../lib/utils/region-name';

  let { value, onchange }: CodeInputProps<EcBasisInput> = $props();

  const country = $derived(value?.annex ?? '');
  const rule = $derived(permanentRule('eurocode', country || null));
  const number = (x: number) => x.toLocaleString(i18n.locale, { maximumFractionDigits: 3 });
</script>

<div class="al-sub" data-testid="ec-basis-input">
  <span class="al-sub-title">{t('loads.cl.basis.title')}<InfoTip text={t('loads.ec.annex.hint')} /></span>
  <div class="al-grid">
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.ec.annex.country')}</span>
      <AnnexCountry {country} onchange={(annex) => onchange({ ...value, annex })} /></label>
  </div>
  <p class="pk-hint" data-testid="ec-basis-rule">
    {tp(rule.expression === '6.10' ? 'loads.ec.combo.set610' : 'loads.ec.combo.set610ab', { xi: number(rule.xi), inf: number(rule.gInf) })}
    {!country ? t('loads.ec.combo.annexNone') : ANNEXES[country]
      ? tp('loads.ec.combo.annexOf', { country: regionName(country, i18n.locale), document: ANNEXES[country].document })
      : tp('loads.ec.combo.annexUnread', { country: regionName(country, i18n.locale) })}
  </p>
</div>
