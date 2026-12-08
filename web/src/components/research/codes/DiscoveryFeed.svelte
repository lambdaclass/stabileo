<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import PublicLink from '../../landing/PublicLink.svelte';
  import { HUB_STRINGS } from './hub-copy';
  import { FEED, FEED_FILTERS, type FeedFilter } from './hub';
  import { auditLocale, fill } from './i18n';

  let { filter = $bindable<FeedFilter>('all'), limit }: { filter?: FeedFilter; limit?: number } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const h = $derived(HUB_STRINGS[locale]);
  const filtered = $derived(filter === 'all' ? FEED : FEED.filter((entry) => entry.category === filter));
  const visible = $derived(limit !== undefined ? filtered.slice(0, limit) : filtered);
  const filterCount = (option: FeedFilter) => (option === 'all' ? FEED.length : FEED.filter((e) => e.category === option).length);
  const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
</script>

<div class="tl" data-testid="ca-timeline">
{#if limit === undefined}
  <div class="tl-bar">
    <div class="tl-filters" role="group" aria-label={h.feed.filterLabel}>
      {#each FEED_FILTERS as option (option)}
        <button
          type="button"
          class="tl-pill"
          aria-pressed={filter === option}
          data-feed-filter={option}
          onclick={() => (filter = option)}>{fill(h.feed.filters[option], { n: filterCount(option) })}</button
        >
      {/each}
    </div>
    <p class="tl-shown" role="status" data-testid="tl-shown">{fill(h.feed.shown, { n: visible.length, m: FEED.length })}</p>
  </div>
{/if}

  {#if visible.length === 0}
    <p class="tl-empty">{h.feed.empty}</p>
  {:else}
    <ol class="df" aria-label={h.feed.label}>
      {#each visible as entry (entry.id)}
        {@const copy = h.feed.items[entry.id]}
        {@const fieldLabel = entry.evidence === 'audit' ? h.feed.scopeLabel : h.feed.magnitude}
        <li class="df-item df-{entry.status}" data-feed={entry.id} data-feed-category={entry.category} data-evidence={entry.evidence}>
          <div class="df-rail" aria-hidden="true">
            <span class="df-dot"></span>
          </div>
          <div class="df-card">
            <div class="df-head">
              <time datetime={entry.date}>{day(entry.date)}</time>
              <span class="df-status">{h.feed.statuses[entry.status]}</span>
              <span class="df-evidence">{h.feed.evidence[entry.evidence]}</span>
              <span class="df-target">{copy.target}</span>
            </div>
            <h3>{copy.title}</h3>
            <p class="df-magnitude">
              <span class="df-label">{fieldLabel}</span>
              <strong>{copy.magnitude}</strong>
            </p>
            {#if copy.note}<p class="df-note">{copy.note}</p>{/if}
            <div class="df-actions">
              {#if entry.link.internal}
                <PublicLink to={entry.link.href} class="df-link" aria-label="{h.feed.open}: {copy.target}">{h.feed.open} <span aria-hidden="true">→</span></PublicLink>
              {:else}
                <a class="df-link" href={entry.link.href} rel="noreferrer" target="_blank" aria-label="{copy.link ?? h.feed.proof}: {copy.target}">{copy.link ?? h.feed.proof} <span aria-hidden="true">↗</span></a>
              {/if}
              {#if entry.explorerHref}
                <a class="df-sublink" href={entry.explorerHref} aria-label="{h.feed.explorerLink}: {copy.target}">{h.feed.explorerLink} <span aria-hidden="true">↓</span></a>
              {/if}
              {#if entry.trackerHref}
                <a class="df-sublink" href={entry.trackerHref} aria-label="{h.feed.trackerLink}: {copy.target}">{h.feed.trackerLink} <span aria-hidden="true">↓</span></a>
              {/if}
            </div>
          </div>
        </li>
      {/each}
    </ol>
  {/if}
</div>

<style>
  .tl {
    display: grid;
    gap: 0.9rem;
    min-width: 0;
  }
  .tl-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
  }
  .tl-filters {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
  }
  .tl-pill {
    min-height: 44px;
    min-width: 44px;
    padding: 0.35rem 0.85rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: var(--card);
    color: var(--fg-2);
    font: 500 0.84rem/1.25 var(--lp-sans);
    cursor: pointer;
    box-sizing: border-box;
  }
  .tl-pill[aria-pressed='true'] {
    border-color: var(--lp-accent);
    color: var(--fg);
    font-weight: 600;
    background: color-mix(in srgb, var(--lp-accent) 12%, var(--card));
  }
  .tl-pill:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .tl-shown,
  .tl-empty {
    margin: 0;
    color: var(--fg-2);
    font-size: 0.84rem;
  }
  .df {
    position: relative;
    display: grid;
    gap: 0.8rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .df-item {
    position: relative;
    display: grid;
    grid-template-columns: 1.35rem minmax(0, 1fr);
    gap: 0.7rem;
    min-width: 0;
  }
  .df-rail {
    position: relative;
    display: flex;
    justify-content: center;
    padding-top: 1rem;
  }
  .df-rail::before {
    content: '';
    position: absolute;
    top: 0;
    bottom: -0.8rem;
    width: 2px;
    background: var(--card-hair);
  }
  .df-item:first-child .df-rail::before {
    top: 1.25rem;
  }
  .df-item:last-child .df-rail::before {
    bottom: calc(100% - 1.35rem);
  }
  .df-dot {
    position: relative;
    z-index: 1;
    width: 0.72rem;
    height: 0.72rem;
    border-radius: 999px;
    border: 2px solid var(--card-hair);
    background: var(--st-surface);
  }
  .df-dossier .df-dot {
    border-color: var(--lp-accent);
    background: var(--lp-accent);
  }
  .df-upstream .df-dot {
    border-color: var(--rs-warn-text);
    background: var(--rs-warn-text);
  }
  .df-paper .df-dot,
  .df-audit .df-dot {
    border-color: var(--ok);
    background: var(--ok);
  }
  .df-draft .df-dot {
    border-color: var(--fg-2);
  }
  .df-card {
    display: grid;
    gap: 0.35rem;
    min-width: 0;
    padding: 0.85rem 1.05rem 0.5rem;
    border: 1px solid var(--card-hair);
    border-left: 3px solid var(--card-hair);
    border-radius: 6px;
    background: var(--card);
  }
  .df-dossier .df-card {
    border-left-color: var(--lp-accent);
  }
  .df-upstream .df-card {
    border-left-color: var(--rs-warn-text);
  }
  .df-paper .df-card,
  .df-audit .df-card {
    border-left-color: var(--ok);
  }
  .df-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.65rem;
    font-size: 0.8rem;
  }
  time {
    color: var(--fg);
    font: 600 0.8rem/1.4 var(--lp-mono);
    font-variant-numeric: tabular-nums;
  }
  .df-status {
    padding: 0.1rem 0.5rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    color: var(--accent-text);
    font: 600 0.76rem/1.35 var(--lp-mono);
    letter-spacing: 0.04em;
    text-transform: uppercase;
  }
  .df-evidence {
    padding: 0.1rem 0.48rem;
    border-radius: 4px;
    background: var(--st-surface);
    color: var(--fg-2);
    font: 500 0.76rem/1.35 var(--lp-mono);
  }
  .df-target {
    color: var(--fg-2);
    font: 500 0.78rem/1.4 var(--lp-mono);
    overflow-wrap: anywhere;
  }
  .df-card p,
  .df-card h3 {
    margin: 0;
  }
  .df-card h3 {
    font-size: 1rem;
    line-height: 1.38;
    color: var(--fg);
  }
  .df-magnitude {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.2rem 0.6rem;
  }
  .df-label {
    color: var(--fg-2);
    font: 600 0.76rem/1.4 var(--lp-mono);
    text-transform: uppercase;
    letter-spacing: 0.05em;
  }
  .df-magnitude strong {
    color: var(--fg);
    font: 600 0.92rem/1.4 var(--lp-mono);
    overflow-wrap: anywhere;
  }
  .df-note {
    max-width: 52rem;
    color: var(--fg-2);
    font-size: 0.88rem;
    line-height: 1.5;
  }
  .df-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.1rem 1rem;
    margin-top: 0.05rem;
  }
  .df-card :global(.df-link),
  .df-sublink {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 44px;
    min-width: 44px;
    font-size: 0.88rem;
    font-weight: 600;
    color: var(--fg);
    text-decoration: underline;
    text-decoration-color: var(--lp-accent);
    text-underline-offset: 4px;
  }
  .df-sublink {
    font-weight: 500;
    color: var(--fg-2);
    text-decoration-color: var(--fg-2);
  }
  .df-sublink:hover {
    color: var(--lp-accent);
    text-decoration-color: var(--lp-accent);
  }
</style>
