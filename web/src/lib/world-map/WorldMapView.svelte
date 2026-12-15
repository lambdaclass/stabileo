<script lang="ts" module>
  export interface MapText {
    aria: string;
    legend: string;
    cities: string;
    zoomIn: string;
    zoomOut: string;
    zoomReset: string;
    zoomHint: string;
    failed: string;
    loading: string;
    tip: (count: number) => string;
    country: (code: string) => string;
  }
  export interface MapCity { country: string; city: string | null; lat: number; lon: number; count: number }
  export interface MapPaint {
    fill: (code: string) => string | null;
    tip: (code: string) => string[];
    legend: { label: string; color: string }[];
  }
</script>

<script lang="ts">
  import { VIEW, classOf, classes, countryPath, project, type World } from './equal-earth';
  import { FULL, MAX_ZOOM, cityRadius, pan, zoomAt, zoomOf, type MapView } from './view';

  let {
    countries,
    cities,
    text,
    testid,
    storageKey,
    paint,
  }: { countries: { country: string; count: number }[]; cities: MapCity[]; text: MapText; testid: string; storageKey: string; paint?: MapPaint } = $props();

  let world = $state<World | null>(null);
  let failed = $state(false);
  let hover = $state<{ label: string; lines: string[]; x: number; y: number } | null>(null);
  let box = $state<HTMLDivElement>();
  let svg = $state<SVGSVGElement>();
  let width = $state(0);
  let view = $state<MapView>(FULL);
  let showCities = $state(readCities());
  let hint = $state(false);
  let hintTimer: ReturnType<typeof setTimeout> | undefined;
  const pointers = new Map<number, { x: number; y: number }>();

  function readCities(): boolean {
    try {
      return localStorage.getItem(storageKey) !== 'off';
    } catch {
      return true;
    }
  }

  function setCities(on: boolean) {
    showCities = on;
    hover = null;
    try {
      localStorage.setItem(storageKey, on ? 'on' : 'off');
    } catch {
      return;
    }
  }

  $effect(() => {
    import('./world-110m.json')
      .then((m) => (world = m.default as unknown as World))
      .catch(() => (failed = true));
  });

  const paths = $derived(world ? Object.entries(world).map(([code, c]) => ({ code, d: countryPath(c) })) : []);
  const counts = $derived(new Map(countries.map((c) => [c.country, c.count])));
  const edges = $derived(classes(Math.max(0, ...countries.map((c) => c.count))));
  const legend = $derived(
    edges.map((edge, i) => {
      const from = i === 0 ? 1 : edges[i - 1] + 1;
      return { i, label: from === edge ? `${edge}` : `${from}–${edge}` };
    }),
  );
  const zoom = $derived(zoomOf(view));
  const drawn = $derived(width || 900);
  const unitsPerPx = $derived(view.w / drawn);
  const largest = $derived(Math.max(0, ...cities.map((c) => c.count)));
  const dots = $derived(
    [...cities]
      .sort((a, b) => b.count - a.count)
      .map((c) => {
        const [x, y] = project(c.lon, c.lat);
        return { c, x, y, r: cityRadius(c.count, largest, cities.length, drawn, zoom) * unitsPerPx };
      }),
  );

  function shade(i: number): string {
    const pct = edges.length === 1 ? 65 : Math.round(30 + (62 * i) / (edges.length - 1));
    return `color-mix(in oklab, var(--wm-accent) ${pct}%, var(--wm-low))`;
  }

  const painted = (code: string) => (paint ? paint.fill(code) : null);

  const fill = (code: string) => {
    if (paint) return painted(code) ?? 'var(--wm-empty)';
    const n = counts.get(code);
    return n ? shade(classOf(n, edges)) : 'var(--wm-empty)';
  };

  function show(e: PointerEvent, label: string, lines: string[]) {
    if (pointers.size) return;
    const rect = box?.getBoundingClientRect();
    if (rect) hover = { label, lines, x: e.clientX - rect.left, y: e.clientY - rect.top };
  }

  function showCountry(e: PointerEvent, code: string) {
    if (paint) {
      if (painted(code)) show(e, text.country(code), paint.tip(code));
      else hover = null;
      return;
    }
    const n = counts.get(code) ?? 0;
    if (n) show(e, text.country(code), [text.tip(n)]);
    else hover = null;
  }

  function fractionAt(clientX: number, clientY: number): [number, number] {
    const rect = svg?.getBoundingClientRect();
    if (!rect || !rect.width || !rect.height) return [0.5, 0.5];
    return [(clientX - rect.left) / rect.width, (clientY - rect.top) / rect.height];
  }

  function zoomBy(factor: number, clientX?: number, clientY?: number) {
    const [fx, fy] = clientX === undefined || clientY === undefined ? [0.5, 0.5] : fractionAt(clientX, clientY);
    view = zoomAt(view, factor, fx, fy);
    hover = null;
  }

  function flashHint() {
    hint = true;
    clearTimeout(hintTimer);
    hintTimer = setTimeout(() => (hint = false), 1400);
  }

  $effect(() => {
    const el = svg;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) {
        flashHint();
        return;
      }
      e.preventDefault();
      hint = false;
      zoomBy(Math.exp(-e.deltaY * 0.01), e.clientX, e.clientY);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      el.removeEventListener('wheel', onWheel);
      clearTimeout(hintTimer);
    };
  });

  function spread(): { x: number; y: number; d: number } {
    const [a, b] = [...pointers.values()];
    return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, d: Math.hypot(a.x - b.x, a.y - b.y) };
  }

  let pinch: { x: number; y: number; d: number } | null = null;

  function down(e: PointerEvent) {
    if (e.pointerType === 'mouse' && (e.button !== 0 || zoom <= 1)) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 1 && zoom <= 1) return;
    svg?.setPointerCapture(e.pointerId);
    hover = null;
    pinch = pointers.size === 2 ? spread() : null;
  }

  function move(e: PointerEvent) {
    const last = pointers.get(e.pointerId);
    if (!last) return;
    pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pointers.size === 2 && pinch) {
      const now = spread();
      if (pinch.d > 0) zoomBy(now.d / pinch.d, now.x, now.y);
      view = pan(view, now.x - pinch.x, now.y - pinch.y, drawn);
      pinch = now;
    } else if (pointers.size === 1 && zoom > 1) {
      view = pan(view, e.clientX - last.x, e.clientY - last.y, drawn);
    }
  }

  function up(e: PointerEvent) {
    pointers.delete(e.pointerId);
    pinch = pointers.size === 2 ? spread() : null;
  }
