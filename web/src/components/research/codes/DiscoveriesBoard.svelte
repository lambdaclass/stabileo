<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { stabileoPaperPath } from '../../../lib/research/stabileo-paper-pages';
  import PublicLink from '../../landing/PublicLink.svelte';
  import type { ScenarioId } from './cliffs';
  import type { RegionFilter } from './data';
  import { ENGINEER_STRINGS } from './engineer-copy';
  import {
    DISCOVERIES,
    DISCOVERY_FILTERS,
    type DiscoveryFilter,
  } from './engineer-data';
  import EvidenceBadge from './EvidenceBadge.svelte';
  import { auditLocale, fill } from './i18n';

  let {
    filter = $bindable<DiscoveryFilter>('all'),
    onOpenDemo,
    onJumpSection,
    onOpenTimeline,
  }: {
    filter?: DiscoveryFilter;
    onOpenDemo?: (scenarioId: ScenarioId) => void;
    onJumpSection?: (id: string, opts?: { region?: RegionFilter; query?: string }) => void;
    onOpenTimeline?: () => void;
  } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const d = $derived(ENGINEER_STRINGS[locale].discoveries);

  const visible = $derived(filter === 'all' ? DISCOVERIES : DISCOVERIES.filter((item) => item.pillar === filter));
  const countFor = (option: DiscoveryFilter) => (option === 'all' ? DISCOVERIES.length : DISCOVERIES.filter((item) => item.pillar === option).length);
</script>

