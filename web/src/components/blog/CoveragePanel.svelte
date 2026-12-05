<script lang="ts">
  import census from 'virtual:coverage-census';
  import { COVERAGE_AREAS, type CoverageArea, type CensusEntry } from '../../lib/coverage/types';
  import { pending, type RoadmapEntry } from '../../lib/coverage/roadmap';
  import { publicI18n } from '../../lib/i18n/store.svelte';
  import type { Block } from '../../lib/blog/types';

  type Entry = CensusEntry | RoadmapEntry;
  type State = 'available' | 'review' | 'planned';

  let { labels }: { labels: Extract<Block, { k: 'coverage' }>['labels'] } = $props();

  const locale = $derived(publicI18n.locale);
  const regions = $derived(new Intl.DisplayNames([locale], { type: 'region' }));
  const languages = $derived(new Intl.DisplayNames([locale], { type: 'language' }));
  const number = $derived(new Intl.NumberFormat(locale));

  const capitalized = (text: string) => text.charAt(0).toLocaleUpperCase(locale) + text.slice(1);
  const region = (code: string) => regions.of(code) ?? code;

  function nameOf(area: CoverageArea, entry: Entry): string {
    if (area === 'languages') return capitalized(languages.of(entry.key) ?? entry.key);
    return entry.name ?? (entry.country ? region(entry.country) : entry.key);
  }

  function total(area: CoverageArea): number {
    const entries = census[area];
    return entries.some((e) => e.count !== undefined) ? entries.reduce((sum, e) => sum + (e.count ?? 0), 0) : entries.length;
  }

  function groups(area: CoverageArea): { state: State; heading: string; entries: Entry[] }[] {
    return [
      { state: 'available' as const, heading: labels.available, entries: census[area] as Entry[] },
      { state: 'review' as const, heading: labels.review, entries: pending(census, area, 'review') },
      { state: 'planned' as const, heading: labels.planned, entries: pending(census, area, 'planned') },
    ].filter((g) => g.entries.length > 0);
  }
</script>

<section class="coverage">
  {#each COVERAGE_AREAS as area}
    <article class="coverage-card" data-area={area}>
      <h3 class="coverage-title">{labels.areas[area]}</h3>
      <p class="coverage-total">{labels.units[area].replace('{n}', number.format(total(area)))}</p>
      {#each groups(area) as group}
        <p class="coverage-state">{group.heading}</p>
        <ul class="coverage-list" data-state={group.state}>
          {#each group.entries as entry}
            <li class="coverage-chip coverage-chip--{group.state}" title={'detail' in entry ? entry.detail : undefined}>
              <span>{nameOf(area, entry)}</span>
              {#if entry.name && entry.country}<span class="coverage-chip-meta">{region(entry.country)}</span>{/if}
              {#if 'count' in entry && entry.count !== undefined}<span class="coverage-chip-meta">{number.format(entry.count)}</span>{/if}
            </li>
          {/each}
        </ul>
      {/each}
    </article>
  {/each}
</section>

<style>
  .coverage {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 17rem), 1fr));
    gap: 1rem;
    margin: 2rem 0;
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
    font-family: var(--lp-mono);
    font-size: 0.68rem;
    font-weight: 500;
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--fg-2);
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
    align-items: baseline;
    gap: 0.4rem;
    padding: 0.2rem 0.55rem;
    border: 1px solid var(--hair);
    border-radius: 999px;
    font-size: 0.8rem;
    color: var(--fg);
  }

  .coverage-chip--available {
    border-color: var(--lp-accent);
  }

  .coverage-chip--planned {
    border-style: dashed;
    color: var(--fg-2);
  }

  .coverage-chip-meta {
    font-family: var(--lp-mono);
    font-size: 0.7rem;
    color: var(--fg-2);
    font-variant-numeric: tabular-nums;
  }
</style>
