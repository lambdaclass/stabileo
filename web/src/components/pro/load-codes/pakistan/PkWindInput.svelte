<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import Wind716 from '../asce7-16/Wind716.svelte';
  import { WIND_DEFAULTS, WIND_REGIONS, type PkWindInput, type WindRegion } from '../../../../lib/codes/pakistan/inputs';
  import { basicSpeed, windInputRefusal } from '../../../../lib/codes/pakistan/bcp-wind';

  let { value, onchange }: CodeInputProps<PkWindInput> = $props();

  const v = $derived(value ?? {});
  const set = (patch: Partial<PkWindInput>) => onchange({ ...v, ...patch });
  const num = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
  const region = $derived(v.speedRegion ?? WIND_DEFAULTS.region);
  const refusal = $derived(windInputRefusal(v));
  const speed = $derived(refusal ? undefined : basicSpeed(v)?.v);
</script>

<Wind716 value={v} {onchange} prefix="loads.pk" id="pk" {speed} {refusal}>
  {#snippet speedFields()}
    <label class="al-field al-field-wide"><span class="al-label">{t('loads.pk.wind.region')}</span>
      <select value={region} onchange={(e) => set({ speedRegion: e.currentTarget.value as WindRegion })} data-testid="pk-wind-region">
        {#each WIND_REGIONS as r (r)}<option value={r}>{t(`loads.pk.wind.region.${r}`)}</option>{/each}
      </select></label>
    <label class="al-field"><span class="al-label">V [m/s]</span>
      <input type="number" min="0" step="0.1" value={region === 'site' ? (v.V ?? '') : (speed?.toFixed(1) ?? '')} disabled={region !== 'site'} oninput={(e) => set({ V: num(e) })} data-testid="pk-wind-speed" /></label>
  {/snippet}
</Wind716>
