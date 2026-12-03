<script lang="ts">
  import { onMount } from 'svelte';
  import { t, tp } from '../../lib/i18n';
  import type { CityCount } from '../../lib/api/admin';
  import { countryName } from '../format';
  import { VIEW, classOf, classes, countryPath, project, type World } from '../../lib/world-map/equal-earth';

  let { countries, cities }: { countries: { country: string; count: number }[]; cities: CityCount[] } = $props();

  let world = $state<World | null>(null);
  let failed = $state(false);
  let hover = $state<{ label: string; count: number; x: number; y: number } | null>(null);
  let box: HTMLDivElement | undefined = $state();

  onMount(() => {
    import('../../lib/world-map/world-110m.json')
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
    const pct = edges.length === 1 ? 60 : Math.round(32 + (58 * i) / (edges.length - 1));
    return `color-mix(in oklab, var(--st-accent) ${pct}%, var(--st-surface-2))`;
  }

  function fill(code: string): string {
    const n = counts.get(code);
    return n ? shade(classOf(n, edges)) : 'var(--st-surface-3)';
  }

  function radius(count: number): number {
    return 1.4 + 5.5 * Math.sqrt(count / maxCity);
  }

  function show(e: PointerEvent, label: string, count: number) {
    const rect = box?.getBoundingClientRect();
    if (!rect) return;
    hover = { label, count, x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  const cityLabel = (c: CityCount) => [c.city, countryName(c.country)].filter(Boolean).join(', ');
</script>

<div class="wm" bind:this={box} data-testid="admin-world-map">
  {#if failed}
    <p class="wm-note">{t('admin.map.drawFailed')}</p>
  {:else}
    <svg
      viewBox={`${VIEW.x} ${VIEW.y} ${VIEW.width} ${VIEW.height}`}
      role="img"
      aria-label={t('admin.map.aria')}
      onpointerleave={() => (hover = null)}
    >
      <g class="wm-land">
        {#each paths as p (p.code)}
          {@const n = counts.get(p.code) ?? 0}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <path
            d={p.d}
            fill={fill(p.code)}
            class:has={n > 0}
            data-country={p.code}
            onpointermove={(e) => show(e, countryName(p.code), n)}
          />
        {/each}
      </g>
      <g class="wm-cities">
        {#each cities as c (`${c.country}|${c.city}|${c.lat}|${c.lon}`)}
          {@const [x, y] = project(c.lon, c.lat)}
          <!-- svelte-ignore a11y_no_static_element_interactions -->
          <circle cx={x} cy={y} r={radius(c.count)} onpointermove={(e) => show(e, cityLabel(c), c.count)} data-city={c.city ?? ''} />
        {/each}
      </g>
    </svg>
    {#if !world}<p class="wm-note wm-loading">{t('admin.loading')}</p>{/if}
  {/if}

  {#if hover}
    <div class="wm-tip" style={`left:${hover.x}px;top:${hover.y}px`} role="status">
      <strong>{hover.label}</strong>
      <span>{tp('admin.map.accounts', { count: hover.count })}</span>
    </div>
  {/if}

  {#if countries.length}
    <div class="wm-legend" aria-label={t('admin.map.legend')}>
      <span class="wm-legend-title">{t('admin.map.legend')}</span>
      {#each legend as l (l.i)}
        <span class="wm-key"><span class="wm-swatch" style={`background:${shade(l.i)}`}></span>{l.label}</span>
      {/each}
      {#if cities.length}
        <span class="wm-key"><span class="wm-dot"></span>{t('admin.map.cityDot')}</span>
      {/if}
    </div>
  {/if}
</div>

<style>
  .wm { position: relative; }
  svg { display: block; width: 100%; height: auto; }

  .wm-land path {
    stroke: var(--st-surface);
    stroke-width: 0.35;
    stroke-linejoin: round;
  }

  .wm-land path.has:hover { stroke: var(--st-text); stroke-width: 0.6; }

  .wm-cities circle {
    fill: color-mix(in oklab, var(--st-text) 72%, transparent);
    stroke: var(--st-surface);
    stroke-width: 0.5;
  }

  .wm-cities circle:hover { fill: var(--st-text); }

  .wm-tip {
    position: absolute;
    z-index: 2;
    transform: translate(12px, -50%);
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 9px;
    background: var(--st-surface);
    border: 1px solid var(--st-hair-strong);
    border-radius: var(--st-radius);
    box-shadow: 0 4px 14px rgb(0 0 0 / 0.18);
    color: var(--st-text);
    font-size: 0.74rem;
    pointer-events: none;
    white-space: nowrap;
  }

  .wm-tip span { color: var(--st-text-2); font-variant-numeric: tabular-nums; }

  .wm-legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 12px;
    margin-top: 8px;
    font-size: 0.7rem;
    color: var(--st-text-2);
    font-variant-numeric: tabular-nums;
  }

  .wm-legend-title { font-weight: 600; color: var(--st-text); }
  .wm-key { display: inline-flex; align-items: center; gap: 5px; }
  .wm-swatch { width: 14px; height: 10px; border-radius: 2px; }

  .wm-dot {
    width: 8px;
    height: 8px;
    border-radius: 50%;
    background: color-mix(in oklab, var(--st-text) 72%, transparent);
  }

  .wm-note { margin: 0; padding: 24px 0; text-align: center; font-size: 0.78rem; color: var(--st-text-2); }
  .wm-loading { position: absolute; inset: 0; display: grid; place-items: center; }
</style>
