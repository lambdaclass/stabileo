<script lang="ts">
  import UnitInput from '../../../UnitInput.svelte';
  import { headed, unitQ } from '../../../../lib/store/display-units.svelte';
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import type { NsrHailInput } from '../../../../lib/codes/colombia/inputs';
  import { HAIL_ALTITUDE_M, HAIL_KNM2, HAIL_SLOPE_DEG, HAIL_STEEP_KNM2 } from '../../../../lib/codes/colombia/nsr-hail';

  let { value, onchange }: CodeInputProps<NsrHailInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<NsrHailInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const applies = $derived(v.required === true || (v.altitudeM !== undefined && v.altitudeM > HAIL_ALTITUDE_M));
</script>

<div class="al-sub" data-testid="nsr-hail-input">
  <span class="al-sub-title">{t('loads.nsr.hail.title')}<InfoTip text={t('loads.nsr.hail.hint')} /></span>
  <div class="al-grid">
    <label class="al-field"><span class="al-label">{headed(t('loads.nsr.hail.altitude'), unitQ('length'))}</span>
      <UnitInput value={v.altitudeM ?? NaN} qty="length" unit={false} live onchange={(n) => set({ altitudeM: n })} onempty={() => set({ altitudeM: undefined })} testid="nsr-hail-altitude" /></label>
  </div>
  <label class="pk-check"><input type="checkbox" checked={v.required === true} onchange={(e) => set({ required: e.currentTarget.checked || undefined })} data-testid="nsr-hail-required" />{t('loads.nsr.hail.required')}</label>
  {#if v.altitudeM === undefined && !v.required}
    <p class="pk-warn" data-testid="nsr-hail-missing">{t('loads.nsr.hail.blocked.altitude')}</p>
  {:else if applies}
    <p class="pk-hint" data-testid="nsr-hail-preview">{tp('loads.nsr.hail.preview', { flat: HAIL_KNM2.toFixed(2), steep: HAIL_STEEP_KNM2.toFixed(2), limit: HAIL_SLOPE_DEG })}</p>
  {:else}
    <p class="pk-hint" data-testid="nsr-hail-none">{tp('loads.nsr.hail.notApplicable', { limit: HAIL_ALTITUDE_M })}</p>
  {/if}
</div>
