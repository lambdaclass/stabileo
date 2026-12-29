<script lang="ts">
  import InfoTip from '../../../InfoTip.svelte';
  import { tp } from '../../../../lib/i18n';
  import { parseDecimal } from '../../../../lib/utils/numeric-input';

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
  let draft = $state<string | null>(null);
  const text = $derived(draft ?? String(value ?? ''));
  const parsed = $derived(parseDecimal(text));
  const invalid = $derived(draft !== null && text.trim() !== '' && parsed === null);

  function commit() {
    if (draft === null || invalid) return;
    const next = parsed ?? undefined;
    draft = null;
    if (next !== value) onchange(next);
  }
</script>

<label class="a7-field">
  <span class="pk-label">{label}{#if hint}<InfoTip text={hint} />{/if}</span>
  <span class="pk-row">
    <input class="a7-input" type="text" inputmode="decimal" value={text} aria-invalid={invalid || undefined} oninput={(e) => { draft = e.currentTarget.value; }} {placeholder} data-testid={testid}
      onblur={commit} onkeydown={(e) => { if (e.key === 'Enter') (e.currentTarget as HTMLInputElement).blur(); }} />
    {#if unit}<span class="pk-label">{unit}</span>{/if}
  </span>
  {#if invalid}<span role="alert">{tp('svc.engine.nonFiniteNumber', { path: label, value: text })}</span>{/if}
</label>

<style>
  .a7-field { display: flex; flex-direction: column; gap: 0.15rem; min-width: 0; }
  .a7-input { width: 6.5rem; }
</style>
