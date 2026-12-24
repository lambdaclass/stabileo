<script lang="ts" module>
  import type { CoverageArea as Area } from '../../lib/coverage/types';

  const chosen = $state<{ area: Area }>({ area: 'languages' });
</script>

<script lang="ts">
  import census from 'virtual:coverage-census';
  import { AREA_GROUPS, type CoverageArea, type CensusEntry } from '../../lib/coverage/types';
  import { available, pending, type RoadmapEntry } from '../../lib/coverage/roadmap';
  import { coverageByCountry, type MapState } from '../../lib/coverage/map';
  import { publicI18n, tPublic as t, tpPublic as tp } from '../../lib/i18n/store.svelte';
  import WorldMapView, { type MapPaint, type MapText } from '../../lib/world-map/WorldMapView.svelte';
  import type { Block } from '../../lib/blog/types';

  type Entry = CensusEntry | RoadmapEntry;

  let { labels }: { labels: Extract<Block, { k: 'coverage' }>['labels'] } = $props();

  const area = $derived(chosen.area);

  const locale = $derived(publicI18n.locale);
  const regions = $derived(new Intl.DisplayNames([locale], { type: 'region' }));
  const languages = $derived(new Intl.DisplayNames([locale], { type: 'language' }));
  const number = $derived(new Intl.NumberFormat(locale));
  const plural = $derived(new Intl.PluralRules(locale));
  const counted = (of: CoverageArea, n: number) => (labels.units[of][plural.select(n)] ?? labels.units[of].other).replace('{n}', number.format(n));

  const capitalized = (text: string) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
  const region = (code: string) => {
    try {
      return regions.of(code) ?? code;
    } catch {
      return code;
    }
  };
  const COLOR: Record<MapState, string> = { available: 'var(--cov-available)', review: 'var(--cov-review)', planned: 'var(--cov-planned)' };
  const heading = (state: MapState) => labels[state];

  function nameOf(of: CoverageArea, entry: Entry): string {
    if (of === 'languages') {
      try {
        return capitalized(languages.of(entry.key) ?? entry.key);
      } catch {
        return entry.key;
      }
    }
    return entry.name ?? (entry.country ? region(entry.country) : entry.key);
  }

  function total(of: CoverageArea): number {
    const entries = available(census, of);
    return entries.some((e) => e.count !== undefined) ? entries.reduce((sum, e) => sum + (e.count ?? 0), 0) : entries.length;
  }

  const COUNTED_STATE: readonly CoverageArea[] = ['sections', 'materials'];
  const STATE_KEYS = ['verified', 'partial', 'incomplete', 'outdated'] as const;

  function verifiedTotal(of: CoverageArea): number | null {
    if (!COUNTED_STATE.includes(of)) return null;
    return available(census, of).reduce((sum, e) => sum + (e.verification?.verified ?? 0), 0);
  }

  function stateOf(of: CoverageArea, entry: Entry): string | null {
    if (COUNTED_STATE.includes(of) || !('verification' in entry) || !entry.verification) return null;
    const key = STATE_KEYS.find((k) => entry.verification![k]);
    return key ? labels.states[key] : null;
  }

  function groups(of: CoverageArea): { state: MapState; entries: Entry[] }[] {
    return [
      { state: 'available' as const, entries: available(census, of) as Entry[] },
      { state: 'review' as const, entries: pending(census, of, 'review') },
      { state: 'planned' as const, entries: pending(census, of, 'planned') },
    ].filter((g) => g.entries.length > 0);
  }

  const byCountry = $derived(coverageByCountry(census, area));

  const paint: MapPaint = $derived({
    fill: (code) => {
      const found = byCountry.get(code);
      return found ? COLOR[found.state] : null;
    },
    tip: (code) => {
      const found = byCountry.get(code);
      if (!found) return [];
      return (['available', 'review', 'planned'] as const)
        .map((state) => {
          const items = found.entries.filter((e) => e.state === state).map(({ entry }) => {
            const name = nameOf(area, entry);
            return 'count' in entry && entry.count !== undefined ? `${name} · ${number.format(entry.count)}` : name;
          });
          return items.length ? `${heading(state)}: ${items.join(', ')}` : '';
        })
        .filter(Boolean);
    },
    legend: [
      { label: labels.available, color: COLOR.available },
      { label: labels.review, color: COLOR.review },
      { label: labels.planned, color: COLOR.planned },
      { label: labels.none, color: 'var(--wm-empty)' },
    ],
  });

  const text: MapText = $derived({
    aria: `${labels.map}: ${labels.areas[area]}`,
    legend: labels.map,
    cities: '',
    zoomIn: t('landing.mapZoomIn'),
    zoomOut: t('landing.mapZoomOut'),
    zoomReset: t('landing.mapZoomReset'),
    zoomHint: tp('landing.mapZoomHint', { key: typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl' }),
    failed: t('landing.mapUnavailable'),
    loading: t('landing.mapLoading'),
    tip: () => '',
    country: region,
  });
</script>

<section class="coverage">
  <div class="coverage-map">
    <div class="coverage-areas" role="radiogroup" aria-label={labels.map}>
      {#each AREA_GROUPS as [group, options]}
        <div class="coverage-group">
          <span class="coverage-group-name">{labels.groups[group]}</span>
          <div class="coverage-group-options">
            {#each options as option}
              <button type="button" role="radio" aria-checked={area === option} class:on={area === option} data-area-option={option} onclick={() => (chosen.area = option)}>
                {labels.areas[option]}
              </button>
            {/each}
          </div>
        </div>
      {/each}
    </div>
    <WorldMapView countries={[]} cities={[]} {text} {paint} testid="coverage-map" storageKey="stabileo.coverage.map" />
    <p class="coverage-map-note">{labels.mapNote}</p>
  </div>

  {#each AREA_GROUPS as [group, options]}
  <h3 class="coverage-group-heading">{labels.groups[group]}</h3>
  <div class="coverage-cards">
    {#each options as of}
      <article class="coverage-card" data-area={of}>
        <h3 class="coverage-title">{labels.areas[of]}</h3>
        <p class="coverage-total">{counted(of, total(of))}{#if verifiedTotal(of) !== null}<span class="coverage-verified">{' · '}{labels.verifiedShare.replace('{n}', number.format(verifiedTotal(of)!))}</span>{/if}</p>
        {#each groups(of) as group}
          <p class="coverage-state">{heading(group.state)}</p>
          <ul class="coverage-list" data-state={group.state}>
            {#each group.entries as entry}
              <li class="coverage-chip coverage-chip--{group.state}" title={'detail' in entry ? entry.detail : undefined}>
                <span translate={entry.name ? 'no' : undefined}>{nameOf(of, entry)}</span>
                {#if entry.name && entry.country}<span class="coverage-chip-meta">{region(entry.country)}</span>{/if}
                {#if 'count' in entry && entry.count !== undefined}<span class="coverage-chip-meta">{number.format(entry.count)}</span>{/if}
                {#if group.state === 'available' && stateOf(of, entry)}<span class="coverage-chip-meta coverage-chip-state" data-verified={'verification' in entry && entry.verification?.verified ? 'true' : 'false'}>{stateOf(of, entry)}</span>{/if}
              </li>
            {/each}
          </ul>
        {/each}
      </article>
    {/each}
  </div>
  {/each}
</section>

<style>
  .coverage {
    --cov-available: var(--lp-green);
    --cov-review: var(--st-amber);
    --cov-planned: color-mix(in oklab, var(--lp-blue) 55%, var(--card));
    display: flex;
    flex-direction: column;
    gap: 1rem;
    margin: 2rem 0;
  }

  .coverage-verified {
    color: var(--fg-2);
  }

  .coverage-chip-state[data-verified='true'] {
    color: var(--cov-available);
  }

  .coverage-map {
    --wm-accent: var(--cov-available);
    --wm-empty: color-mix(in oklab, var(--fg) 9%, var(--card));
    --wm-low: var(--wm-empty);
    --wm-bg: var(--card);
    --wm-fg: var(--fg);
    --wm-fg-2: var(--fg-2);
    --wm-hair: var(--hair);
    --wm-legend-font: var(--lp-mono);
    --wm-radius: var(--lp-radius);
    display: flex;
    flex-direction: column;
    gap: 0.75rem;
    min-width: 0;
    padding: 1rem 1.25rem 1.1rem;
    background: var(--card);
    border: 1px solid var(--card-hair);
    border-radius: var(--lp-radius);
  }

  .coverage-areas {
    display: grid;
    grid-template-columns: max-content 1fr;
    align-items: center;
    gap: 0.5rem 1rem;
  }

  .coverage-group {
    display: contents;
  }

  .coverage-group-name,
  .coverage-group-heading {
    font-family: var(--lp-mono);
    font-size: 0.68rem;
    font-weight: 500;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--fg-2);
  }

  .coverage-group-heading {
    margin: 1rem 0 -0.25rem;
  }

  .coverage-group-options {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }

  @media (max-width: 560px) {
    .coverage-areas {
      grid-template-columns: 1fr;
      gap: 0.25rem;
    }

    .coverage-group-options {
      margin-bottom: 0.4rem;
    }
  }

  .coverage-areas button {
    min-height: 32px;
    padding: 0.25rem 0.75rem;
    border: 1px solid var(--hair);
    border-radius: 999px;
    background: transparent;
    color: var(--fg-2);
    font: inherit;
    font-size: 0.8rem;
    cursor: pointer;
  }

  .coverage-areas button:hover {
    color: var(--fg);
    border-color: var(--fg-2);
  }

  .coverage-areas button.on {
    background: var(--fg);
    border-color: var(--fg);
    color: var(--card);
  }

  .coverage-areas button:focus-visible {
    outline: 2px solid var(--cov-available);
    outline-offset: 2px;
  }

  .coverage-map :global(.wm-zoom) {
    gap: 0;
  }

  .coverage-map :global(.wm-zoom button) {
    width: 44px;
    height: 44px;
    justify-content: center;
    font-size: 1.15rem;
  }

  .coverage-map :global(.wm-zoom button + button) {
    border-top: none;
  }

  .coverage-map-note {
    margin: 0;
    font-size: 0.75rem;
    color: var(--fg-2);
  }

  .coverage-cards {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
    gap: 1rem;
  }

  .coverage-card {
    display: flex;
    flex-direction: column;
    gap: 0.55rem;
    min-width: 0;
    padding: 1.1rem 1.25rem 1.25rem;
    background: var(--card);
    border: 1px solid var(--card-hair);
    border-radius: var(--lp-radius);
  }

  .coverage-title {
    margin: 0;
    font-size: 0.95rem;
    font-weight: 600;
    color: var(--fg);
  }

  .coverage-total {
    margin: 0 0 0.35rem;
    font-family: var(--lp-display);
    font-size: 1.6rem;
    line-height: 1.15;
    color: var(--fg);
    font-variant-numeric: tabular-nums;
  }

  .coverage-state {
    margin: 0.35rem 0 0;
    font-size: 0.75rem;
    color: var(--fg-2);
  }

  .coverage-list {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  .coverage-chip {
    display: inline-flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0 0.4rem;
    padding: 0.2rem 0.55rem;
    border: 1px solid var(--hair);
    border-radius: 999px;
    font-size: 0.8rem;
    color: var(--fg);
  }

  .coverage-chip--available {
    border-color: var(--cov-available);
  }

  .coverage-chip--review {
    border-color: var(--cov-review);
  }

  .coverage-chip--planned {
    border-color: var(--cov-planned);
    border-style: dashed;
    color: var(--fg-2);
  }

  .coverage-chip-meta {
    white-space: nowrap;
    font-family: var(--lp-mono);
    font-size: 0.7rem;
    color: var(--fg-2);
    font-variant-numeric: tabular-nums;
  }
</style>
