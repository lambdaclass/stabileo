<script lang="ts">
  import type { CodeInputProps } from '../registry';
  import Seismic716 from '../asce7-16/Seismic716.svelte';
  import { SEISMIC_DEFAULTS, riskOf, type PkSeismicInput } from '../../../../lib/codes/pakistan/inputs';
  import { pkSpectrum } from '../../../../lib/codes/pakistan/bcp-spectrum';

  let { value, onchange, codeInputs }: CodeInputProps<PkSeismicInput> = $props();
</script>

<Seismic716 value={value ?? {}} {onchange} prefix="loads.pk" id="pk" siteName={(c) => c} defaults={SEISMIC_DEFAULTS} risk={riskOf({ codeInputs })}
  spectrum={(v) => pkSpectrum(v.siteClass ?? SEISMIC_DEFAULTS.siteClass, v.ss, v.s1, v.siteClass === undefined)} />
