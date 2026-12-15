<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { stabileoPaperPath } from '../../../lib/research/stabileo-paper-pages';
  import PublicLink from '../../landing/PublicLink.svelte';
  import { ENGINEER_STRINGS } from './engineer-copy';
  import { ENGINEER_OP_PREVIEW, FEATURED_PAPERS, OP09_MILESTONE } from './engineer-data';
  import EvidenceBadge from './EvidenceBadge.svelte';
  import { AUDIT_STRINGS, auditLocale, fill } from './i18n';

  let { onOpenProofLab }: { onOpenProofLab?: (section?: 'leaderboard' | 'board' | 'blueprint') => void } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const m = $derived(ENGINEER_STRINGS[locale].sections.mechanics);
  const openPaperLabel = $derived(AUDIT_STRINGS[locale].cross.open);
</script>

<div class="ms" data-testid="mechanics-showcase">
  <article class="ms-milestone" data-testid="op09-milestone">
    <div class="ms-m-head">
      <span class="ms-m-tag">{m.milestone.tag}</span>
      <EvidenceBadge kind="proved" />
    </div>
    <h3>{m.milestone.title}</h3>
    <p class="ms-m-body">{m.milestone.body}</p>
    <p class="ms-m-scope">{m.milestone.honestScope}</p>
    <div class="ms-m-links">
      <a class="btn btn-primary btn-sm ms-btn" href={OP09_MILESTONE.proofHref} rel="noreferrer" target="_blank">
        {m.milestone.proofLink} <span aria-hidden="true">↗</span>
      </a>
      <a class="btn btn-ghost btn-sm ms-btn" href={OP09_MILESTONE.prHref} rel="noreferrer" target="_blank">
        {m.milestone.prLink} <span aria-hidden="true">↗</span>
      </a>
      <button type="button" class="ms-text-btn" onclick={() => onOpenProofLab?.('board')}>
        {m.milestone.openLink} <span aria-hidden="true">↓</span>
      </button>
    </div>
  </article>

  <div class="ms-block">
    <div class="ms-subhead">
      <h3>{m.papersHeading}</h3>
      <button type="button" class="ms-text-btn" onclick={() => onOpenProofLab?.('blueprint')}>
        {m.papersCta} <span aria-hidden="true">↓</span>
      </button>
    </div>
    <ul class="ms-cards">
      {#each FEATURED_PAPERS as paper (paper.id)}
        {@const copy = m.papers[paper.id]}
        <li class="ms-card" data-featured-paper={paper.id}>
          <div class="ms-card-top">
            <strong class="ms-val">{copy.value}</strong>
            <EvidenceBadge kind={paper.evidence} />
          </div>
          <h4>{copy.title}</h4>
          <p>{copy.text}</p>
          <PublicLink to={stabileoPaperPath(paper.number)!} class="ms-paper-link">
            {fill(openPaperLabel, { n: paper.number })} <span aria-hidden="true">→</span>
          </PublicLink>
        </li>
      {/each}
    </ul>
  </div>

  <div class="ms-block">
    <div class="ms-subhead">
      <h3>{m.openHeading}</h3>
      <button type="button" class="ms-text-btn" onclick={() => onOpenProofLab?.('board')}>
        {m.openCta} <span aria-hidden="true">↓</span>
      </button>
    </div>
    <p class="ms-intro">{m.openIntro}</p>
    <ul class="ms-ops">
      {#each ENGINEER_OP_PREVIEW as opId (opId)}
        {@const q = m.opQuestions[opId as 'OP-04' | 'OP-06' | 'OP-07' | 'OP-09']}
        <li class="ms-op" data-preview-op={opId}>
          <div class="ms-op-head">
            <code class="ms-op-id">{opId}</code>
            <span class="ms-op-tag">{q.tag}</span>
            {#if opId === 'OP-09'}
              <span class="ms-op9-pill">{m.op9Badge}</span>
            {/if}
          </div>
          <p class="ms-op-q">{q.question}</p>
          <p class="ms-op-formal">{q.formalTitle}</p>
        </li>
      {/each}
    </ul>
  </div>
</div>

<style>
  .ms {
    display: grid;
    gap: 1.5rem;
    min-width: 0;
  }
  .ms-milestone {
    display: grid;
    gap: 0.55rem;
    min-width: 0;
    padding: 1.15rem 1.25rem;
    border: 1px solid var(--ok);
    border-left: 4px solid var(--ok);
    border-radius: 6px;
    background: color-mix(in srgb, var(--ok) 7%, var(--card));
    overflow-wrap: anywhere;
  }
  .ms-m-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.4rem;
  }
  .ms-m-tag {
    font: 700 0.76rem/1.3 var(--lp-mono);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--ok);
  }
  .ms-milestone h3 {
    margin: 0;
    font-size: 1.16rem;
    line-height: 1.3;
    color: var(--fg);
  }
  .ms-m-body,
  .ms-m-scope {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.5;
    color: var(--fg-2);
    overflow-wrap: anywhere;
  }
  .ms-m-scope {
    padding: 0.5rem 0.7rem;
    border-radius: 4px;
    background: var(--st-surface);
    color: var(--fg);
    font-size: 0.85rem;
  }
  .ms-m-links {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.85rem;
    margin-top: 0.2rem;
  }
  .ms-btn {
    min-height: 44px;
    white-space: normal;
  }
  .ms-block {
    display: grid;
    gap: 0.7rem;
  }
  .ms-subhead {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    justify-content: space-between;
    gap: 0.4rem 1rem;
  }
  .ms-subhead h3 {
    margin: 0;
    font-size: 1.05rem;
    color: var(--fg);
  }
  .ms-intro {
    margin: 0;
    font-size: 0.9rem;
    line-height: 1.5;
    color: var(--fg-2);
  }
  .ms-cards,
  .ms-ops {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
    gap: 0.85rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .ms-card,
  .ms-op {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    min-width: 0;
    padding: 0.95rem 1rem;
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    background: var(--card);
    overflow-wrap: anywhere;
  }
  .ms-card-top {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.35rem;
  }
  .ms-val {
    font: 700 1.05rem/1.2 var(--lp-display);
    color: var(--fg);
  }
  .ms-card h4 {
    margin: 0;
    font-size: 0.95rem;
    line-height: 1.35;
    color: var(--fg);
  }
  .ms-card p {
    margin: 0;
    font-size: 0.85rem;
    line-height: 1.48;
    color: var(--fg-2);
  }
  .ms-card :global(.ms-paper-link) {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    margin-top: auto;
    min-height: 44px;
    font-size: 0.86rem;
    font-weight: 600;
    text-decoration: underline;
    text-decoration-color: var(--lp-accent);
    text-underline-offset: 4px;
  }
  .ms-op-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem;
  }
  .ms-op-id {
    font: 700 0.8rem/1.3 var(--lp-mono);
    color: var(--accent-text);
  }
  .ms-op-tag {
    font: 600 0.76rem/1.3 var(--lp-mono);
    color: var(--fg-2);
  }
  .ms-op9-pill {
    font: 600 0.75rem/1.3 var(--lp-mono);
    color: var(--ok);
  }
  .ms-op-q {
    margin: 0;
    font-size: 0.9rem;
    font-weight: 600;
    line-height: 1.42;
    color: var(--fg);
  }
  .ms-op-formal {
    margin: auto 0 0;
    font: 500 0.76rem/1.4 var(--lp-mono);
    color: var(--fg-2);
  }
  .ms-text-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--fg);
    font: 600 0.86rem/1.3 var(--lp-sans);
    text-decoration: underline;
    text-decoration-color: var(--lp-accent);
    text-underline-offset: 4px;
    cursor: pointer;
  }
  .ms-text-btn:hover {
    color: var(--lp-accent);
  }
  .ms-text-btn:focus-visible,
  .ms-btn:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
</style>