</script>

<div class="wm" bind:this={box} bind:clientWidth={width} data-testid={testid}>
  {#if failed}
    <p class="wm-note">{text.failed}</p>
  {:else}
    <div class="wm-stage" class:zoomed={zoom > 1}>
      <svg
        bind:this={svg}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        role="img"
        aria-label={text.aria}
        onpointerleave={() => (hover = null)}
        onpointerdown={down}
        onpointermove={move}
        onpointerup={up}
        onpointercancel={up}
        ondblclick={(e) => zoomBy(2, e.clientX, e.clientY)}
      >
        <rect class="wm-sea" x={VIEW.x} y={VIEW.y} width={VIEW.width} height={VIEW.height} />
        <g class="wm-land">
          {#each paths as p (p.code)}
            <!-- svelte-ignore a11y_no_static_element_interactions -->
            <path
              d={p.d}
              fill={fill(p.code)}
              class:has={paint ? painted(p.code) !== null : (counts.get(p.code) ?? 0) > 0}
              data-country={p.code}
              onpointermove={(e) => showCountry(e, p.code)}
              onpointerleave={() => (hover = null)}
            />
          {/each}
        </g>
        {#if showCities}
          <g class="wm-cities">
            {#each dots as d (`${d.c.country}|${d.c.city}|${d.c.lat}|${d.c.lon}`)}
              <!-- svelte-ignore a11y_no_static_element_interactions -->
              <circle
                cx={d.x}
                cy={d.y}
                r={d.r}
                data-city={d.c.city ?? ''}
                onpointermove={(e) => show(e, [d.c.city, text.country(d.c.country)].filter(Boolean).join(', '), [text.tip(d.c.count)])}
                onpointerleave={() => (hover = null)}
              />
            {/each}
          </g>
        {/if}
      </svg>

      {#if world}
        <div class="wm-zoom">
          <button type="button" onclick={() => zoomBy(2)} disabled={zoom >= MAX_ZOOM - 1e-6} aria-label={text.zoomIn} title={text.zoomIn}>+</button>
          <button type="button" onclick={() => zoomBy(0.5)} disabled={zoom <= 1 + 1e-6} aria-label={text.zoomOut} title={text.zoomOut}>−</button>
          {#if zoom > 1 + 1e-6}
            <button type="button" class="wm-reset" onclick={() => ((view = FULL), (hover = null))} aria-label={text.zoomReset} title={text.zoomReset}>⤢</button>
          {/if}
        </div>
      {:else}
        <p class="wm-note wm-loading">{text.loading}</p>
      {/if}

      {#if hint}<p class="wm-hint" role="status">{text.zoomHint}</p>{/if}
    </div>
  {/if}

  {#if hover}
    <div class="wm-tip" class:wm-tip--wrap={!!paint} style={`left:${hover.x}px;top:${hover.y}px`} role="status">
      <strong>{hover.label}</strong>
      {#each hover.lines as line}<span>{line}</span>{/each}
    </div>
  {/if}

  {#if paint}
    <div class="wm-legend">
      {#each paint.legend as l (l.label)}
        <span class="wm-key"><span class="wm-swatch" style={`background:${l.color}`}></span>{l.label}</span>
      {/each}
    </div>
  {:else if countries.length}
    <div class="wm-legend">
      <span class="wm-legend-title">{text.legend}</span>
      {#each legend as l (l.i)}
        <span class="wm-key"><span class="wm-swatch" style={`background:${shade(l.i)}`}></span>{l.label}</span>
      {/each}
      {#if cities.length}
        <label class="wm-key wm-toggle">
          <input type="checkbox" checked={showCities} onchange={(e) => setCities(e.currentTarget.checked)} data-testid={`${testid}-cities`} />
          <span class="wm-dot"></span>{text.cities}
        </label>
      {/if}
    </div>
  {/if}
</div>

<style>
  .wm { position: relative; }
  .wm-stage { position: relative; overflow: hidden; border-radius: var(--wm-radius, 0); }
  svg { display: block; width: 100%; height: auto; touch-action: pan-y; user-select: none; }
  .zoomed svg { touch-action: none; cursor: grab; }
  .zoomed svg:active { cursor: grabbing; }
  .wm-sea { fill: transparent; }

  .wm-land path {
    stroke: var(--wm-bg);
    stroke-width: 0.6px;
    stroke-linejoin: round;
    vector-effect: non-scaling-stroke;
  }
  .wm-land path.has:hover { stroke: var(--wm-fg); stroke-width: 1.2px; }

  .wm-cities circle {
    fill: color-mix(in oklab, var(--wm-fg) 70%, transparent);
    stroke: var(--wm-bg);
    stroke-width: 0.75px;
    vector-effect: non-scaling-stroke;
  }
  .wm-cities circle:hover { fill: var(--wm-fg); }

  .wm-zoom {
    position: absolute;
    top: 8px;
    right: 8px;
    display: flex;
    flex-direction: column;
    gap: 4px;
  }
  .wm-zoom button {
    width: 28px;
    height: 28px;
    display: grid;
    place-items: center;
    padding: 0;
    border: 1px solid var(--wm-hair);
    border-radius: var(--wm-radius, 0);
    background: var(--wm-bg);
    color: var(--wm-fg);
    font: inherit;
    font-size: 1rem;
    line-height: 1;
    cursor: pointer;
  }
  .wm-zoom button:hover:not(:disabled) { border-color: var(--wm-fg-2); }
  .wm-zoom button:disabled { opacity: 0.4; cursor: default; }
  .wm-zoom button:focus-visible { outline: 2px solid var(--wm-accent); outline-offset: 1px; }

  .wm-hint {
    position: absolute;
    left: 50%;
    bottom: 10px;
    transform: translateX(-50%);
    margin: 0;
    padding: 5px 10px;
    background: var(--wm-bg);
    border: 1px solid var(--wm-hair);
    border-radius: var(--wm-radius, 0);
    color: var(--wm-fg);
    font-size: 0.75rem;
    pointer-events: none;
    white-space: nowrap;
  }

  .wm-tip {
    position: absolute;
    z-index: 2;
    transform: translate(12px, -50%);
    display: flex;
    flex-direction: column;
    gap: 2px;
    padding: 6px 9px;
    background: var(--wm-bg);
    border: 1px solid var(--wm-hair);
    border-radius: var(--wm-radius, 0);
    color: var(--wm-fg);
    font-size: 0.78rem;
    pointer-events: none;
    white-space: nowrap;
  }
  .wm-tip span { color: var(--wm-fg-2); font-variant-numeric: tabular-nums; }
  .wm-tip--wrap { white-space: normal; width: max-content; max-width: min(18rem, 70vw); }

  .wm-legend {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 6px 14px;
    margin-top: 10px;
    font-family: var(--wm-legend-font, inherit);
    font-size: 0.72rem;
    color: var(--wm-fg-2);
    font-variant-numeric: tabular-nums;
  }
  .wm-legend-title { font-weight: 600; color: var(--wm-fg); }
  .wm-key { display: inline-flex; align-items: center; gap: 6px; }
  .wm-swatch { width: 14px; height: 10px; border-radius: 2px; }
  .wm-dot { width: 8px; height: 8px; border-radius: 50%; background: color-mix(in oklab, var(--wm-fg) 70%, transparent); }
  .wm-toggle { cursor: pointer; }
  .wm-toggle input { margin: 0; accent-color: var(--wm-accent); cursor: pointer; }
  .wm-toggle:has(input:not(:checked)) { opacity: 0.6; }

  .wm-note { margin: 0; padding: 3rem 0; text-align: center; font-size: 0.8rem; color: var(--wm-fg-2); }
  .wm-loading { position: absolute; inset: 0; display: grid; place-items: center; padding: 0; }
</style>
