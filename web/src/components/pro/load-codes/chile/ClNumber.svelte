<script lang="ts">
  import { fromQ, toQ, unitQ } from '../../../../lib/store/display-units.svelte';
  import InfoTip from '../../../InfoTip.svelte';
  import { tp } from '../../../../lib/i18n';
  import { parseDecimal, shownNumber } from '../../../../lib/utils/numeric-input';

  import type { Quantity } from '../../../../lib/utils/units';

  interface Props {
    label: string;
    sub?: string;
    unit?: string;
    hint?: string;
    value: number | undefined;
    placeholder?: string | number;
    disabled?: boolean;
    testid: string;
    onchange?: (v: number | undefined) => void;
  }
  let { label, sub = '', unit = '', hint = '', value, placeholder = '', disabled = false, testid, onchange }: Props = $props();

  const STATED: Record<string, Quantity> = { 'kN/m²': 'areaLoad', m: 'length', 'm/s': 'speed' };
  /** A magnitude of the project is typed and read in its units, whatever unit the code's own form names. */
  const qty = $derived(STATED[unit]);
  const said = $derived(qty ? unitQ(qty) : unit);
  const inUnits = (v: number) => (qty ? +toQ(v, qty).toPrecision(6) : v);
  const hinted = $derived(typeof placeholder === 'number' ? inUnits(placeholder) : placeholder);

  let draft = $state<string | null>(null);
  let editing = $state(false);
  const text = $derived(shownNumber(draft, value === undefined ? undefined : inUnits(value), editing));
  const invalid = $derived(draft !== null && draft.trim() !== '' && parseDecimal(draft) === null);

  function type(s: string) {
    draft = s;
    editing = true;
    const n = parseDecimal(s);
    if (n !== null) onchange?.(qty ? fromQ(n, qty) : n);
    else if (s.trim() === '') onchange?.(undefined);
  }
</script>

<label class="al-field"><span class="al-label">{label}{#if sub}<sub>{sub}</sub>{/if}{said ? ` [${said}]` : ''}{#if hint}<InfoTip text={hint} />{/if}</span>
  <input type="text" inputmode="decimal" value={text} placeholder={String(hinted)} {disabled} aria-invalid={invalid || undefined}
    oninput={(e) => type(e.currentTarget.value)} onblur={() => { editing = false; }} data-testid={testid} />
  {#if invalid}<span role="alert">{tp('svc.engine.nonFiniteNumber', { path: label, value: text })}</span>{/if}
</label>
