<script lang="ts">
  import type { Snippet } from 'svelte';
  import { draggable, type DragHandlers } from './drag';

  let { x, y, label, value, min, max, valuetext, r = 7, hit = 22, selected = false, testid, children, axis = 'both', ...handlers }: DragHandlers & {
    x: number; y: number; label: string;
    /** With a value it is announced as a slider, and without one as a button. */
    value?: number; min?: number; max?: number; valuetext?: string;
    r?: number; hit?: number; selected?: boolean; testid?: string; children?: Snippet; axis?: 'x' | 'y' | 'both';
  } = $props();
  const slider = $derived(value !== undefined);
  const attach = draggable(() => ({ x, y }), () => handlers);
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<g class="handle {axis}" class:selected transform="translate({x.toFixed(2)} {y.toFixed(2)})" tabindex="0"
  role={slider ? 'slider' : 'button'} aria-label={label} aria-valuenow={slider ? value : undefined} aria-valuemin={slider ? min : undefined} aria-valuemax={slider ? max : undefined}
  aria-valuetext={slider ? valuetext : undefined} aria-pressed={!slider && selected ? true : undefined} data-testid={testid} {@attach attach}>
  <circle class="hit" r={hit} />
  {#if children}{@render children()}{:else}<circle class="grip" {r} />{/if}
</g>

<style>
  .handle { cursor: grab; touch-action: none; outline: none; -webkit-tap-highlight-color: transparent; }
  .handle:active { cursor: grabbing; }
  .x { cursor: ew-resize; } .y { cursor: ns-resize; }
  .hit { fill: transparent; stroke: none; }
  .grip { fill: var(--stage-bg); stroke: var(--lp-accent); stroke-width: 2.5; transition: r .12s; }
  .handle:hover .grip, .handle.selected .grip { fill: var(--lp-accent); }
  .handle:focus-visible .hit { stroke: var(--st-focus, #6fb0ea); stroke-width: 2; }
</style>
