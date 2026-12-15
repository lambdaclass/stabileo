<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { REGIONS, dossierUrl, leanUrl, type Region, type RegionFilter } from './data';
  import { HUB_STRINGS } from './hub-copy';
  import { MAP_COUNTRIES, REGION_DOSSIERS } from './hub';
  import { AUDIT_STRINGS, auditLocale } from './i18n';
  import { DEEP_REGIONS, EQUATOR_Y, LAND, MAP_H, MAP_W, WATER, graticule, project } from './world';

  let { region = $bindable<RegionFilter>('all') }: { region?: RegionFilter } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const h = $derived(HUB_STRINGS[locale]);
  const a = $derived(AUDIT_STRINGS[locale]);
  const callout = $derived(region === 'all' ? null : { id: region, copy: h.map.regions[region], data: REGION_DOSSIERS[region] });
  const markers = MAP_COUNTRIES.map((c) => {
    const [cx, cy] = project(c.lon, c.lat);
    return { ...c, cx, cy };
  });
  const grid = graticule();
  const deepRegions = Object.entries(DEEP_REGIONS) as [Region, string][];
</script>

<div class="wm" data-region={region}>
  <figure class="wm-figure">
    <svg class="wm-svg" viewBox="0 0 {MAP_W} {MAP_H}" aria-hidden="true" data-testid="wm-svg">
      <defs>
        <mask id="wm-water">
          <rect width={MAP_W} height={MAP_H} fill="white" />
          <path d={WATER} fill="black" />
        </mask>
      </defs>
      <path class="wm-grid" d={grid} />
      <line class="wm-equator" x1="0" x2={MAP_W} y1={EQUATOR_Y} y2={EQUATOR_Y} />
      <path class="wm-land" d={LAND} mask="url(#wm-water)" />
      {#each deepRegions as [id, d] (id)}
        <path
          class="wm-deep"
          class:wm-on={region === id}
          class:wm-off={region !== 'all' && region !== id}
          {d}
          mask="url(#wm-water)"
          data-map-region={id}
        />
      {/each}
      {#each markers as m (m.id)}
        <g
          class="wm-marker wm-m-{m.state}"
          class:wm-off={region !== 'all' && region !== m.region}
          data-country={m.id}
          data-state={m.state}
        >
          {#if m.queued}<circle class="wm-ring" cx={m.cx} cy={m.cy} r="10" />{/if}
          <circle class="wm-dot" cx={m.cx} cy={m.cy} r={m.state === 'deep' ? 6.5 : m.state === 'queued' ? 0 : 4.5} />
        </g>
      {/each}
    </svg>
    <ul class="wm-legend">
      <li><svg viewBox="0 0 24 24" aria-hidden="true"><circle class="wm-key-deep" cx="12" cy="12" r="6.5" /></svg>{h.map.legend.deep}</li>
      <li><svg viewBox="0 0 24 24" aria-hidden="true"><circle class="wm-key-mapped" cx="12" cy="12" r="4.5" /></svg>{h.map.legend.mapped}</li>
      <li><svg viewBox="0 0 24 24" aria-hidden="true"><circle class="wm-key-queued" cx="12" cy="12" r="9" /></svg>{h.map.legend.queued}</li>
    </ul>
  </figure>

  <div class="wm-regions" role="group" aria-label={h.map.choose}>
    <button type="button" class="wm-region" aria-pressed={region === 'all'} data-region-button="all" onclick={() => (region = 'all')}>{a.audit.all}</button>
    {#each REGIONS as id (id)}
      <button type="button" class="wm-region" aria-pressed={region === id} data-region-button={id} onclick={() => (region = id)}>{a.audit.regions[id]}</button>
    {/each}
  </div>

  {#if callout}
    <section class="wm-callout" aria-live="polite" data-callout={callout.id}>
      <h3>{callout.copy.title}</h3>
      <div class="wm-cols">
        <div>
          <h4>{h.map.lineage}</h4>
          <p>{callout.copy.lineage}</p>
          <h4>{h.map.audited}</h4>
          <ul class="wm-audited">
            {#each callout.copy.audited as item (item)}<li>{item}</li>{/each}
          </ul>
        </div>
        <div>
          <h4>{h.map.numbers}</h4>
          <dl class="wm-numbers">
            {#each callout.copy.numbers as number (number.label)}
              <div><dt>{number.label}</dt><dd>{number.value}</dd></div>
            {/each}
          </dl>
        </div>
      </div>
      <h4>{h.map.theorems}</h4>
      <ul class="wm-links">
        {#each callout.data.theorems as theorem (theorem.name)}
          <li><a href={leanUrl(theorem)} rel="noreferrer" target="_blank" lang="en" data-kind="lean"><code>{theorem.name}</code> ↗</a></li>
        {/each}
      </ul>
      <h4>{h.map.dossiers}</h4>
      {#if callout.data.dossiers.length}
        <ul class="wm-links">
          {#each callout.data.dossiers as id (id)}
            <li><a href={dossierUrl(id)} rel="noreferrer" target="_blank" data-kind="dossier">{a.reproduce.names[id]} ↗</a></li>
          {/each}
        </ul>
      {:else}
        <p class="wm-none">{h.map.noDossier}</p>
      {/if}
    </section>
  {:else}
    <p class="wm-hint">{h.map.choose}</p>
  {/if}
</div>

<style>
  .wm {
    display: grid;
    gap: 1rem;
    min-width: 0;
  }
  .wm-figure {
    margin: 0;
    min-width: 0;
  }
  .wm-svg {
    display: block;
    width: 100%;
    height: auto;
  }
  .wm-grid,
  .wm-equator {
    fill: none;
    stroke: var(--card-hair);
    stroke-width: 1;
  }
  .wm-equator {
    stroke-dasharray: 4 6;
  }
  .wm-land {
    fill: var(--card-hair);
    stroke: var(--card-hair);
    stroke-width: 0.8;
  }
  .wm-deep {
    fill: var(--lp-accent);
    fill-opacity: 0.32;
    stroke: var(--lp-accent);
    stroke-width: 1;
    transition: fill-opacity 160ms ease;
  }
  .wm-deep.wm-on {
    fill-opacity: 0.55;
  }
  .wm-marker {
    transition: opacity 160ms ease;
  }
  .wm-off {
    opacity: 0.35;
  }
  .wm-deep.wm-off {
    opacity: 0.5;
  }
  .wm-dot {
    stroke: var(--st-surface);
    stroke-width: 1.5;
  }
  .wm-m-deep .wm-dot {
    fill: var(--lp-accent);
  }
  .wm-m-mapped .wm-dot {
    fill: var(--fg-2);
  }
  .wm-ring {
    fill: none;
    stroke: var(--fg);
    stroke-width: 1.5;
    stroke-dasharray: 3 2.5;
  }
  .wm-legend {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem 1.25rem;
    margin: 0.6rem 0 0;
    padding: 0;
    list-style: none;
    color: var(--fg-2);
    font-size: 0.85rem;
  }
  .wm-legend li {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .wm-legend svg {
    flex: none;
    width: 1.25rem;
    height: 1.25rem;
  }
  .wm-key-deep {
    fill: var(--lp-accent);
  }
  .wm-key-mapped {
    fill: var(--fg-2);
  }
  .wm-key-queued {
    fill: none;
    stroke: var(--fg);
    stroke-width: 1.5;
    stroke-dasharray: 3 2.5;
  }
  .wm-regions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .wm-region {
    min-height: 44px;
    min-width: 44px;
    padding: 0.4rem 0.85rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: transparent;
    color: var(--fg);
    font: 500 0.88rem/1.3 var(--lp-sans);
    text-align: start;
    cursor: pointer;
  }
  .wm-region[aria-pressed='true'] {
    border-color: var(--lp-accent);
    color: var(--accent-text);
    font-weight: 600;
  }
  .wm-region:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .wm-callout {
    min-width: 0;
    padding-left: 1rem;
    border-left: 3px solid var(--lp-accent);
  }
  .wm-callout h3 {
    margin: 0 0 0.2rem;
    font-family: var(--lp-display);
    font-size: 1.3rem;
    color: var(--fg);
  }
  .wm-callout h4 {
    margin: 1rem 0 0.35rem;
    color: var(--fg-2);
    font: 600 0.78rem var(--lp-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .wm-callout p {
    margin: 0;
    max-width: 44rem;
    line-height: 1.55;
  }
  .wm-none,
  .wm-hint {
    color: var(--fg-2);
    font-size: 0.88rem;
  }
  .wm-hint {
    margin: 0;
  }
  .wm-cols {
    display: grid;
    gap: 0 2rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 19rem), 1fr));
  }
  .wm-audited {
    margin: 0;
    padding-left: 1.1rem;
    font: 0.86rem/1.6 var(--lp-mono);
    overflow-wrap: anywhere;
  }
  .wm-numbers {
    display: grid;
    gap: 0.6rem;
    margin: 0;
  }
  .wm-numbers div {
    display: flex;
    flex-direction: column-reverse;
    gap: 0.1rem;
  }
  .wm-numbers dd {
    margin: 0;
    color: var(--fg);
    font: 600 1.3rem/1.15 var(--lp-display);
    font-variant-numeric: tabular-nums;
  }
  .wm-numbers dt {
    color: var(--fg-2);
    font-size: 0.86rem;
    line-height: 1.4;
  }
  .wm-links {
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .wm-links a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    min-width: 44px;
    max-width: 100%;
    color: var(--fg);
    overflow-wrap: anywhere;
  }
  .wm-links code {
    font: 0.8rem/1.4 var(--lp-mono);
    overflow-wrap: anywhere;
  }
</style>
