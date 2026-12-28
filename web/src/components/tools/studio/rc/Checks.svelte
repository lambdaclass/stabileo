<script lang="ts">
  import { percent } from '../kit/units';
  import { tc } from '../kit/i18n';
  import type { Check } from './checks';

  let { checks }: { checks: readonly Check[] } = $props();
  const measured = (c: Check) => c.ratio > 0.005 && Number.isFinite(c.ratio);
</script>

<ul class="checks" data-testid="rc-checks">
  {#each checks as c (c.topic)}
    <li class:bad={!c.ok} data-topic={c.topic} data-ok={c.ok}>
      <span class="mark" aria-hidden="true">{c.ok ? '✓' : '✕'}</span>
      <span class="what">{tc(`topic.${c.topic}`)}</span>
      {#if measured(c)}<span class="bar" aria-hidden="true"><i style:width="{Math.min(100, 100 * c.ratio)}%"></i></span><span class="use">{c.ratio < 10 ? percent(c.ratio) : '> 999 %'}</span>{/if}
    </li>
  {/each}
</ul>

<style>
  .checks { list-style: none; margin: 0; padding: .6rem .8rem; display: grid; grid-template-columns: repeat(auto-fit, minmax(15rem, 1fr)); gap: .3rem 1.5rem; border-top: 1px solid var(--hair); font-size: .875rem; }
  li { display: grid; grid-template-columns: 1rem minmax(0, 1fr) 4.5rem 3.6rem; align-items: center; gap: .4rem; min-height: 1.6rem; color: var(--fg); }
  .mark { color: var(--st-ok); font-weight: 700; }
  .bar { height: 5px; border-radius: 3px; background: var(--track); overflow: hidden; }
  .bar i { display: block; height: 100%; background: var(--st-ok); }
  .use { font: .8125rem var(--lp-mono); text-align: right; white-space: nowrap; color: var(--fg-2); }
  .bad .mark, .bad .use { color: var(--st-danger); }
  .bad .bar i { background: var(--st-danger); }
</style>
