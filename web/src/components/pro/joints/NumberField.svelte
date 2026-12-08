<script lang="ts">
  /** A number with its unit; one that may be left to follow from the rest shows what it would be and is cleared to go back to that. */
  let { label, value, unit = 'mm', onchange, testid, min = 0, auto = null, title, placeholder }: {
    label: string;
    value: number | null;
    unit?: string;
    onchange: (next: number | null) => void;
    testid?: string;
    min?: number;
    /** What the value follows from the rest when it is left empty; given, the field may be emptied. */
    auto?: number | null;
    title?: string;
    /** What the empty field reads, in place of the automatic value. */
    placeholder?: string;
  } = $props();

  function change(e: Event) {
    const raw = (e.currentTarget as HTMLInputElement).value.trim();
    if (raw === '') { if (auto !== null) onchange(null); return; }
    const v = Number(raw.replace(',', '.'));
    if (Number.isFinite(v) && v > min) onchange(v);
  }
</script>

<label class="nf" {title}>
  <span>{label}</span>
  <input type="text" inputmode="decimal" value={value ?? ''} placeholder={placeholder ?? (auto !== null ? String(Math.abs(auto) < 10 ? Math.round(100 * auto) / 100 : Math.round(auto)) : '')} onchange={change} data-testid={testid} />
  {#if unit}<small>{unit}</small>{/if}
</label>

<style>
  .nf { display: inline-flex; align-items: center; gap: 4px; color: var(--st-text-2); font-size: 0.72rem; }
  input { width: 4.2rem; font: inherit; padding: 2px 4px; border: 1px solid var(--st-hair-strong); border-radius: 3px; background: var(--st-surface); color: var(--st-text); font-variant-numeric: tabular-nums; text-align: right; }
  input::placeholder { color: var(--st-text-3); font-style: italic; }
  input:focus-visible { outline: 2px solid var(--st-focus); outline-offset: 1px; }
  small { color: var(--st-text-3); }
</style>
