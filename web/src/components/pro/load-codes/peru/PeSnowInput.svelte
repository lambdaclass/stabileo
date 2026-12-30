<script lang="ts">
  import UnitInput from '../../../UnitInput.svelte';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import type { PeSnowInput } from '../../../../lib/codes/peru/inputs';
  import { QS_MIN_KNM2, roofSnow } from '../../../../lib/codes/peru/e020-snow';

  let { value, onchange }: CodeInputProps<PeSnowInput> = $props();

  const v = $derived(value ?? {});
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const qs = $derived(v.qs === undefined || !(v.qs > 0) ? undefined : Math.max(v.qs, QS_MIN_KNM2));
</script>

<div class="al-sub" data-testid="pe-snow-input">
  <span class="al-sub-title">{t('loads.pe.snow.title')}<InfoTip text={t('loads.pe.snow.hint')} /></span>
  <div class="al-grid">
    <label class="al-field"><span class="al-label">Q<sub>s</sub></span>
      <UnitInput value={v.qs ?? NaN} qty="areaLoad" min={0} live onchange={(qs) => onchange({ ...v, qs })} onempty={() => onchange({ ...v, qs: undefined })} testid="pe-snow-qs" /></label>
  </div>
  {#if v.qs !== undefined && qs === undefined}<p class="pk-warn" data-testid="pe-snow-positive">{t('loads.pe.snow.blocked.positive')}</p>
  {:else if qs === undefined}<p class="pk-warn" data-testid="pe-snow-missing">{tp('loads.pe.snow.blocked.qs', { min: QS_MIN_KNM2 })}</p>
  {:else}<p class="pk-hint" data-testid="pe-snow-preview">{tp('loads.pe.snow.preview', { flat: roofSnow(qs, 0).toFixed(2), mid: roofSnow(qs, 20).toFixed(2), steep: roofSnow(qs, 45).toFixed(2) })}</p>{/if}
</div>
