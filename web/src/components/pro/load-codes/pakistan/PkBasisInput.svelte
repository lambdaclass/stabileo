<script lang="ts">
  import type { CodeInputProps } from '../registry';
  import Risk716 from '../asce7-16/Risk716.svelte';
  import { BASIS_DEFAULTS, type PkBasisInput } from '../../../../lib/codes/pakistan/inputs';

  let { value, onchange }: CodeInputProps<PkBasisInput> = $props();
</script>

<Risk716 value={value?.riskCategory ?? BASIS_DEFAULTS.riskCategory} onchange={(riskCategory) => onchange({ ...value, riskCategory })} prefix="loads.pk" id="pk" />
