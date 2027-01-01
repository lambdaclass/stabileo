<script lang="ts" generics="T extends number | null = number">
  /**
   * A number typed in the project's display units and kept in SI: what the field shows and reads
   * goes through `toDisplay` / `fromDisplay`, so a code in other units, or a reader who works in
   * kgf/m², does not make the dialog that holds the value change. A comma or a point both read
   * (`parseDecimal`); a value that does not parse leaves the stored one as it was. The unit is
   * shown beside the field, and follows the unit system.
   *
   * The bound value follows the typing; `onchange` is told once, when the field is left (a table
   * cell writes the model there, one undo step per edit). While the field has the focus, what is
   * typed is not rewritten under the cursor. `nullable`: an empty field is `null`, the default the
   * placeholder names (a J value left empty is the I value).
   */
  import { untrack } from 'svelte';
  import { uiStore } from '../../../lib/store/ui.svelte';
  import { projectSetup } from '../../../lib/store/project-setup.svelte';
  import { fineUnit, fmtAt, fromFine, toFine } from '../../../lib/store/display-units.svelte';
  import { unitLabel, type Quantity } from '../../../lib/utils/units';
  import { typedValue, unitInputText } from '../../../lib/utils/unit-input';
  import { parseDecimal } from '../../../lib/utils/numeric-input';

  interface Props {
    /** SI; `null` only when `nullable`. */
    value: T;
    quantity: Quantity;
    /** A plate's own dimension: read in millimetres, or in inches where sections are (`fineUnit`). */
    fine?: boolean;
    /** SI bounds, checked after the conversion. */
    min?: number;
    max?: number;
    /**
     * An SI bound the value must be strictly above (a gauge, a spring: 0 is not one). A value at
     * or below it does not read and the field shows the kept value again: an unbound field whose
     * parent dropped a 0 went on showing the 0 it had not taken.
     */
    above?: number;
    nullable?: boolean;
    placeholder?: string;
    testid?: string;
    cls?: string;
    /** The wrapper's class, for a host's own field layout. */
    wrap?: string;
    ariaLabel?: string;
    /** The id of the text that explains the field (`aria-describedby`). */
    describedBy?: string;
    title?: string;
    disabled?: boolean;
    /** Decimals in SI of a value the field only shows (`disabled`): a derived one, not to be read back. */
    shown?: number;
    /** The unit beside the field; off where a column header already says it. */
    showUnit?: boolean;
    /** The SI value, when the field is left with a value that reads. */
    onchange?: (si: T) => void;
    invalidText?: string | null;
  }
  let {
    value = $bindable(), quantity, fine = false, min, max, above, nullable = false, placeholder, testid, cls = '', wrap = '',
    ariaLabel, describedBy, title, disabled = false, shown, showUnit = true, onchange, invalidText = $bindable(),
  }: Props = $props();

  const system = $derived(uiStore.unitSystem);
  const fmt = (v: number | null | undefined) => (v === null || v === undefined || !Number.isFinite(v) ? '' : disabled && shown !== undefined ? fmtAt(v, quantity, shown) : fine ? String(+toFine(v).toPrecision(6)) : unitInputText(v, quantity, system));

  let focused = $state(false);
  let text = $state(untrack(() => invalidText ?? fmt(value)));
  /** The value the field showed when it was entered. */
  let kept: number | null | undefined;
  // What the value says, written into the field whenever the reader is not typing in it.
  $effect(() => { const s = invalidText ?? fmt(value); if (!focused) text = s; });
  // What was being typed was meant for another project, or in other units: it is dropped, never read as this one's.
  $effect(() => { void projectSetup.visit; void system; untrack(() => { kept = value; text = invalidText ?? fmt(value); }); });

  /** The SI value the text reads, `null` for an empty nullable field, or `undefined` when it does not read. */
  function parse(raw: string): number | null | undefined {
    if (raw.trim() === '') return nullable ? null : undefined;
    const v = parseDecimal(raw);
    const si = v === null ? NaN : fine ? (String(v) === fmt(kept) ? kept! : fromFine(v)) : typedValue(v, kept, quantity, system);
    if (!Number.isFinite(si) || (min !== undefined && si < min) || (max !== undefined && si > max) || (above !== undefined && si <= above)) return undefined;
    return si;
  }
  function input(el: HTMLInputElement) {
    text = el.value;
    const si = parse(el.value);
    if (invalidText !== undefined) invalidText = si === undefined ? el.value : null;
    if (si !== undefined) value = si as T;
  }
  function leave(el: HTMLInputElement) {
    const si = parse(el.value);
    if (si === undefined) {
      if (invalidText === undefined) { text = fmt(value); el.value = text; }
      return;
    }
    value = si as T;
    kept = si;
    text = fmt(si);
    onchange?.(si as T);
  }
</script>

<span class="qi {wrap}">
  <input type="text" inputmode="decimal" class={cls} value={text} {placeholder} {disabled} {title} aria-label={ariaLabel} aria-describedby={describedBy}
    onfocus={() => { focused = true; kept = value; }}
    onblur={() => (focused = false)}
    oninput={(e) => input(e.currentTarget)}
    onchange={(e) => leave(e.currentTarget)}
    onclick={(e) => e.stopPropagation()}
    data-testid={testid} />
  {#if showUnit}<span class="qi-unit">{fine ? fineUnit() : unitLabel(quantity, system)}</span>{/if}
</span>

<style>
  .qi { display: inline-flex; align-items: center; gap: 4px; }
  .qi-unit { font-size: 0.66rem; color: var(--st-text-3); white-space: nowrap; }
</style>
