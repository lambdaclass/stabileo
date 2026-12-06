<script lang="ts">
  import catalog from '../../../../../research/papers.json';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { STABILEO_PAPER_PAGES, stabileoPaperPath } from '../../../lib/research/stabileo-paper-pages';
  import PublicLink from '../../landing/PublicLink.svelte';
  import Shot from '../../landing/Shot.svelte';
  import { paperHead } from '../head.svelte';
  import { SOURCE_URL, STABILEO_PAPERS, paperNumber } from '../stabileo-research';
  import { stabileoResearchIn } from '../stabileo-research-i18n';
  import { bibtex } from './bibtex';
  import { paperLocale, type StabileoPaper } from './types';
  import { paperUi } from './ui';

  let { paper }: { paper: StabileoPaper } = $props();

  const OVERVIEW = '/blog/nineteen-papers-verified-structural-engineering';
  const entry = $derived(catalog.papers.find((p) => p.id === paper.paperId)!);
  const number = $derived(paperNumber(paper.paperId));
  const locale = $derived(paperLocale(publicI18n.locale));
  const t = $derived(paperUi[locale]);
  const c = $derived(paper.copy[locale]);
  const track = $derived(stabileoResearchIn(locale).tracks[STABILEO_PAPERS[paper.paperId].track]);
  const cite = $derived(bibtex(entry));
  const pages = STABILEO_PAPER_PAGES.map(([n]) => n);
  const at = $derived(pages.indexOf(number));
  const previous = $derived(at > 0 ? pages[at - 1] : null);
  const next = $derived(at >= 0 && at < pages.length - 1 ? pages[at + 1] : null);
  const n = (template: string, value: string) => template.replace('{n}', value);

  let copied = $state<'idle' | 'done' | 'failed'>('idle');
  let showCite = $state(false);
  let reset: ReturnType<typeof setTimeout> | undefined;

  async function copyCite() {
    clearTimeout(reset);
    try {
      await navigator.clipboard.writeText(cite);
      copied = 'done';
    } catch {
      copied = 'failed';
      showCite = true;
    }
    reset = setTimeout(() => (copied = 'idle'), 2500);
  }

  $effect(() => {
    paperHead.current = { paperId: paper.paperId, name: c.headline, lead: c.summary };
  });
</script>

