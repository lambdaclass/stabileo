<script lang="ts">
  import { t } from '../../../../lib/i18n';
  import type { CodeInputProps } from '../registry';
  import Seismic716 from '../asce7-16/Seismic716.svelte';
  import { SEISMIC_DEFAULTS, riskOf, type IdSeismicInput } from '../../../../lib/codes/indonesia/inputs';
  import { idSpectrum } from '../../../../lib/codes/indonesia/sni-spectrum';

  let { value, onchange, codeInputs }: CodeInputProps<IdSeismicInput> = $props();
  const v = $derived(value ?? {});
</script>

<Seismic716 value={v} {onchange} prefix="loads.id" id="id" siteName={(c) => `S${c}`} defaults={SEISMIC_DEFAULTS} risk={riskOf({ codeInputs })} spectrum={(i) => idSpectrum(i.ss, i.s1, i)}>
  {#snippet extra()}
    {#if v.siteClass === 'B'}
      <label class="pk-check"><input type="checkbox" checked={v.rockMeasured ?? false} onchange={(e) => onchange({ ...v, rockMeasured: e.currentTarget.checked })} data-testid="id-seismic-rock" />{t('loads.id.seismic.rockMeasured')}</label>
    {/if}
  {/snippet}
</Seismic716>
