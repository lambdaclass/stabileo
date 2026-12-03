<script lang="ts">
  import { tPublic as t, tpPublic as tp, publicI18n } from '../../../lib/i18n/store.svelte';
  import { countryLabel, type CommunityCity, type CommunityCountry } from '../../../lib/community';
  import { VIEW, classOf, classes, countryPath, project, type World } from '../../../lib/world-map/equal-earth';

  let { countries, cities }: { countries: CommunityCountry[]; cities: CommunityCity[] } = $props();

  let world = $state<World | null>(null);
  let failed = $state(false);
  let hover = $state<{ label: string; count: number; x: number; y: number } | null>(null);
  let box = $state<HTMLDivElement>();

  $effect(() => {
    import('../../../lib/world-map/world-110m.json')
      .then((m) => (world = m.default as unknown as World))
      .catch(() => (failed = true));
  });

  const paths = $derived(world ? Object.entries(world).map(([code, c]) => ({ code, d: countryPath(c) })) : []);
  const counts = $derived(new Map(countries.map((c) => [c.country, c.count])));
  const edges = $derived(classes(Math.max(0, ...countries.map((c) => c.count))));
  const maxCity = $derived(Math.max(25, ...cities.map((c) => c.count)));
  const legend = $derived(
    edges.map((edge, i) => {
      const from = i === 0 ? 1 : edges[i - 1] + 1;
      return { i, label: from === edge ? `${edge}` : `${from}–${edge}` };
    }),
  );

  function shade(i: number): string {
    const pct = edges.length === 1 ? 70 : Math.round(30 + (65 * i) / (edges.length - 1));
    return `color-mix(in oklab, var(--lp-accent) ${pct}%, var(--cm-empty))`;
  }

  const fill = (code: string) => {
    const n = counts.get(code);
    return n ? shade(classOf(n, edges)) : 'var(--cm-empty)';
  };
  const radius = (count: number) => 1.6 + 5 * Math.sqrt(count / maxCity);
  const name = (code: string) => countryLabel(code, publicI18n.locale);

  function show(e: PointerEvent, label: string, count: number) {
    const rect = box?.getBoundingClientRect();
    if (rect) hover = { label, count, x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
</script>

<div class="cm" bind:this={box} data-testid="community-map">
  {#if failed}
    <p class="cm-note">{t('landing.mapUnavailable')}</p>
  {:else}
    <svg viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`} role="img" aria-label={t('landing.mapAria')} onpointerleave={() => (hover = null)}>
      <g class="cm-land">
        {#each paths as p (p.code)}
          {@const n = counts.get(p.code) ?? 0}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <path d={p.d} fill={fill(p.code)} class:has={n > 0} data-country={p.code} onpointermove={(e) => (n ? show(e, name(p.code), n) : (hover = null))} onpointerleave={() => (hover = null)} />
        {/each}
      </g>
      <g class="cm-cities">
        {#each cities as c (`${c.country}|${c.city}|${c.lat}|${c.lon}`)}
          {@const [x, y] = project(c.lon, c.lat)}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <circle cx={x} cy={y} r={radius(c.count)} onpointermove={(e) => show(e, [c.city, name(c.country)].filter(Boolean).join(', '), c.count)} onpointerleave={() => (hover = null)} />
        {/each}
      </g>
    </svg>
  {/if}

  {#if hover}
    <div class="cm-tip" style={`left:${hover.x}px;top:${hover.y}px`} role="status">
      <strong>{hover.label}</strong>
      <span>{tp('landing.mapTip', { count: hover.count })}</span>
    </div>
  {/if}

  {#if countries.length}
    <div class="cm-legend">
      <span class="cm-legend-title">{t('landing.mapLegend')}</span>
      {#each legend as l (l.i)}
        <span class="cm-key"><span class="cm-swatch" style={`background:${shade(l.i)}`}></span>{l.label}</span>
      {/each}
      {#if cities.length}<span class="cm-key"><span class="cm-dot"></span>{t('landing.mapCityDot')}</span>{/if}
    </div>
  {/if}
</div>

<style>
  .cm {
    --cm-empty: color-mix(in oklab, var(--fg) 9%, var(--card));
    position: relative;
  }
  svg { display: block; width: 100%; height: auto; }
  .cm-land path { stroke: var(--card); stroke-width: 0.35; stroke-linejoin: round; }
  .cm-land path.has:hover { stroke: var(--fg); stroke-width: 0.6; }
  .cm-cities circle {
    fill: color-mix(in oklab, var(--fg) 78%, transparent);
    stroke: var(--card);
    stroke-width: 0.5;
  }
  .cm-cities circle:hover { fill: var(--fg); }
  .cm-tip {
    position: absolute;
    z-index: 2;
    transform: translate(12px, -50%);
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 10px;
    background: var(--card);
    border: 1px solid var(--hair);
    color: var(--fg);
    font-size: 0.8rem;
    pointer-events: none;
    white-space: nowrap;
  }
  .cm-tip span { color: var(--fg-2); font-variant-numeric: tabular-nums; }
  .cm-legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 14px;
    margin-top: 12px;
    font-family: var(--lp-mono);
    font-size: 0.72rem;
    color: var(--fg-2);
  }
  .cm-legend-title { color: var(--fg); }
  .cm-key { display: inline-flex; align-items: center; gap: 6px; }
  .cm-swatch { width: 14px; height: 10px; }
  .cm-dot { width: 8px; height: 8px; border-radius: 50%; background: color-mix(in oklab, var(--fg) 78%, transparent); }
  .cm-note { margin: 0; padding: 3rem 0; text-align: center; color: var(--fg-2); }
</style>
