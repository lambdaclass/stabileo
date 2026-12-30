<script lang="ts">
  import QuantityInput from '../../loads/QuantityInput.svelte';
  import type { CodeInputProps } from '../registry';
  import Wind716 from '../asce7-16/Wind716.svelte';
  import type { IdWindInput } from '../../../../lib/codes/indonesia/inputs';
  import { windInputRefusal } from '../../../../lib/codes/indonesia/sni-wind';

  let { value, onchange }: CodeInputProps<IdWindInput> = $props();

  const v = $derived(value ?? {});
  const typed = (e: Event): number | undefined => {
    const s = (e.currentTarget as HTMLInputElement).value.trim().replace(',', '.');
    const n = Number(s);
    return s === '' || !Number.isFinite(n) ? undefined : n;
  };
</script>

<Wind716 value={v} {onchange} prefix="loads.id" id="id" speed={v.V} refusal={windInputRefusal(v)}>
  {#snippet speedFields()}
    <label class="al-field"><span class="al-label">V</span>
      <QuantityInput nullable bind:value={() => v.V ?? null, (n) => onchange({ ...v, V: n ?? undefined })} quantity="speed" min={0} testid="id-wind-speed" wrap="al-unit-field" /></label>
  {/snippet}
</Wind716>
