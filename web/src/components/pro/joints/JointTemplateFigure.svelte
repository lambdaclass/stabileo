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
  {:else if template === 'beamColumnFlush'}
    <path class="m" d="M30 2H40V62H30Z" /><path class="m" d="M44 22H92V36H44Z" /><path class="p" d="M40 22H44V36H40Z" /><circle class="b" cx="42" cy="26" r="1.6" /><circle class="b" cx="42" cy="32" r="1.6" />
  {:else if template === 'beamColumnHaunch'}
    <path class="m" d="M30 2H40V62H30Z" /><path class="m" d="M44 16H92V26H44Z" /><path class="m" d="M44 26V42L76 26Z" /><path class="p" d="M40 10H44V44H40Z" /><circle class="b" cx="42" cy="13" r="1.6" /><circle class="b" cx="42" cy="22" r="1.6" /><circle class="b" cx="42" cy="38" r="1.6" />
  {:else if template === 'beamColumnWelded'}
    <path class="m" d="M30 2H40V62H30Z" /><path class="m" d="M40 24H92V34H40Z" /><path class="p" d="M40 24H47L40 17Z M40 34H47L40 41Z" />
  {:else if template === 'beamColumnCleat'}
    <path class="m" d="M30 2H40V62H30Z" /><path class="m" d="M44 24H92V34H44Z" /><path class="p" d="M40 20H54V38H40Z" /><circle class="b" cx="50" cy="25" r="1.4" /><circle class="b" cx="50" cy="33" r="1.4" /><circle class="b" cx="43" cy="25" r="1.4" /><circle class="b" cx="43" cy="33" r="1.4" />
  {:else if template === 'beamColumnCross'}
    <path class="m" d="M43 2H53V62H43Z" /><path class="m" d="M4 24H39V34H4Z M57 24H92V34H57Z" /><path class="p" d="M39 18H43V40H39Z M53 18H57V40H53Z" /><circle class="b" cx="41" cy="21" r="1.4" /><circle class="b" cx="41" cy="37" r="1.4" /><circle class="b" cx="55" cy="21" r="1.4" /><circle class="b" cx="55" cy="37" r="1.4" />
  {:else if template === 'beamBeamBoth'}
    <path class="m" d="M43 2H53V62H43Z" /><path class="w" d="M4 27H40V37H4Z M56 27H92V37H56Z" /><path class="p" d="M38 23H43V41H38Z M53 23H58V41H53Z" /><circle class="b" cx="40" cy="32" r="1.4" /><circle class="b" cx="56" cy="32" r="1.4" />
  {:else if template === 'kneeHaunch'}
    <path class="m" d="M14 18H24V62H14Z" /><path class="m" d="M28 14L90 4L92 12L30 22Z" /><path class="m" d="M28 22V38L58 17Z" /><path class="p" d="M24 8H28V42H24Z" /><circle class="b" cx="26" cy="11" r="1.6" /><circle class="b" cx="26" cy="19" r="1.6" /><circle class="b" cx="26" cy="36" r="1.6" />
  {:else if template === 'spliceEndPlate'}
    <path class="m" d="M4 26H44V38H4Z M52 26H92V38H52Z" /><path class="p" d="M44 20H52V44H44Z" /><circle class="b" cx="48" cy="23" r="1.4" /><circle class="b" cx="48" cy="29" r="1.4" /><circle class="b" cx="48" cy="35" r="1.4" /><circle class="b" cx="48" cy="41" r="1.4" />
  {:else if template === 'columnSplice'}
    <path class="m" d="M42 2H54V30H42Z M42 34H54V62H42Z" /><path class="p" d="M38 16H42V48H38Z M54 16H58V48H54Z" /><circle class="b" cx="40" cy="21" r="1.4" /><circle class="b" cx="40" cy="43" r="1.4" /><circle class="b" cx="56" cy="21" r="1.4" /><circle class="b" cx="56" cy="43" r="1.4" />
  {:else if template === 'columnOnBeam'}
    <path class="m" d="M4 36H92V48H4Z" /><path class="m" d="M42 2H54V32H42Z" /><path class="p" d="M34 32H62V36H34Z" /><circle class="b" cx="38" cy="34" r="1.4" /><circle class="b" cx="58" cy="34" r="1.4" />
  {:else if template === 'baseBlock'}
    <path class="c" d="M18 40H78V62H18Z" /><path class="k" d="M30 44Q48 66 66 44Z" /><path class="p" d="M30 36H66V40H30Z" /><path class="m" d="M42 2H54V36H42Z" /><path class="a" d="M35 36V54M61 36V54" />
  {:else if template === 'columnCap'}
    <path class="m" d="M4 14H92V26H4Z" /><path class="m" d="M42 30H54V62H42Z" /><path class="p" d="M34 26H62V30H34Z" /><circle class="b" cx="38" cy="28" r="1.4" /><circle class="b" cx="58" cy="28" r="1.4" />
  {:else if template === 'baseHollow'}
    <path class="c" d="M8 48H88V62H8Z" /><path class="p" d="M26 44H70V48H26Z" /><path class="m" d="M40 2H56V44H40Z" /><path class="w" d="M43 2H53V44H43Z" /><path class="a" d="M32 44V58M64 44V58" />
  {:else if template === 'baseRibs'}
    <path class="c" d="M8 48H88V62H8Z" /><path class="p" d="M24 44H72V48H24Z M42 24V44H30Z M54 24V44H66Z" /><path class="m" d="M42 2H54V44H42Z" /><path class="a" d="M28 44V58M68 44V58" />
  {:else if template === 'baseCross'}
    <path class="c" d="M8 48H88V62H8Z" /><path class="p" d="M22 44H74V48H22Z M42 24V44H30Z M54 24V44H66Z" /><path class="m" d="M42 2H54V44H42Z" /><path class="p" d="M46 24H50V44H46Z" /><path class="a" d="M26 44V58M70 44V58" />
  {:else if template === 'baseBrace'}
    <path class="c" d="M8 48H88V62H8Z" /><path class="p" d="M22 44H74V48H22Z M54 28H68V44H54Z" /><path class="m" d="M36 2H48V44H36Z" /><path class="m" d="M58 40L88 10L92 14L62 44Z" /><circle class="b" cx="62" cy="37" r="1.4" /><path class="a" d="M28 44V58M68 44V58" />
  {:else if template === 'purlinSeat'}
    <path class="m" d="M4 44L92 36V44L4 52Z" /><path class="m" d="M38 14H58V36H38Z" /><path class="w" d="M42 18H54V32H42Z" /><path class="p" d="M58 24H62V38H58Z M58 36H70V39H58Z" /><circle class="b" cx="60" cy="29" r="1.4" />
  {:else if template === 'trussNode'}
    <path class="p" d="M26 40L34 16H62L70 40Z" /><path class="m" d="M4 40H92V48H4Z" /><path class="m" d="M45 4H51V36H45Z" /><path class="m" d="M10 8L40 34L36 38L6 12Z M86 8L56 34L60 38L90 12Z" /><circle class="b" cx="48" cy="24" r="1.4" /><circle class="b" cx="34" cy="30" r="1.4" /><circle class="b" cx="62" cy="30" r="1.4" />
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
  .k { fill: var(--st-accent); opacity: 0.35; }
</style>
