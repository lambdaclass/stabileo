<script lang="ts">
  import ExampleThumb from '../examples/ExampleThumb.svelte';
  import { TOOLS } from './registry';
  let { id }: { id: string } = $props();
  const BEAMS = ['simply-supported-beam', 'cantilever-beam', 'column-buckling', 'continuous-beam', 'three-support-beam', 'influence-line', 'beam-natural-frequency'];
  const model = $derived(TOOLS.find(tool => tool.id === id)?.kind === 'model');
</script>

{#if model}
  <ExampleThumb {id} />
{:else if id === 'mohr-2d' || id === 'mohr-3d'}
<svg viewBox="0 0 600 300" fill="none" aria-hidden="true">
  {#if id === 'mohr-2d'}
    <path d="M60 160H540 M150 40V280" stroke="var(--fg-2)" stroke-width="2"/><circle cx="330" cy="160" r="110" stroke="var(--lp-accent)" stroke-width="3"/><path d="M408 82L252 238" stroke="var(--fg-2)" stroke-width="2"/><circle cx="408" cy="82" r="7" fill="var(--lp-accent)"/><circle cx="252" cy="238" r="7" fill="var(--lp-accent)"/><circle cx="440" cy="160" r="6" fill="var(--fg-2)"/><circle cx="220" cy="160" r="6" fill="var(--fg-2)"/>
  {:else}
    <path d="M40 170H560 M130 40V290" stroke="var(--fg-2)" stroke-width="2"/><circle cx="330" cy="170" r="130" stroke="var(--lp-accent)" stroke-width="3"/><circle cx="260" cy="170" r="60" stroke="var(--lp-accent)" stroke-width="2"/><circle cx="390" cy="170" r="70" stroke="var(--lp-accent)" stroke-width="2"/><path d="M372 64V170" stroke="var(--fg-2)" stroke-width="2" stroke-dasharray="6 5"/><circle cx="372" cy="64" r="7" fill="var(--lp-accent)"/>
  {/if}
</svg>
{:else if id === 'arch'}
<svg viewBox="0 0 600 300" fill="none" aria-hidden="true">
  <path d="M80 230Q300 -30 520 230" stroke="var(--fg-2)" stroke-width="8"/><path d="M80 230C150 60 250 70 300 100C370 140 460 190 520 230" stroke="var(--lp-accent)" stroke-width="3" stroke-dasharray="10 6"/>
  <path d="M80 230L64 256H96Z M520 230L504 256H536Z M50 256H110 M490 256H550" stroke="var(--fg-2)" stroke-width="2"/>
  <path d="M56 230H16 l10 -7 M16 230l10 7 M544 230H584 l-10 -7 M584 230l-10 7" stroke="var(--lp-accent)" stroke-width="3"/>
  {#each [90, 130, 170, 210, 250, 290] as x}<path d={`M${x} 24V54 m-6 -8 l6 8 l6 -8`} stroke="var(--fg-2)" stroke-width="2"/>{/each}
</svg>
{:else if id === 'rc-beam'}
<svg viewBox="0 0 600 300" fill="none" aria-hidden="true">
  <path d="M60 110H380V170H60Z" stroke="var(--fg-2)" stroke-width="3"/><path d="M66 161H374 M66 119H374" stroke="var(--lp-accent)" stroke-width="3"/>
  {#each [78, 102, 126, 160, 200, 240, 280, 314, 338, 362] as x}<path d={`M${x} 119V161`} stroke="var(--fg-2)" stroke-width="1.5"/>{/each}
  <path d="M60 170L45 195H75Z M380 170L365 195H395Z M35 203H85 M355 203H405" stroke="var(--fg-2)" stroke-width="2"/>
  {#each [76, 124, 172, 220, 268, 316, 364] as x}<path d={`M${x} 50V98 m-6 -8 l6 8 l6 -8`} stroke="var(--fg-2)" stroke-width="2"/>{/each}
  <path d="M460 60H550V230H460Z" stroke="var(--fg-2)" stroke-width="3"/><path d="M473 73H537V217H473Z" stroke="var(--fg-2)" stroke-width="2"/>
  {#each [[481, 209, 8], [505, 209, 8], [529, 209, 8], [480, 80, 5], [530, 80, 5]] as [x, y, r]}<circle cx={x} cy={y} {r} fill="var(--lp-accent)"/>{/each}
</svg>
{:else if id === 'rc-column'}
<svg viewBox="0 0 600 300" fill="none" aria-hidden="true">
  <path d="M70 30V260 M50 200H330" stroke="var(--fg-2)" stroke-width="2"/><path d="M70 50H140C230 80 270 130 280 180L270 205L70 255" stroke="var(--lp-accent)" stroke-width="3"/><circle cx="165" cy="130" r="9" stroke="var(--fg-2)" stroke-width="3"/>
  <path d="M400 70H550V220H400Z" stroke="var(--fg-2)" stroke-width="3"/><path d="M416 86H534V204H416Z" stroke="var(--fg-2)" stroke-width="2"/>
  {#each [[426, 96], [475, 96], [524, 96], [426, 145], [524, 145], [426, 194], [475, 194], [524, 194]] as [x, y]}<circle cx={x} cy={y} r="8" fill="var(--lp-accent)"/>{/each}
</svg>
{:else if id === 'portal-frame' || id === 'truss-2d' || BEAMS.includes(id)}
<svg viewBox="0 0 600 300" fill="none" aria-hidden="true">
  {#if id === 'portal-frame'}
    <path d="M100 250V80H500V250 M75 250H125 M475 250H525" stroke="var(--fg-2)" stroke-width="3"/><path d="M100 250Q100 160 145 80H545Q500 160 500 250 M20 80H85L70 70 M85 80L70 90" stroke="var(--lp-accent)" stroke-width="3"/>
  {:else if id === 'truss-2d'}
    <path d="M60 220H540L420 80H180L60 220 M180 80V220 M300 80V220 M420 80V220 M180 80L300 220L420 80" stroke="var(--lp-accent)" stroke-width="3"/>
  {:else}
  <path d="M70 160H530" stroke="var(--fg-2)" stroke-width="3" />
  {#if id !== 'cantilever-beam'}
    <path d="M70 160L55 185H85Z M530 160L515 185H545Z M510 193H550 M50 193H90" stroke="var(--fg-2)" stroke-width="2" />
  {:else}
    <path d="M70 125V195 M50 140L70 125 M50 155L70 140 M50 170L70 155 M50 185L70 170 M50 200L70 185" stroke="var(--fg-2)" stroke-width="2" />
  {/if}
  {#if id === 'continuous-beam'}<path d="M300 160L285 185H315Z" stroke="var(--fg-2)" stroke-width="2"/>{/if}
  {#if id === 'three-support-beam'}<path d="M350 160L335 185H365Z M322 205H282 l10 -7 M282 205l10 7 M378 205H418 l-10 -7 M418 205l-10 7" stroke="var(--lp-accent)" stroke-width="3"/>{/if}
  {#if id === 'column-buckling' || id === 'beam-natural-frequency'}
    <path d="M70 160Q300 20 530 160" stroke="var(--lp-accent)" stroke-width="3" />
    {#if id === 'column-buckling'}<path d="M575 160H540L550 150 M540 160L550 170" stroke="var(--lp-accent)" stroke-width="3" />{/if}
  {:else}
    {#each [110, 170, 230, 290, 350, 410, 470, 525] as x}
      <path d={`M${x} 75V145 m-6 -8 l6 8 l6 -8`} stroke="var(--fg-2)" stroke-width="2" />
    {/each}
    <path d={id === 'cantilever-beam' ? 'M70 160C230 160 390 220 530 245' : id === 'continuous-beam' ? 'M70 160C160 240 230 175 300 160C370 175 440 240 530 160' : id === 'three-support-beam' ? 'M70 160C190 250 290 175 350 160C400 165 470 205 530 160' : id === 'influence-line' ? 'M70 160L300 250L530 160' : 'M70 160Q300 280 530 160'} stroke="var(--lp-accent)" stroke-width="3" />
  {/if}
  {/if}
</svg>
{:else}
<svg viewBox="0 0 600 300" fill="none" aria-hidden="true">
  <path d="M60 240H540M300 40V260" stroke="var(--fg-2)" stroke-width="2"/>
  <circle cx="300" cy="150" r="90" stroke="var(--lp-accent)" stroke-width="3"/>
</svg>
{/if}
<style>svg { display: block; width: 100%; }</style>
