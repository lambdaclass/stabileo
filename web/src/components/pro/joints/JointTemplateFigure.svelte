<script lang="ts">
  /** A small elevation of each joint a study can start from, for the cards that start one. */
  import type { JointTemplate } from '../../../lib/joint-study/scratch';

  let { template, size = 96 }: { template: JointTemplate; size?: number } = $props();
</script>

<svg viewBox="0 0 96 64" width={size} height={(size * 64) / 96} aria-hidden="true">
  {#if template === 'beamColumn'}
    <path class="m" d="M30 2H40V62H30Z" /><path class="m" d="M44 24H92V34H44Z" /><path class="p" d="M40 18H44V40H40Z" /><circle class="b" cx="42" cy="21" r="1.6" /><circle class="b" cx="42" cy="37" r="1.6" />
  {:else if template === 'beamColumnWeb'}
    <path class="m" d="M26 2H30V62H26Z M46 2H50V62H46Z" /><path class="w" d="M30 2H46V62H30Z" /><path class="m" d="M50 26H92V32H50Z" /><path class="p" d="M50 22H58V36H50Z" /><circle class="b" cx="55" cy="29" r="1.6" />
  {:else if template === 'beamBeam'}
    <path class="m" d="M4 22H92V34H4Z" /><path class="w" d="M38 36H58V62H38Z" /><path class="p" d="M44 34H52V46H44Z" /><circle class="b" cx="48" cy="40" r="1.6" />
  {:else if template === 'knee'}
    <path class="m" d="M14 18H24V62H14Z" /><path class="m" d="M28 14L90 4L92 12L30 22Z" /><path class="p" d="M24 8H28V28H24Z" /><circle class="b" cx="26" cy="11" r="1.6" /><circle class="b" cx="26" cy="25" r="1.6" />
  {:else if template === 'apex'}
    <path class="m" d="M6 34L46 22V32L6 44Z M50 22L90 34V44L50 32Z" /><path class="p" d="M46 16H50V38H46Z" /><circle class="b" cx="48" cy="20" r="1.6" /><circle class="b" cx="48" cy="34" r="1.6" />
  {:else if template === 'splice'}
    <path class="m" d="M4 26H46V38H4Z M50 26H92V38H50Z" /><path class="p" d="M30 22H66V26H30Z M30 38H66V42H30Z" /><circle class="b" cx="36" cy="24" r="1.4" /><circle class="b" cx="60" cy="24" r="1.4" /><circle class="b" cx="36" cy="40" r="1.4" /><circle class="b" cx="60" cy="40" r="1.4" />
  {:else if template === 'base'}
    <path class="c" d="M8 48H88V62H8Z" /><path class="p" d="M26 44H70V48H26Z" /><path class="m" d="M42 2H54V44H42Z" /><path class="a" d="M32 44V58M64 44V58" />
  {:else}
    <path class="m" d="M20 2H30V62H20Z" /><path class="m" d="M30 40H92V48H30Z" /><path class="p" d="M30 18L50 18L58 38L30 38Z" /><path class="m" d="M44 30L86 4L90 10L48 36Z" /><circle class="b" cx="52" cy="28" r="1.4" /><circle class="b" cx="60" cy="23" r="1.4" />
  {/if}
</svg>

<style>
  .m { fill: var(--st-text-3); }
  .w { fill: var(--st-surface-3); }
  .p { fill: var(--st-accent); opacity: 0.85; }
  .b { fill: var(--st-text); }
  .c { fill: var(--st-surface-3); stroke: var(--st-text-3); stroke-width: 1; }
  .a { stroke: var(--st-text); stroke-width: 2; }
</style>
