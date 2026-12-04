<script lang="ts">
  /** A number typed in the unit shown; the change is taken on commit (enter or leaving the field) and only when it parses. */
  let { label, value, unit = '', scale = 1, step = 'any', testid, onchange, digits = 3 }: {
    label: string; value: number; unit?: string; scale?: number; step?: string; testid?: string;
    onchange: (v: number) => void; digits?: number;
  } = $props();
  const shown = $derived(String(Number((value * scale).toFixed(digits))));
  function commit(e: Event & { currentTarget: HTMLInputElement }) {
    const v = Number(e.currentTarget.value.replace(',', '.'));
    if (Number.isFinite(v)) onchange(v / scale);
    else e.currentTarget.value = shown;
  }
</script>

<label class="bn">
  <span class="bn-l">{label}{#if unit}<span class="bn-u"> ({unit})</span>{/if}</span>
  <input type="number" {step} value={shown} onchange={commit} data-testid={testid} />
</label>

<style>
  .bn { display: flex; flex-direction: column; gap: 2px; font-size: 0.68rem; color: var(--st-text-2); min-width: 0; }
  .bn input { font-size: 0.72rem; width: 100%; min-width: 0; }
  .bn-u { color: var(--st-text-3); }
</style>
