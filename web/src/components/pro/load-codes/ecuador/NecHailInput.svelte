<script lang="ts">
  import { t, tp } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import InfoTip from '../../../InfoTip.svelte';
  import type { NecHailInput } from '../../../../lib/codes/ecuador/inputs';
  import { HAIL_ALTITUDE_M, hailLoad } from '../../../../lib/codes/ecuador/nec-hail';
  import { ANDEAN_ALTITUDE_M } from '../../../../lib/codes/ecuador/nec-loads';

  let { value, onchange }: CodeInputProps<NecHailInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<NecHailInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const applies = $derived(v.altitudeM !== undefined && v.altitudeM > HAIL_ALTITUDE_M);
</script>

<div class="al-sub" data-testid="nec-hail-input">
  <span class="al-sub-title">{t('loads.nec.hail.title')}<InfoTip text={tp('loads.nec.hail.hint', { andean: ANDEAN_ALTITUDE_M })} /></span>
  <div class="al-grid">
    <label class="al-field"><span class="al-label">{t('loads.nec.hail.altitude')}</span>
      <input type="number" min="0" step="10" value={v.altitudeM ?? ''} oninput={(e) => set({ altitudeM: num(e) })} data-testid="nec-hail-altitude" /></label>
    <label class="al-field"><span class="al-label">H<sub>S</sub> [m]</span>
      <input type="number" min="0" step="0.01" value={v.depthM ?? ''} placeholder="0" oninput={(e) => set({ depthM: num(e) })} data-testid="nec-hail-depth" /></label>
  </div>
  {#if v.altitudeM === undefined}
    <p class="pk-warn" data-testid="nec-hail-missing">{t('loads.nec.hail.blocked.altitude')}</p>
  {:else if applies}
    <p class="pk-hint" data-testid="nec-hail-preview">{tp('loads.nec.hail.preview', { flat: hailLoad(0, v.depthM ?? 0).toFixed(2), low: hailLoad(10, v.depthM ?? 0).toFixed(2), steep: hailLoad(30, v.depthM ?? 0).toFixed(2) })}</p>
  {:else}
    <p class="pk-hint" data-testid="nec-hail-none">{tp('loads.nec.hail.notApplicable', { limit: HAIL_ALTITUDE_M })}</p>
  {/if}
</div>
