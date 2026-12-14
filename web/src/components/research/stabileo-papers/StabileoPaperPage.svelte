<script lang="ts">
  import type { Snippet } from 'svelte';
  import catalog from '../../../../../research/papers.json';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { STABILEO_PAPER_PAGES, stabileoPaperPath } from '../../../lib/research/stabileo-paper-pages';
  import PublicLink from '../../landing/PublicLink.svelte';
  import Shot from '../../landing/Shot.svelte';
  import { paperHead } from '../head.svelte';
  import { SOURCE_URL, STABILEO_PAPERS, displayTitle, paperNumber } from '../stabileo-research';
  import { stabileoResearchIn } from '../stabileo-research-i18n';
  import { bibtex } from './bibtex';
  import { paperLocale, type StabileoPaper } from './types';
  import { paperUi } from './ui';

  let { paper, explorer }: { paper: StabileoPaper; explorer?: Snippet } = $props();

  const OVERVIEW = '/blog/nineteen-papers-verified-structural-engineering';
  const entry = $derived(catalog.papers.find((p) => p.id === paper.paperId)!);
  const number = $derived(paperNumber(paper.paperId));
  const locale = $derived(paperLocale(publicI18n.locale));
  const t = $derived(paperUi[locale]);
  const c = $derived(paper.copy[locale]);
  const track = $derived(stabileoResearchIn(locale).tracks[STABILEO_PAPERS[paper.paperId].track]);
  const working = $derived(!!STABILEO_PAPERS[paper.paperId].working);
  const cite = $derived(bibtex(entry));
  const pages = STABILEO_PAPER_PAGES.map(([n]) => n);
  const at = $derived(pages.indexOf(number));
  const previous = $derived(at > 0 ? pages[at - 1] : null);
  const next = $derived(at >= 0 && at < pages.length - 1 ? pages[at + 1] : null);
  const paperTitleOf = (num: string | null) => {
    if (!num) return '';
    const id = Object.keys(STABILEO_PAPERS).find((key) => paperNumber(key) === num);
    const hit = id ? catalog.papers.find((item) => item.id === id) : undefined;
    return hit ? displayTitle(hit.crossref.title) : '';
  };
  const previousTitle = $derived(paperTitleOf(previous));
  const nextTitle = $derived(paperTitleOf(next));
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
    return () => clearTimeout(reset);
  });
</script>