<div class="db" data-testid="discoveries-board">
  <div class="db-bar">
    <div class="db-filters" role="group" aria-label={d.filterLabel}>
      {#each DISCOVERY_FILTERS as option (option)}
        <button
          type="button"
          class="db-pill"
          aria-pressed={filter === option}
          data-discovery-filter={option}
          onclick={() => (filter = option)}
        >
          {fill(d.filters[option], { n: countFor(option) })}
        </button>
      {/each}
    </div>
    <p class="db-shown" role="status">{fill(d.shown, { n: visible.length, m: DISCOVERIES.length })}</p>
  </div>

  <ol class="db-list" aria-label={d.listLabel}>
    {#each visible as item (item.id)}
      {@const copy = d.items[item.id]}
      <li class="db-row db-pillar-{item.pillar}" data-discovery={item.id} data-discovery-pillar={item.pillar}>
        <div class="db-meta">
          <span class="db-pillar">{d.pillars[item.pillar]}</span>
          <EvidenceBadge kind={item.evidence} />
          <span class="db-target">{copy.target}</span>
        </div>

        <div class="db-main">
          <div class="db-copy">
            <h3>{copy.title}</h3>
            <p>{copy.why}</p>
          </div>
          <div class="db-metric-col">
            <strong class="db-metric">{copy.metric}</strong>
            <div class="db-actions">
              {#if item.action.kind === 'paper'}
                <PublicLink to={stabileoPaperPath(item.action.number)!} class="db-link">
                  {copy.cta} <span aria-hidden="true">→</span>
                </PublicLink>
              {:else if item.action.kind === 'external'}
                <a class="db-link" href={item.action.href} rel="noreferrer" target="_blank">
                  {copy.cta} <span aria-hidden="true">↗</span>
                </a>
              {:else if item.action.kind === 'demo'}
                <button type="button" class="db-btn-link" onclick={() => onOpenDemo?.(item.action.kind === 'demo' ? item.action.scenarioId : 'column')}>
                  {copy.cta} <span aria-hidden="true">↓</span>
                </button>
              {:else}
                <button
                  type="button"
                  class="db-btn-link"
                  onclick={() =>
                    item.action.kind === 'section'
                      ? onJumpSection?.(item.action.id, { region: item.action.region, query: item.action.query })
                      : onJumpSection?.('findings')}
                >
                  {copy.cta} <span aria-hidden="true">↓</span>
                </button>
              {/if}
              {#if item.secondaryAction && item.secondaryAction.kind === 'external' && copy.secondaryCta}
                <a class="db-sublink" href={item.secondaryAction.href} rel="noreferrer" target="_blank">
                  {copy.secondaryCta} <span aria-hidden="true">↗</span>
                </a>
              {/if}
            </div>
          </div>
        </div>
      </li>
    {/each}
  </ol>

  <div class="db-foot">
    <button type="button" class="db-timeline-btn" onclick={() => onOpenTimeline?.()}>
      {d.fullTimelineCta} <span aria-hidden="true">↓</span>
    </button>
  </div>
</div>

<style>
  .db {
    display: grid;
    gap: 0.9rem;
    min-width: 0;
  }
  .db-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
  }
  .db-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
  }
  .db-pill {
    min-height: 44px;
    padding: 0.3rem 0.85rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: var(--card);
    color: var(--fg);
    font: 600 0.82rem/1.2 var(--lp-sans);
    cursor: pointer;
  }
  .db-pill[aria-pressed='true'] {
    border-color: var(--lp-accent);
    border-bottom-width: 3px;
    background: var(--st-surface);
    color: var(--accent-text);
    font-weight: 700;
  }
  .db-pill:focus-visible,
  .db-btn-link:focus-visible,
  .db-timeline-btn:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .db-shown {
    margin: 0;
    font: 500 0.8rem/1.3 var(--lp-mono);
    color: var(--fg-2);
  }
  .db-list {
    display: grid;
    gap: 0.65rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .db-row {
    display: grid;
    gap: 0.45rem;
    padding: 0.85rem 1rem;
    border: 1px solid var(--card-hair);
    border-left: 3px solid var(--card-hair);
    border-radius: 6px;
    background: var(--card);
  }
  .db-pillar-ai {
    border-left-color: var(--ok);
    background: color-mix(in srgb, var(--ok) 6%, var(--card));
  }
  .db-pillar-mechanics {
    border-left-color: var(--dev);
  }
  .db-pillar-software {
    border-left-color: var(--rs-warn-text);
  }
  .db-pillar-codes {
    border-left-color: var(--lp-accent);
  }
  .db-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.35rem 0.55rem;
  }
  .db-pillar {
    font: 700 0.75rem/1.3 var(--lp-mono);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--fg);
  }
  .db-pillar-ai .db-pillar {
    color: var(--ok);
  }
  .db-pillar-mechanics .db-pillar {
    color: var(--dev);
  }
  .db-pillar-software .db-pillar {
    color: var(--rs-warn-text);
  }
  .db-pillar-codes .db-pillar {
    color: var(--accent-text);
  }
  .db-target {
    font: 500 0.76rem/1.3 var(--lp-mono);
    color: var(--fg-2);
  }
  .db-main {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 0.55rem 1.25rem;
    align-items: center;
  }
  @media (min-width: 48rem) {
    .db-main {
      grid-template-columns: minmax(0, 1.45fr) minmax(13rem, 0.75fr);
    }
  }
  .db-copy {
    display: grid;
    gap: 0.2rem;
    min-width: 0;
  }
  .db-copy h3 {
    margin: 0;
    font-size: 0.98rem;
    line-height: 1.32;
    color: var(--fg);
  }
  .db-copy p {
    margin: 0;
    font-size: 0.86rem;
    line-height: 1.48;
    color: var(--fg-2);
  }
  .db-metric-col {
    display: grid;
    gap: 0.25rem;
    justify-items: start;
  }
  @media (min-width: 48rem) {
    .db-metric-col {
      justify-items: end;
      text-align: end;
    }
  }
  .db-metric {
    font: 700 0.94rem/1.25 var(--lp-mono);
    color: var(--fg);
    font-variant-numeric: tabular-nums;
  }
  .db-pillar-codes .db-metric {
    color: var(--accent-text);
  }
  .db-pillar-ai .db-metric {
    color: var(--ok);
  }
  .db-actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.1rem 0.75rem;
  }
  .db-row :global(.db-link),
  .db-btn-link,
  .db-sublink,
  .db-timeline-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--fg);
    font: 600 0.84rem/1.3 var(--lp-sans);
    text-decoration: underline;
    text-decoration-color: var(--lp-accent);
    text-underline-offset: 4px;
    cursor: pointer;
  }
  .db-sublink {
    font-weight: 500;
    color: var(--fg-2);
    text-decoration-color: var(--fg-2);
  }
  .db-btn-link:hover,
  .db-timeline-btn:hover {
    color: var(--lp-accent);
  }
  .db-foot {
    display: flex;
    justify-content: flex-start;
  }
</style>
