<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import PublicLink from '../../landing/PublicLink.svelte';
  import { HUB_STRINGS } from './hub-copy';
  import { FEED } from './hub';
  import { auditLocale } from './i18n';

  const locale = $derived(auditLocale(publicI18n.locale));
  const h = $derived(HUB_STRINGS[locale]);
  const day = (iso: string) => new Date(`${iso}T00:00:00Z`).toLocaleDateString(locale, { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' });
</script>

<ol class="df" aria-label={h.feed.label}>
  {#each FEED as entry (entry.id)}
    {@const copy = h.feed.items[entry.id]}
    <li class="df-item df-{entry.status}" data-feed={entry.id}>
      <time datetime={entry.date}>{day(entry.date)}</time>
      <div class="df-body">
        <p class="df-meta"><span class="df-status">{h.feed.statuses[entry.status]}</span><span class="df-target">{copy.target}</span></p>
        <h3>{copy.title}</h3>
        <p class="df-magnitude"><span class="df-label">{h.feed.magnitude}</span><strong>{copy.magnitude}</strong></p>
        {#if copy.note}<p class="df-note">{copy.note}</p>{/if}
        {#if entry.link.internal}
          <PublicLink to={entry.link.href} class="df-link">{h.feed.open} →</PublicLink>
        {:else}
          <a class="df-link" href={entry.link.href} rel="noreferrer" target="_blank">{copy.link ?? h.feed.proof} ↗</a>
        {/if}
      </div>
    </li>
  {/each}
</ol>


<style>
  .df {
    position: relative;
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
    gap: 0.75rem 1.25rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .df-item {
    display: grid;
    align-content: start;
    gap: 0.35rem;
    padding: 0.85rem 0 0.5rem;
    border-top: 1px solid var(--card-hair);
    min-width: 0;
  }
  time {
    color: var(--fg-2);
    font: 600 0.82rem/1.6 var(--lp-mono);
  }
  .df-body {
    display: grid;
    gap: 0.3rem;
    min-width: 0;
    padding-left: 1rem;
    border-left: 3px solid var(--card-hair);
  }
  .df-dossier .df-body {
    border-left-color: var(--lp-accent);
  }
  .df-upstream .df-body {
    border-left-color: var(--rs-warn-text);
  }
  .df-paper .df-body,
  .df-audit .df-body {
    border-left-color: var(--ok);
  }
  .df-body p,
  .df-body h3 {
    margin: 0;
  }
  .df-meta {
    display: flex;
    flex-wrap: wrap;
    gap: 0.2rem 0.75rem;
    font-size: 0.8rem;
  }
  .df-status {
    color: var(--accent-text);
    font: 600 0.75rem var(--lp-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .df-target {
    color: var(--fg-2);
    font-family: var(--lp-mono);
    overflow-wrap: anywhere;
  }
  .df-body h3 {
    font-size: 1rem;
    line-height: 1.4;
    color: var(--fg);
  }
  .df-magnitude {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.2rem 0.6rem;
  }
  .df-note {
    margin: 0;
    max-width: 46rem;
    color: var(--fg-2);
    font-size: 0.9rem;
    line-height: 1.5;
  }
  .df-label {
    color: var(--fg-2);
    font-size: 0.78rem;
    text-transform: uppercase;
    letter-spacing: 0.06em;
  }
  .df-magnitude strong {
    color: var(--fg);
    font: 600 1rem/1.4 var(--lp-mono);
    overflow-wrap: anywhere;
  }
  .df-body :global(.df-link) {
    display: inline-flex;
    align-items: center;
    justify-self: start;
    min-height: 44px;
    min-width: 44px;
    color: var(--fg);
    font-weight: 600;
  }
  @media (max-width: 40rem) {
    .df-item {
      grid-template-columns: minmax(0, 1fr);
    }
  }
</style>
