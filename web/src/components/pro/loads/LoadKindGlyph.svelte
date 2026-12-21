<script lang="ts">
  import type { LoadGlyph } from '../../../lib/model/loads/load-kinds';

  let { kind, width = 32 }: { kind: LoadGlyph; width?: number } = $props();
</script>

<svg viewBox="0 0 32 20" {width} height={width * 0.625} aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round">
  {#if kind === 'uniform'}
    <path d="M3 16h26" stroke-width="2" /><path d="M3 3h26" />
    {#each [6, 12, 18, 24] as x (x)}<path d="M{x} 3v9m-2.2-2.6L{x} 12l2.2-2.6" />{/each}
  {:else if kind === 'point'}
    <path d="M3 16h26" stroke-width="2" /><path d="M16 2v11m-2.6-3L16 13l2.6-3" />
  {:else if kind === 'node'}
    <path d="M4 16h24" stroke-width="2" /><circle cx="16" cy="16" r="2.4" fill="currentColor" stroke="none" /><path d="M16 2v9m-2.6-3L16 11l2.6-3" />
  {:else if kind === 'area'}
    <path d="M2 17l6-6h22l-6 6z" />
    {#each [9, 16, 23] as x (x)}<path d="M{x} 1v8m-2-2.4L{x} 9l2-2.4" />{/each}
  {:else if kind === 'varying'}
    <path d="M3 16h26" stroke-width="2" /><path d="M4 11L28 2" />
    <path d="M12 8v4.5m-1.8-2L12 12.5l1.8-2M20 5v7.5m-2-2.3l2 2.3 2-2.3M28 2v10.5m-2-2.3l2 2.3 2-2.3" />
  {:else if kind === 'moment'}
    <path d="M4 16h24" stroke-width="2" /><circle cx="16" cy="16" r="2" fill="currentColor" stroke="none" />
    <path d="M9.5 12.5a7 7 0 1 1 13 0m-3.2-.7l3.2.7.5-3.2" />
  {:else if kind === 'displacement'}
    <path d="M3 7h16" stroke-width="2" /><path d="M3 7c6 0 9 8 20 8" stroke-dasharray="2.5 2.5" />
    <path d="M26 7v8m-2-2.4l2 2.4 2-2.4" />
  {:else if kind === 'thermal'}
    <path d="M18.5 11.6V4a2.5 2.5 0 0 0-5 0v7.6a4 4 0 1 0 5 0z" /><circle cx="16" cy="14.8" r="1.6" fill="currentColor" stroke="none" /><path d="M16 14V7M22 4h4M22 8h3" />
  {:else if kind === 'strain'}
    <path d="M6 13h20" stroke-width="2" /><path d="M4 7h24M6.6 4.4L4 7l2.6 2.6M25.4 4.4L28 7l-2.6 2.6" /><path d="M6 11v4M26 11v4" />
  {:else if kind === 'prestress'}
    <path d="M4 4h24v12H4z" /><path d="M1 7c9 8 21 8 30 0" stroke-dasharray="3 2" /><path d="M1 7l3-.2M31 7l-3-.2" />
  {:else if kind === 'hydro'}
    <path d="M27 2v16" stroke-width="2" /><path d="M3 4c2-1.6 4 1.6 6 0s4 1.6 6 0" />
    <path d="M20 8h5m-2-1.8L25 8l-2 1.8M15 12h10m-2-1.8l2 1.8-2 1.8M9 16h16m-2-1.8l2 1.8-2 1.8" />
  {:else if kind === 'shellPoint'}
    <path d="M2 17l6-6h22l-6 6z" /><path d="M16 1v12m-2.4-3L16 13l2.4-3" />
  {:else if kind === 'thermalQuad'}
    <path d="M2 18l6-6h22l-6 6z" /><path d="M11 9c-1.6-2 1.6-3.4 0-5.6M16 9c-1.6-2 1.6-3.4 0-5.6M21 9c-1.6-2 1.6-3.4 0-5.6" />
  {:else if kind === 'selfWeight'}
    <path d="M7 4h18l2 9H5z" /><path d="M16 6v11m-2.6-3l2.6 3 2.6-3" />
  {/if}
</svg>
