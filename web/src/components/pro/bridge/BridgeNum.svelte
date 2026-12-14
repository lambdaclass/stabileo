<script lang="ts">
  /**
   * A number typed in the unit shown; the change is taken on commit (enter or leaving the field)
   * and only when it parses. `dim` names the dimension it sets on the step's drawing, lit while
   * the field is hovered or edited.
   */
  import { bridgeUi } from '../../../lib/store/bridge.svelte';

  let { label, value, unit = '', scale = 1, step = 'any', testid, onchange, digits = 3, dim, disabled = false }: {
    label: string; value: number; unit?: string; scale?: number; step?: string; testid?: string;
    onchange: (v: number) => void; digits?: number; dim?: string; disabled?: boolean;
  } = $props();
  const light = (on: boolean) => { if (dim) bridgeUi.hot = on ? dim : bridgeUi.hot === dim ? null : bridgeUi.hot; };
  const shown = $derived(String(Number((value * scale).toFixed(digits))));
  function commit(e: Event & { currentTarget: HTMLInputElement }) {
    const v = Number(e.currentTarget.value.replace(',', '.'));
    if (Number.isFinite(v)) onchange(v / scale);
    else e.currentTarget.value = shown;
  }
</script>

<label class="bn" class:hot={!!dim && bridgeUi.hot === dim} onpointerenter={() => light(true)} onpointerleave={() => light(false)} onfocusin={() => light(true)} onfocusout={() => light(false)}>
  <span class="bn-l">{label}{#if unit}<span class="bn-u"> ({unit})</span>{/if}</span>
  <input type="number" {step} value={shown} onchange={commit} data-testid={testid} {disabled} />
</label>

<style>
  .bn { display: flex; flex-direction: column; gap: 2px; font-size: 0.68rem; color: var(--st-text-2); min-width: 0; }
  .bn input { font-size: 0.72rem; width: 100%; min-width: 0; }
  .bn-u { color: var(--st-text-3); }
  .bn.hot .bn-l { color: var(--st-accent); }
</style>