<section class="sec sec--ink sp">
  <article class="wrap sp-col">
    <nav class="sp-crumb" aria-label={t.research}>
      <PublicLink to="/research">{t.research}</PublicLink>
      <span aria-hidden="true">›</span>
      <PublicLink to="/research#stabileo-research">{t.own}</PublicLink>
      <span class="sp-crumb-spacer" aria-hidden="true"></span>
      <PublicLink to="/autoresearch" class="sp-crumb-auto">{t.autoresearch} →</PublicLink>
    </nav>

    <p class="sp-strip">
      <span class="sp-no">{n(t.paperOf, number)}</span>
      <span class="sp-track">{track}</span>
      <span class="sp-badge">{t.license}</span>
      {#if paper.lean}
        <a class="sp-badge sp-lean-badge" href="https://github.com/lambdaclass/stabileo/tree/main/lean/{paper.lean}" rel="noreferrer" target="_blank">{t.leanVerified} ↗</a>
      {/if}
    </p>

    {#if working}<p class="sp-working" role="note"><strong>{t.workingLabel}</strong> {t.workingNote}</p>{/if}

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
      {#if explorer}
        <a class="btn btn-ghost btn-sm sp-try-btn" href="#sp-explore">{t.tryModel} ↓</a>
      {/if}
      <a class="btn btn-ghost btn-sm" href="{SOURCE_URL}/papers/{paper.folder}" rel="noreferrer" target="_blank">{paper.lean ? t.codeLean : t.code} ↗</a>
      <button type="button" class="btn btn-ghost btn-sm" onclick={copyCite} aria-describedby="sp-copy-status">{t.copyBibtex}</button>
      <span id="sp-copy-status" class="sp-status" role="status">{copied === 'done' ? t.copied : copied === 'failed' ? t.copyFailed : ''}</span>
    </div>
    <div class="sp-subactions">
      <details class="sp-cite" open={showCite} ontoggle={(event) => (showCite = event.currentTarget.open)}>
        <summary>{t.bibtex}</summary>
        <pre lang="en">{cite}</pre>
      </details>
      <PublicLink to={OVERVIEW} class="sp-sublink">{t.overview} →</PublicLink>
    </div>

    <nav class="sp-toc" aria-label={t.tocLabel}>
      <a href="#sp-idea">{t.tocSummary}</a>
      {#if explorer}<a href="#sp-explore">{t.tocExplore}</a>{/if}
      <a href="#sp-findings">{t.tocFindings}</a>
      <a href="#sp-figure">{t.tocFigure}</a>
      <a href="#sp-checked">{t.tocChecked}</a>
    </nav>

    <section id="sp-idea" class="sp-section">
      <h2>{t.idea}</h2>
      <div class="sp-prose">
        {#each c.idea as paragraph (paragraph)}<p>{paragraph}</p>{/each}
      </div>
    </section>

    {#if explorer}
      <section class="sp-explorer-wrap sp-section" aria-labelledby="sp-explore">
        <h2 id="sp-explore">{t.explore}</h2>
        <p class="sp-explore-note">{t.exploreNote}</p>
        {@render explorer()}
      </section>
    {/if}

    <section id="sp-findings" class="sp-section">
      <h2>{t.findings}</h2>
      <ul class="sp-findings">
        {#each c.findings as finding (finding.value)}
          <li><strong>{finding.value}</strong><span>{finding.text}</span></li>
        {/each}
      </ul>
    </section>

    <section id="sp-figure" class="sp-section">
      <h2>{t.figure}</h2>
      <figure class="sp-figure">
        <Shot base={paper.figure.base} w={paper.figure.w} h={paper.figure.h} alt={c.figureAlt} sizes="(max-width: 760px) 92vw, 960px" />
        <figcaption>{c.figureCaption}{#if t.figureInEnglish}{' '}<span class="sp-note">{t.figureInEnglish}</span>{/if}</figcaption>
      </figure>
    </section>

    <section id="sp-checked" class="sp-section">
      <h2>{t.checked}</h2>
      <div class="sp-checks">
        <section>
          <h3>{t.machine}</h3>
          <ul>{#each c.machine as item (item)}<li>{item}</li>{/each}</ul>
          {#if paper.lean}<p><a href="https://github.com/lambdaclass/stabileo/tree/main/lean/{paper.lean}" rel="noreferrer" target="_blank">{t.leanLibrary} ↗</a></p>{/if}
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
    </section>

    <nav class="sp-pager" aria-label={t.own}>
      {#if previous}
        <PublicLink to={stabileoPaperPath(previous)!} class="sp-pager-card sp-pager-prev">
          <span class="sp-pager-kicker">← {n(t.previous, previous)}</span>
          {#if previousTitle}<span class="sp-pager-title" lang="en">{previousTitle}</span>{/if}
        </PublicLink>
      {/if}
      <div class="sp-pager-mid">
        <PublicLink to="/research#stabileo-research">{t.allPapers}</PublicLink>
        <PublicLink to="/autoresearch">{t.autoresearch} →</PublicLink>
      </div>
      {#if next}
        <PublicLink to={stabileoPaperPath(next)!} class="sp-pager-card sp-pager-next">
          <span class="sp-pager-kicker">{n(t.next, next)} →</span>
          {#if nextTitle}<span class="sp-pager-title" lang="en">{nextTitle}</span>{/if}
        </PublicLink>
      {/if}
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
    max-width: 64rem;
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
  .sp-crumb-spacer {
    flex: 1 1 auto;
  }
  .sp-crumb :global(.sp-crumb-auto) {
    font: 500 var(--rs-micro, 0.78rem) var(--lp-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
  }
  .sp-crumb :global(a),
  .sp-subactions :global(a),
  .sp-pager-mid :global(a),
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
    align-items: center;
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
    padding: 0.1rem 0.45rem;
  }
  .sp .sp-lean-badge:link,
  .sp .sp-lean-badge:visited {
    color: var(--ok);
    border-color: var(--ok);
    text-decoration: none;
  }
  .sp .sp-lean-badge:hover {
    background: var(--card);
    color: var(--ok);
  }
  .sp-working {
    max-width: 46rem;
    margin: 0 0 1rem;
    padding: 0.75rem 1rem;
    border: 1px solid var(--lp-accent);
    border-left-width: 4px;
    border-radius: 6px;
    background: var(--lp-accent-dim);
    font-size: 0.95rem;
    line-height: 1.5;
  }
  .sp-working strong {
    color: var(--accent-text);
  }
  .sp-explorer-wrap {
    margin-top: 2rem;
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
    margin: 1.25rem 0 0.25rem;
  }
  .sp-actions :global(.btn) {
    min-height: 44px;
    min-width: 44px;
    padding-inline: 0.85rem;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    white-space: normal;
    line-height: 1.25;
  }
  .sp .sp-try-btn:link,
  .sp .sp-try-btn:visited {
    border-color: var(--lp-accent);
    color: var(--accent-text, var(--lp-accent));
  }
  .sp .sp-try-btn:hover {
    background: var(--lp-accent-dim);
  }
  .sp-status {
    font-size: 0.85rem;
    color: var(--ok, var(--fg-2));
  }
  .sp-subactions {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 0.25rem 1.5rem;
    margin-bottom: 0.75rem;
  }
  .sp-subactions :global(.sp-sublink) {
    font-size: 0.9rem;
    color: var(--fg-2);
    text-decoration: none;
  }
  .sp-subactions :global(.sp-sublink:hover) {
    color: var(--lp-accent);
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  .sp-cite {
    flex: 0 1 auto;
    max-width: 100%;
  }
  .sp-cite[open] {
    flex: 1 1 100%;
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
  .sp-toc {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0.5rem 0 0.5rem;
    padding-top: 0.85rem;
    border-top: 1px solid var(--card-hair);
  }
  .sp-toc a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    min-width: 44px;
    padding: 0.2rem 0.85rem;
    box-sizing: border-box;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: var(--card);
    color: var(--fg-2);
    font: 500 0.85rem var(--lp-sans);
    text-decoration: none;
    transition: border-color 120ms ease, color 120ms ease;
  }
  .sp-toc a:hover {
    border-color: var(--lp-accent);
    color: var(--fg);
  }
  .sp-section,
  #sp-explore {
    scroll-margin-top: 5rem;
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
  .sp-explore-note {
    max-width: 44rem;
    margin: 0 0 1rem;
    color: var(--fg-2);
    font-size: 0.95rem;
  }
  .sp-explorer-wrap :global(.ex) {
    display: grid;
    gap: 1rem;
    padding: 1rem;
    background: var(--card);
    border: 1px solid var(--card-hair);
    border-radius: 6px;
  }
  .sp-explorer-wrap :global(.ex-controls) {
    display: grid;
    gap: 0.75rem 1.5rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
  }
  .sp-explorer-wrap :global(.ex-control) {
    display: grid;
    align-content: start;
    gap: 0.25rem;
    font-size: 0.92rem;
  }
  .sp-explorer-wrap :global(.ex-control label),
  .sp-explorer-wrap :global(.ex-group-label) {
    display: flex;
    justify-content: space-between;
    gap: 0.5rem;
    color: var(--fg);
    font-weight: 600;
  }
  .sp-explorer-wrap :global(.ex-control output) {
    font: 600 0.92rem var(--lp-mono);
    color: var(--accent-text, var(--lp-accent));
  }
  .sp-explorer-wrap :global(input[type='range']) {
    width: 100%;
    min-height: 44px;
    margin: 0;
    accent-color: var(--lp-accent);
  }
  .sp-explorer-wrap :global(.ex-chips) {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 0.4rem;
  }
  .sp-explorer-wrap :global(.ex-chip) {
    min-height: 44px;
    min-width: 44px;
    padding: 0.35rem 0.8rem;
    border: 1px solid var(--hair);
    border-radius: 999px;
    background: transparent;
    color: var(--fg);
    font: 500 0.88rem var(--lp-sans);
    cursor: pointer;
  }
  .sp-explorer-wrap :global(.ex-chip[aria-pressed='true']) {
    border-color: var(--lp-accent);
    background: var(--lp-accent-dim);
  }
  .sp-explorer-wrap :global(.ex-chip:focus-visible),
  .sp-explorer-wrap :global(input[type='range']:focus-visible) {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .sp-explorer-wrap :global(.ex-plots) {
    display: grid;
    gap: 1rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 20rem), 1fr));
  }
  .sp-explorer-wrap :global(.ex-plots figure) {
    margin: 0;
  }
  .sp-explorer-wrap :global(.ex-plots figcaption) {
    margin-top: 0.3rem;
    color: var(--fg-2);
    font-size: 0.85rem;
  }
  .sp-explorer-wrap :global(svg.ex-svg) {
    display: block;
    width: 100%;
    height: auto;
    overflow: visible;
    font: 11px var(--lp-sans);
  }
  .sp-explorer-wrap :global(.ex-svg text) {
    fill: var(--fg-2);
  }
  .sp-explorer-wrap :global(.ex-svg .ex-strong) {
    fill: var(--fg);
    font-weight: 600;
  }
  .sp-explorer-wrap :global(.ex-axis) {
    stroke: var(--fg-2);
    stroke-width: 1;
    fill: none;
  }
  .sp-explorer-wrap :global(.ex-grid) {
    stroke: var(--card-hair);
    stroke-width: 1;
    fill: none;
  }
  .sp-explorer-wrap :global(.ex-line) {
    fill: none;
    stroke-width: 2.25;
    stroke-linejoin: round;
    stroke-linecap: round;
  }
  .sp-explorer-wrap :global(.ex-dash) {
    stroke-dasharray: 6 4;
  }
  .sp-explorer-wrap :global(.ex-dot) {
    stroke-dasharray: 2 3;
  }
  .sp-explorer-wrap :global(.ex-c1) {
    stroke: var(--lp-accent);
    color: var(--lp-accent);
  }
  .sp-explorer-wrap :global(.ex-c2) {
    stroke: var(--dev, var(--lp-blue));
    color: var(--dev, var(--lp-blue));
  }
  .sp-explorer-wrap :global(.ex-c3) {
    stroke: var(--ok, var(--lp-green));
    color: var(--ok, var(--lp-green));
  }
  .sp-explorer-wrap :global(.ex-c4) {
    stroke: var(--fg-2);
    color: var(--fg-2);
  }
  .sp-explorer-wrap :global(.ex-fill) {
    fill: currentColor;
    stroke: none;
  }
  .sp-explorer-wrap :global(.ex-soft) {
    fill: currentColor;
    fill-opacity: 0.14;
    stroke: none;
  }
  .sp-explorer-wrap :global(.ex-solid) {
    fill: var(--card);
    stroke: var(--fg);
    stroke-width: 1.5;
  }
  .sp-explorer-wrap :global(.ex-readout) {
    display: grid;
    gap: 0.5rem 1rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 12rem), 1fr));
    margin: 0;
  }
  .sp-explorer-wrap :global(.ex-readout div) {
    display: grid;
    gap: 0.15rem;
    padding-left: 0.6rem;
    border-left: 3px solid var(--card-hair);
  }
  .sp-explorer-wrap :global(.ex-readout dt) {
    color: var(--fg-2);
    font-size: 0.82rem;
  }
  .sp-explorer-wrap :global(.ex-readout dd) {
    margin: 0;
    color: var(--fg);
    font: 600 1.05rem var(--lp-mono);
  }
  .sp-explorer-wrap :global(.ex-badge) {
    justify-self: start;
    padding: 0.2rem 0.6rem;
    border: 1px solid currentColor;
    border-radius: 3px;
    font: 600 0.88rem/1.4 var(--lp-sans);
  }
  .sp-explorer-wrap :global(.ex-badge.ex-c1) {
    color: var(--accent-text, var(--lp-accent));
  }
  .sp-explorer-wrap :global(.ex-legend) {
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem 1rem;
    margin: 0;
    padding: 0;
    list-style: none;
    color: var(--fg-2);
    font-size: 0.85rem;
  }
  .sp-explorer-wrap :global(.ex-legend li) {
    display: inline-flex;
    align-items: center;
    gap: 0.4rem;
  }
  .sp-explorer-wrap :global(.ex-legend svg) {
    width: 1.75rem;
    height: 0.75rem;
  }
  .sp-explorer-wrap :global(.ex-note) {
    margin: 0;
    color: var(--fg-2);
    font-size: 0.88rem;
    line-height: 1.5;
  }
  .sp-explorer-wrap :global(.ex-sr) {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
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
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 14rem), 1fr));
    align-items: stretch;
    gap: 0.75rem;
    margin-top: 2.5rem;
    padding-top: 1.25rem;
    border-top: 1px solid var(--card-hair);
  }
  .sp-pager :global(.sp-pager-card) {
    display: flex;
    flex-direction: column;
    justify-content: center;
    gap: 0.25rem;
    min-height: 44px;
    padding: 0.75rem 0.95rem;
    box-sizing: border-box;
    background: var(--card);
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    text-decoration: none;
    transition: border-color 120ms ease;
  }
  .sp-pager :global(.sp-pager-card:hover) {
    border-color: var(--lp-accent);
  }
  .sp-pager :global(.sp-pager-next) {
    text-align: end;
  }
  .sp-pager-kicker {
    font: 500 var(--rs-micro, 0.75rem) var(--lp-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--accent-text, var(--lp-accent));
  }
  .sp-pager-title {
    font-size: 0.9rem;
    line-height: 1.35;
    color: var(--fg);
  }
  .sp-pager-mid {
    display: flex;
    flex-direction: column;
    align-items: center;
    justify-content: center;
    gap: 0.1rem;
    font-size: 0.9rem;
  }
</style>
