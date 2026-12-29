<script lang="ts">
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
    <label class="al-field"><span class="al-label">V [m/s]</span>
      <input type="number" min="0" step="0.1" value={v.V ?? ''} oninput={(e) => onchange({ ...v, V: typed(e) })} data-testid="id-wind-speed" /></label>
  {/snippet}
</Wind716>
