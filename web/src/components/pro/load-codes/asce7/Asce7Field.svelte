<script lang="ts">
  import { fromQ, toQ, unitQ } from '../../../../lib/store/display-units.svelte';
  import InfoTip from '../../../InfoTip.svelte';
  import { tp } from '../../../../lib/i18n';
  import { parseDecimal } from '../../../../lib/utils/numeric-input';

  import type { Quantity } from '../../../../lib/utils/units';

  interface Props {
    label: string;
    value: number | undefined;
    unit?: string;
    hint?: string;
    placeholder?: string;
    testid?: string;
    onchange: (v: number | undefined) => void;
  }
  let { label, value, unit = '', hint = '', placeholder = '', testid, onchange }: Props = $props();
  const STATED: Record<string, Quantity> = { 'kN/m²': 'areaLoad', m: 'length', 'm/s': 'speed' };
  /** A magnitude of the project is typed and read in its units, whatever unit the code's own form names. */
  const qty = $derived(STATED[unit]);
  const said = $derived(qty ? unitQ(qty) : unit);
  const hinted = $derived(qty && Number.isFinite(parseFloat(placeholder)) ? String(+toQ(parseFloat(placeholder), qty).toPrecision(6)) : placeholder);
  let draft = $state<string | null>(null);
  const text = $derived(draft ?? String(value === undefined ? '' : qty ? +toQ(value, qty).toPrecision(6) : value));
  const parsed = $derived(parseDecimal(text));
  const invalid = $derived(draft !== null && text.trim() !== '' && parsed === null);

  function commit() {
    if (draft === null || invalid) return;
    const next = parsed === null ? undefined : qty ? fromQ(parsed, qty) : parsed;
    draft = null;
    if (next !== value) onchange(next);
  }
</script>

<label class="a7-field">
  <span class="pk-label">{label}{#if hint}<InfoTip text={hint} />{/if}</span>
  <span class="pk-row">
    <input class="a7-input" type="text" inputmode="decimal" value={text} aria-invalid={invalid || undefined} oninput={(e) => { draft = e.currentTarget.value; }} placeholder={hinted} data-testid={testid}
      onblur={commit} onkeydown={(e) => { if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur(); }} />
    {#if said}<span class="pk-label">{said}</span>{/if}
  </span>
  {#if invalid}<span role="alert">{tp('svc.engine.nonFiniteNumber', { path: label, value: text })}</span>{/if}
</label>

<style>
  .a7-field { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
  .a7-input { width: 6.5rem; }
</style>
