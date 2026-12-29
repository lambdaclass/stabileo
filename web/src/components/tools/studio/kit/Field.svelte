<script lang="ts">
  import type { Snippet } from 'svelte';
  import { fixed, parseNumber } from './units';
  import { tk } from './i18n';
  import Info from './Info.svelte';

  let { label, value, min, max, step, unit = '', places = 2, about, onchange, onrest, testid }: {
    label: string; value: number; min: number; max: number; step: number; unit?: string; places?: number;
    about?: Snippet; onchange: (v: number) => void; onrest?: () => void; testid?: string;
  } = $props();
  const uid = $props.id();
  let draft = $state<string | null>(null);
  const typed = $derived(draft === null ? value : parseNumber(draft));
  const wrong = $derived(draft !== null && (typed === null || typed < min || typed > max));

  function type(text: string) {
    draft = text;
    const v = parseNumber(text);
    if (v !== null && v >= min && v <= max) onchange(v);
  }
  function slide(raw: string) {
    draft = null;
    onchange(Math.min(max, Math.max(min, Number(raw))));
  }
</script>

<div class="field">
  <div class="top">
    <label for="{uid}-n">{label}</label>
    {#if about}<Info label={label}>{@render about()}</Info>{/if}
    <span class="entry" class:wrong>
      <input id="{uid}-n" type="text" inputmode="decimal" autocomplete="off" value={draft ?? fixed(value, places)} aria-invalid={wrong} aria-describedby={wrong ? `${uid}-e` : undefined}
        oninput={e => type(e.currentTarget.value)} onblur={() => { draft = null; onrest?.(); }} onkeydown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} data-testid={testid} />
      {#if unit}<span class="unit">{unit}</span>{/if}
    </span>
  </div>
  <input type="range" {min} {max} {step} {value} aria-label={label} aria-valuetext={`${fixed(value, places)} ${unit}`} oninput={e => slide(e.currentTarget.value)} onchange={() => onrest?.()} style:--at={(value - min) / (max - min)} />
  {#if wrong}<p class="error" id="{uid}-e">{tk('studio.range', { min: fixed(min, places), max: fixed(max, places) })}</p>{/if}
</div>

<style>
  .field { display: grid; gap: .1rem; min-width: 0; }
  .top { display: flex; align-items: center; gap: .35rem; min-width: 0; }
  label { font-size: .9375rem; color: var(--fg); min-width: 0; overflow-wrap: anywhere; }
  .entry { margin-left: auto; display: inline-flex; align-items: baseline; gap: .3rem; padding: 0 .5rem; border: 1px solid var(--hair); border-radius: 4px; background: var(--card); flex: none; }
  .entry:focus-within { border-color: var(--st-focus, #6fb0ea); }
  .entry.wrong { border-color: var(--st-danger); }
  .entry input { width: 3.4rem; min-height: 34px; padding: 0; border: 0; background: none; color: var(--fg); font: 500 .9375rem var(--lp-mono); text-align: right; outline: none; }
  .unit { font: .75rem var(--lp-mono); color: var(--fg-2); }
  input[type='range'] { width: 100%; height: 30px; margin: 0; appearance: none; background: none; cursor: pointer; touch-action: pan-y; }
  input[type='range']::-webkit-slider-runnable-track { height: 4px; border-radius: 2px; background: linear-gradient(to right, var(--lp-accent) calc(var(--at) * 100%), var(--track) 0); }
  input[type='range']::-moz-range-track { height: 4px; border-radius: 2px; background: linear-gradient(to right, var(--lp-accent) calc(var(--at) * 100%), var(--track) 0); }
  input[type='range']::-webkit-slider-thumb { appearance: none; width: 18px; height: 18px; margin-top: -7px; border-radius: 50%; border: 3px solid var(--lp-accent); background: var(--stage-bg); }
  input[type='range']::-moz-range-thumb { width: 12px; height: 12px; border-radius: 50%; border: 3px solid var(--lp-accent); background: var(--stage-bg); }
  input[type='range']:focus-visible { outline: 2px solid var(--st-focus, #6fb0ea); outline-offset: 0; border-radius: 4px; }
  .error { margin: 0; font-size: .8125rem; color: var(--st-danger); }
  @media (any-pointer: coarse) { .entry input { min-height: 42px; font-size: 1rem; } input[type='range'] { height: 40px; } }
</style>
