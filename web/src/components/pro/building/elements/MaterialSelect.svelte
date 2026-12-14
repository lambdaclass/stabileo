<script lang="ts">
  /** A material of the model, of one family (concrete, steel, timber), for an element's list. */
  import { t } from '../../../../lib/i18n';
  import { modelStore } from '../../../../lib/store/model.svelte';
  import { familyOfMaterial, type TypologyFamily } from '../../../../lib/model/building/typology-defaults';

  let { value, family, onpick, testid }: { value: number | undefined; family: TypologyFamily | null; onpick: (id: number) => void; testid?: string } = $props();
  const list = $derived([...modelStore.materials.values()].filter((m) => !family || familyOfMaterial(m) === family || m.id === value));
</script>

<label>{t('building.elements.material')}
  <select value={value ?? ''} onchange={(e) => { const v = Number(e.currentTarget.value); if (v) onpick(v); }} data-testid={testid}>
    {#if value === undefined}<option value="" disabled>—</option>{/if}
    {#each list as m (m.id)}<option value={m.id}>{m.name}</option>{/each}
  </select>
</label>
