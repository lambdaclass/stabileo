<script lang="ts">
  /**
   * A number typed in the reader's unit system, stored in SI.
   *
   * The model keeps SI (kN, kN·m, kN/m, m, MPa…) whatever the reader chose
   * under Settings › Units. Fields used to show and take the SI number with an
   * SI unit beside it, so switching to tf or kip changed the drawing and the
   * results but not what one typed. This shows the value converted
   * (`toDisplay`), says the unit, and hands back SI (`fromDisplay`).
   *
   * A field left as shown keeps the exact value behind it: converting to the
   * display and back would round it to the digits on screen. What it shows and
   * what a typed text commits are `utils/unit-input.ts`.
   */
  import { untrack } from 'svelte';
  import { uiStore } from '../lib/store/ui.svelte';
  import { projectSetup } from '../lib/store/project-setup.svelte';
  import { unitLabel, type Quantity } from '../lib/utils/units';
  import { unitInputText, unitInputCommit } from '../lib/utils/unit-input';

  interface Props {
    /** The value in SI. */
    value: number;
    qty: Quantity;
    /** Called with the new value in SI. */
    onchange: (si: number) => void;
    /** Show the unit after the field (default true). */
    unit?: boolean;
    /** The input's class, for the surrounding component's own styling. */
    inputClass?: string;
    step?: string;
    min?: number;
    title?: string;
    disabled?: boolean;
    testid?: string;
    /** Commit on every keystroke rather than on change (a toolbar value read when clicking). */
    live?: boolean;
    /** Shown in an empty field: a value that is NaN shows empty. */
    placeholder?: string;
    /** Called when the field is emptied; without it an empty field commits nothing. */
    onempty?: () => void;
  }
  let { value, qty, onchange, unit = true, inputClass = '', step = 'any', min, title, disabled = false, testid, live = false, placeholder, onempty }: Props = $props();

  // Six significant figures, and a length to the millimetre however large it is.
  const shown = $derived(unitInputText(value, qty, uiStore.unitSystem));
  const label = $derived(unitLabel(qty, uiStore.unitSystem));

  /*
   * What the field holds. Following the value while the field is not being
   * typed in, and left alone while it is: a field that committed on every
   * keystroke would otherwise be rewritten under the cursor ("1." to "1").
   */
  let text = $state(untrack(() => shown));
  let focused = $state(false);
  $effect(() => { const s = shown; if (!focused) text = s; });
  // What was being typed was meant for another project, or in other units: it is dropped, never read as this one's.
  $effect(() => { void projectSetup.visit; void uiStore.unitSystem; text = untrack(() => shown); });

  function commit(raw: string) {
    if (onempty && raw.trim() === '') { onempty(); return; }
    const si = unitInputCommit(raw, value, qty, uiStore.unitSystem);
    if (si !== null) onchange(si);
  }
</script>

<input
  type="number"
  class={inputClass}
  bind:value={text}
  {step}
  {min}
  {title}
  {placeholder}
  {disabled}
  data-testid={testid}
  onfocus={() => (focused = true)}
  onblur={() => { focused = false; text = shown; }}
  oninput={live ? () => commit(String(text ?? '')) : undefined}
  onchange={() => commit(String(text ?? ''))}
/>{#if unit}<span class="ft-unit unit-label">{label}</span>{/if}

<style>
  .unit-label { margin-left: 2px; white-space: nowrap; }
</style>
