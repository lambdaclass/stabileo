<script lang="ts">
  /**
   * The paper's numbers next to Stabileo's and their difference, one row per check of the
   * experiment's published_comparison.json. Rows are the evidence CI checked, never retyped.
   */
  import { comparisonDifference, comparisonShape, comparisonPasses, withinComparisonLimit, metricKind, type PublishedRow } from './context';
  import { comparisonStrings } from './comparison-strings';
  import { num } from './format';
  import Sci from './Sci.svelte';

  let { rows, names = {} }: { rows: PublishedRow[]; names?: Record<string, string> } = $props();
  const s = $derived(comparisonStrings());
  const relative = (r: PublishedRow) => metricKind(r) === 'relative';
  const plain = (v: number) => v === 0 || (Math.abs(v) >= 1e-3 && Math.abs(v) < 1e6);

  /** Values stay on one line; only a table wider than its column puts each unit under its number. */
  function fit(node: HTMLElement) {
    const check = () => {
      node.classList.remove('rs-compare-wrap');
      if (node.scrollWidth > node.clientWidth + 1) node.classList.add('rs-compare-wrap');
    };
    const resize = new ResizeObserver(check);
    resize.observe(node);
    check();
    return { destroy: () => resize.disconnect() };
  }
</script>

{#snippet value(v: number, unit: string)}
  {#if plain(v)}<span class="n">{num(v, { sig: 6 })}{#if unit}&#8239;<span class="u">{unit}</span>{/if}</span>{:else}<Sci value={v} sig={4} {unit} />{/if}
{/snippet}

{#snippet gap(v: number, r: PublishedRow)}
  {#if relative(r)}
    {#if plain(v * 100)}<span class="n">{num(v * 100, { sig: 3 })}&#8239;%</span>{:else}<Sci value={v * 100} unit="%" />{/if}
  {:else if plain(v)}<span class="n">{num(v, { sig: 2 })}{#if r.unit}&#8239;<span class="u">{r.unit}</span>{/if}</span>{:else}<Sci value={v} unit={r.unit ?? ''} />{/if}
{/snippet}

<div class="rs-compare" use:fit>
  <table>
    <caption>{s.caption}</caption>
    <thead>
      <tr><th scope="col">{s.quantity}</th><th scope="col">{s.paper}</th><th scope="col">{s.ours}</th><th scope="col">{s.difference}</th><th scope="col">{s.tolerance}</th></tr>
    </thead>
    <tbody>
      {#each rows as r, i (r.id ?? r.name)}
        {@const shape = comparisonShape(r)}
        {@const passed = comparisonPasses(r)}
        {@const difference = comparisonDifference(r)}
        <tr>
          <th scope="row">{names[r.id ?? r.name] ?? r.name}{#if i === 0 || rows[i - 1].source !== r.source}<span class="src" lang="en">{r.source}</span>{/if}</th>
          {#if shape === 'curve'}
            <td colspan="2" class="curve">{(metricKind(r) === 'errorBar' ? s.errorBar : s.curve).replace('{n}', num(r.points!))}{#if !r.samples} · {s.recorded}{/if}</td>
          {:else}
            <td>{#if Number.isFinite(r.reference)}{@render value(r.reference!, r.unit ?? '')}{:else}{s.unavailable}{/if}</td>
            <td>{#if Number.isFinite(r.computed)}{@render value(r.computed!, r.unit ?? '')}{:else}{s.unavailable}{/if}</td>
          {/if}
          <td>{#if Number.isFinite(difference)}{@render gap(difference, r)}{:else}{s.unavailable}{/if}</td>
          <td><span class={passed ? 'ok' : 'bad'} aria-label={passed ? s.within : Number.isFinite(difference) && !withinComparisonLimit(r, difference) ? s.outside : s.unavailable}>{passed ? '✓' : '✗'}</span>&#8239;{@render gap(r.tolerance, r)}</td>
        </tr>
      {/each}
    </tbody>
  </table>
</div>

<style>
  .rs-compare {
    overflow-x: auto;
    margin: var(--rs-space-3, 0.75rem) 0 var(--rs-space-5, 1.5rem);
  }
  table {
    border-collapse: collapse;
    width: 100%;
    font: var(--rs-small) / 1.4 var(--st-sans);
  }
  caption {
    text-align: left;
    color: var(--fg-2);
    padding-bottom: 0.35rem;
  }
  th,
  td {
    border-bottom: 1px solid var(--hair);
    padding: 0.35rem 0.5rem;
    vertical-align: top;
    text-align: right;
    white-space: nowrap;
  }
  .rs-compare:global(.rs-compare-wrap) .u {
    display: block;
  }
  th[scope='row'],
  thead th:first-child {
    text-align: left;
    white-space: normal;
    min-width: 9rem;
  }
  thead th {
    color: var(--fg-2);
    font-weight: 500;
  }
  .src {
    display: block;
    color: var(--fg-2);
    font-size: 0.85em;
    font-weight: 400;
  }
  .curve {
    text-align: center;
    color: var(--fg-2);
    white-space: normal;
  }
  .n {
    font-variant-numeric: tabular-nums;
  }
  .ok {
    color: var(--st-ok);
  }
  .bad {
    color: var(--st-red, #c0392b);
  }
</style>