<section class="sec sec--ink sp">
  <article class="wrap sp-col">
    <nav class="sp-crumb" aria-label={t.research}>
      <PublicLink to="/research">{t.research}</PublicLink>
      <span aria-hidden="true">›</span>
      <PublicLink to="/research#stabileo-research">{t.own}</PublicLink>
    </nav>

    <p class="sp-strip">
      <span class="sp-no">{n(t.paperOf, number)}</span>
      <span class="sp-track">{track}</span>
      <span class="sp-badge">{t.license}</span>
    </p>

    <h1>{c.headline}</h1>
    <p class="sp-summary">{c.summary}</p>
    <p class="sp-official">
      <span class="sp-label">{t.officialTitle}:</span>
      <cite lang="en">{entry.crossref.title}</cite>.
      <span lang="en">{entry.crossref.authors.join(', ')}</span> · {entry.crossref.venue} {entry.crossref.year} ·
      <a href="https://doi.org/{entry.doi}" rel="noreferrer" target="_blank" lang="en">{'doi:'}{entry.doi}</a>
    </p>

    <div class="sp-actions">
      <a class="btn btn-primary btn-sm" href="https://doi.org/{entry.doi}" rel="noreferrer" target="_blank">{t.zenodo} ↗</a>
      <a class="btn btn-ghost btn-sm" href="{SOURCE_URL}/papers/{paper.folder}" rel="noreferrer" target="_blank">{paper.lean ? t.codeLean : t.code} ↗</a>
      <button type="button" class="btn btn-ghost btn-sm" onclick={copyCite} aria-describedby="sp-copy-status">{t.copyBibtex}</button>
      <PublicLink to={OVERVIEW} class="btn btn-ghost btn-sm">{t.overview} →</PublicLink>
      <span id="sp-copy-status" class="sp-status" role="status">{copied === 'done' ? t.copied : copied === 'failed' ? t.copyFailed : ''}</span>
    </div>
    <details class="sp-cite" open={showCite} ontoggle={(event) => (showCite = event.currentTarget.open)}>
      <summary>{t.bibtex}</summary>
      <pre lang="en">{cite}</pre>
    </details>

    <h2>{t.idea}</h2>
    <div class="sp-prose">
      {#each c.idea as paragraph (paragraph)}<p>{paragraph}</p>{/each}
    </div>

    <h2>{t.findings}</h2>
    <ul class="sp-findings">
      {#each c.findings as finding (finding.value)}
        <li><strong>{finding.value}</strong><span>{finding.text}</span></li>
      {/each}
    </ul>

    <h2>{t.figure}</h2>
    <figure class="sp-figure">
      <Shot base={paper.figure.base} w={paper.figure.w} h={paper.figure.h} alt={c.figureAlt} sizes="(max-width: 760px) 92vw, 960px" />
      <figcaption>{c.figureCaption}{#if t.figureInEnglish}{' '}<span class="sp-note">{t.figureInEnglish}</span>{/if}</figcaption>
    </figure>

    <h2>{t.checked}</h2>
    <div class="sp-checks">
      <section>
        <h3>{t.machine}</h3>
        <ul>{#each c.machine as item (item)}<li>{item}</li>{/each}</ul>
        {#if paper.lean}<p><a href="{SOURCE_URL}/{paper.lean}" rel="noreferrer" target="_blank">{t.leanLibrary} ↗</a></p>{/if}
      </section>
      <section>
        <h3>{t.numerical}</h3>
        <ul>{#each c.numerical as item (item)}<li>{item}</li>{/each}</ul>
      </section>
      <section class="sp-scope">
        <h3>{t.scope}</h3>
        <p><strong>{t.notDesign}</strong></p>
        <p>{c.limits}</p>
      </section>
    </div>

    <nav class="sp-pager" aria-label={t.own}>
      {#if previous}<PublicLink to={stabileoPaperPath(previous)!}>← {n(t.previous, previous)}</PublicLink>{/if}
      <PublicLink to="/research#stabileo-research">{t.allPapers}</PublicLink>
      {#if next}<PublicLink to={stabileoPaperPath(next)!}>{n(t.next, next)} →</PublicLink>{/if}
    </nav>
  </article>
</section>

<style>
  .sp {
    padding-top: clamp(4.5rem, 8vw, 6rem);
    padding-bottom: 3rem;
    color: var(--fg);
  }
  .sp-col {
    max-width: 60rem;
  }
  .sp :global(a:link),
  .sp :global(a:visited) {
    color: var(--fg);
  }
  .sp :global(a:hover) {
    color: var(--lp-accent);
  }
  .sp :global(a.btn-primary:link),
  .sp :global(a.btn-primary:visited) {
    color: var(--lp-paper-2);
  }
  .sp-crumb {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.25rem 0.5rem;
    font-size: 0.9rem;
    color: var(--fg-2);
  }
  .sp-crumb :global(a),
  .sp-pager :global(a),
  .sp-checks p a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    min-width: 44px;
    box-sizing: border-box;
  }
  .sp-strip {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem 1rem;
    margin: 1rem 0 0.75rem;
    font: 500 var(--rs-micro, 0.75rem) var(--lp-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .sp-no {
    color: var(--lp-accent);
    font-weight: 600;
  }
  .sp-track {
    border-left: 3px solid var(--fg-2);
    padding-left: 0.4rem;
    color: var(--fg);
  }
  .sp-badge {
    border: 1px solid var(--hair);
    border-radius: 3px;
    padding: 0 0.4rem;
  }
  h1 {
    font-family: var(--lp-display);
    font-size: clamp(2rem, 4.5vw, 3rem);
    line-height: 1.12;
    margin: 0 0 0.75rem;
    color: var(--fg);
    text-wrap: balance;
  }
  .sp-summary {
    font-size: 1.2rem;
    line-height: 1.5;
    max-width: 46rem;
    margin: 0 0 1rem;
  }
  .sp-official {
    color: var(--fg-2);
    font-size: 0.9rem;
    max-width: 46rem;
    overflow-wrap: anywhere;
  }
  .sp-official cite {
    font-style: italic;
    color: var(--fg);
  }
  .sp-label {
    font-weight: 600;
  }
  .sp-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin: 1.25rem 0 0.5rem;
  }
  .sp-actions :global(.btn) {
    min-height: 44px;
    min-width: 44px;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    white-space: normal;
    line-height: 1.25;
  }
  .sp-status {
    font-size: 0.85rem;
    color: var(--ok, var(--fg-2));
  }
  .sp-cite summary {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    cursor: pointer;
    color: var(--fg-2);
    font-size: 0.9rem;
  }
  .sp-cite pre {
    overflow-x: auto;
    padding: 0.75rem 1rem;
    background: var(--card);
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    font: 0.8rem/1.5 var(--lp-mono);
    user-select: all;
  }
  h2 {
    font-family: var(--lp-display);
    font-size: 1.45rem;
    margin: 2.5rem 0 0.9rem;
    color: var(--fg);
  }
  h3 {
    font-size: 1rem;
    margin: 0 0 0.5rem;
    color: var(--fg);
  }
  .sp-prose {
    max-width: 44rem;
    font-size: 1.0625rem;
    line-height: 1.6;
  }
  .sp-prose p {
    margin: 0 0 1rem;
  }
  .sp-findings {
    display: grid;
    gap: 0.75rem;
    grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr));
    list-style: none;
    margin: 0;
    padding: 0;
  }
  .sp-findings li {
    display: grid;
    align-content: start;
    gap: 0.4rem;
    padding: 1rem;
    background: var(--card);
    border: 1px solid var(--card-hair);
    border-top: 3px solid var(--lp-accent);
    border-radius: 6px;
    font-size: 0.95rem;
    line-height: 1.45;
  }
  .sp-findings strong {
    font: 600 1.35rem/1.2 var(--lp-display);
    color: var(--fg);
  }
  .sp-figure {
    margin: 0;
  }
  .sp-figure :global(img) {
    display: block;
    width: 100%;
    height: auto;
    border-radius: 6px;
  }
  .sp-figure figcaption {
    margin-top: 0.6rem;
    color: var(--fg-2);
    font-size: 0.92rem;
    max-width: 46rem;
  }
  .sp-note {
    font-style: italic;
  }
  .sp-checks {
    display: grid;
    gap: 1rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr));
  }
  .sp-checks section {
    padding: 1rem 1.1rem;
    background: var(--card);
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    font-size: 0.95rem;
    line-height: 1.5;
  }
  .sp-checks ul {
    margin: 0;
    padding-left: 1.1rem;
  }
  .sp-checks li + li {
    margin-top: 0.5rem;
  }
  .sp-checks p {
    margin: 0.5rem 0 0;
  }
  .sp-scope {
    grid-column: 1 / -1;
    border-left: 3px solid var(--lp-accent);
  }
  .sp-pager {
    display: flex;
    flex-wrap: wrap;
    justify-content: space-between;
    gap: 0.5rem 1rem;
    margin-top: 2.5rem;
    padding-top: 1rem;
    border-top: 1px solid var(--card-hair);
  }
</style>
