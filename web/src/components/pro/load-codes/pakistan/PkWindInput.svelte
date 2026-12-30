<script lang="ts">
  import QuantityInput from '../../loads/QuantityInput.svelte';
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
    <label class="al-field"><span class="al-label">V</span>
      <QuantityInput nullable bind:value={() => region === 'site' ? (v.V ?? null) : (speed ?? null), (n) => set({ V: n ?? undefined })} quantity="speed" min={0} disabled={region !== 'site'} shown={1} testid="pk-wind-speed" wrap="al-unit-field" /></label>
  {/snippet}
</Wind716>
