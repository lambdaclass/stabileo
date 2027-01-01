<script lang="ts">
  import type { CodeInputProps } from '../registry';
  import Risk716 from '../asce7-16/Risk716.svelte';
  import { BASIS_DEFAULTS, type IdBasisInput } from '../../../../lib/codes/indonesia/inputs';

  let { value, onchange }: CodeInputProps<IdBasisInput> = $props();
</script>

<Risk716 value={value?.riskCategory ?? BASIS_DEFAULTS.riskCategory} onchange={(riskCategory) => onchange({ ...value, riskCategory })} prefix="loads.id" id="id" />
