<script lang="ts">
  /** A small section of each kind of ground study, for the buttons that start one. */
  import type { GroundStudyKind } from '../../../lib/ground/study';

  let { kind, size = 96 }: { kind: GroundStudyKind; size?: number } = $props();
</script>

<svg viewBox="0 0 96 56" width={size} height={(size * 56) / 96} aria-hidden="true">
  {#if kind === 'footing'}
    <path class="soil" d="M2 22H94V54H2Z" />
    <path class="part" d="M34 16H62V24H34Z M44 4H52V16H44Z" />
    <path class="line" d="M48 30C38 40 30 44 22 46M48 30C58 40 66 44 74 46" />
  {:else if kind === 'excavation'}
    <path class="soil" d="M2 10H44V54H2Z M44 36H94V54H44Z" />
    <path class="part" d="M43 6H46V50H43Z" />
    <path class="line" d="M46 18H94" />
  {:else}
    <path class="soil" d="M2 12H34L66 36H94V54H2Z" />
    <path class="line" d="M24 12C30 34 48 42 70 36" />
  {/if}
</svg>

<style>
  .soil { fill: var(--st-surface-3); stroke: var(--st-text-3); stroke-width: 1; }
  .part { fill: var(--st-text-2); }
  .line { fill: none; stroke: var(--st-accent); stroke-width: 1.5; stroke-dasharray: 3 2; }
</style>
