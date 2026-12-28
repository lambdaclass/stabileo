<script lang="ts">
  import InfoTip from '../../../InfoTip.svelte';
  import { tp } from '../../../../lib/i18n';
  import { parseDecimal, shownNumber } from '../../../../lib/utils/numeric-input';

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

  let draft = $state<string | null>(null);
  let editing = $state(false);
  const text = $derived(shownNumber(draft, value, editing));
  const invalid = $derived(draft !== null && draft.trim() !== '' && parseDecimal(draft) === null);

  function type(s: string) {
    draft = s;
    editing = true;
    const n = parseDecimal(s);
    if (n !== null) onchange?.(n);
    else if (s.trim() === '') onchange?.(undefined);
  }
</script>

<label class="al-field"><span class="al-label">{label}{#if sub}<sub>{sub}</sub>{/if}{unit ? ` [${unit}]` : ''}{#if hint}<InfoTip text={hint} />{/if}</span>
  <input type="text" inputmode="decimal" value={text} placeholder={String(placeholder)} {disabled} aria-invalid={invalid || undefined}
    oninput={(e) => type(e.currentTarget.value)} onblur={() => { editing = false; }} data-testid={testid} />
  {#if invalid}<span role="alert">{tp('svc.engine.nonFiniteNumber', { path: label, value: text })}</span>{/if}
</label>
