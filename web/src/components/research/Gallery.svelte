<script lang="ts">
  import { ferrariCardCopy } from './ferrari2025/card';
  import { citation } from './catalogue';
  /**
   * /research: the experiments that run here first, then what is being built, then the
   * catalogue (research/papers.yaml, exported to papers.json and checked against Crossref in CI).
   */
  import catalog from '../../../../research/papers.json';
  import PublicLink from '../landing/PublicLink.svelte';
  import ResearchLink from './ResearchLink.svelte';
  import { isHttpUrl } from './urls';
  import { researchLocales } from '../../lib/i18n/research-routes';
  import { cardTitle } from './card-title';
  import { cardHook } from './card-hook';
  import { summaryEntryIn } from './catalogue-summaries';
  import FieldIcon from './FieldIcon.svelte';
  import { EXPERIMENTS, COMING_NEXT, SHOW_COMING_NEXT } from './experiments';
  import { rs, fieldName, statusName } from './i18n';
  import { publicI18n, tPublic } from '../../lib/i18n/store.svelte';
  import { PORTFOLIO_DOI, SOURCE_URL, STABILEO_PAPERS, TRACKS, archiveUrl, inTrack, paperNumber, partitionCatalogue, preprintBadge, type Track } from './stabileo-research';
  import { stabileoPaperPathOf } from '../../lib/research/stabileo-paper-pages';
  import { stabileoResearchIn } from './stabileo-research-i18n';

  type Paper = (typeof catalog.papers)[number];
  const ORDER = ['published-figures-compared', 'numerically-validated', 'implementation-in-progress', 'reference-reproduced', 'proposed'];
  const papers: Paper[] = [...catalog.papers].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || b.crossref.year - a.crossref.year);
  const byId = new Map(papers.map((p) => [p.id, p]));
  const run = EXPERIMENTS.map((e) => ({ e, p: byId.get(e.paperId)! })).filter((x) => x.p);
  const { stabileoPapers, externalCatalogue } = partitionCatalogue(papers.filter((p) => !EXPERIMENTS.some((e) => e.paperId === p.id)));

  let track = $state<Track | null>(null);
  const ownShown = $derived(inTrack(stabileoPapers, track));

  const fields = [...new Set(externalCatalogue.map((p) => p.area))];
  const statuses = [...new Set(externalCatalogue.map((p) => p.status))];
  let field = $state<string | null>(null);
  let status = $state<string | null>(null);
  const shown = $derived(externalCatalogue.filter((p) => (!field || p.area === field) && (!status || p.status === status)));
  let thumbFailed = $state<Record<string, boolean>>({});

  const base = import.meta.env.BASE_URL;
  const s = $derived(rs());
  const o = $derived(stabileoResearchIn(publicI18n.locale));
</script>

<section class="sec sec--ink rs-g">
  <div class="wrap rs-g-col">
    <header class="rs-g-head">
      <h1>{s.researchTitle}</h1>
      <p class="rs-g-lead">
        {s.galleryLead}
      </p>
      <p class="link-row"><PublicLink to="/paper" class="link-arrow">{tPublic('landing.navPaper')}{' · JAIE 2026'}</PublicLink></p>
      <p class="rs-g-note"><strong>{s.notDesign}.</strong> {s.galleryDisclaimer} <a href="https://github.com/lambdaclass/stabileo/blob/main/research/CONTRIBUTING.md" rel="noreferrer" target="_blank">{"CONTRIBUTING.md"}</a>.</p>
    </header>

    <h2 class="rs-g-h2">{s.runIt}</h2>
    <ul class="rs-g-run">
      {#each run as { e, p } (e.paperId)}
        {@const languages = researchLocales(e.path)}
        <li class="rs-g-runcard">
          <ResearchLink to={e.path} class="rs-g-thumb" aria-label={cardTitle(e)}>
            {#if e.thumbnail && !thumbFailed[e.paperId]}
              <img src="{base}{e.thumbnail}" width="640" height="400" loading="lazy" decoding="async" alt="" onerror={() => (thumbFailed = { ...thumbFailed, [e.paperId]: true })} />
            {:else}
              <span class="rs-g-thumb-icon"><FieldIcon field={p.area} size={96} /></span>
            {/if}
          </ResearchLink>
          <div class="rs-g-runbody">
            <div class="rs-g-meta"><span>{fieldName(p.area)}</span><span class="rs-g-status rs-g-{p.status}">{statusName(p.status)}</span><span class="rs-g-status rs-g-interactive">{statusName('interactive')}</span></div>
            <h3><ResearchLink to={e.path}>{cardTitle(e)}</ResearchLink></h3>
            <p class="rs-g-hook">{cardHook(e)}</p>
            {#if s.onlyEnglish && !languages.includes(publicI18n.locale)}
              <p>{languages.length === 1 ? s.onlyEnglish : s.opensInEnglish}</p>
            {/if}
            <p class="rs-g-by" lang="en">{p.crossref.title}. {citation(p)}.</p>
            <div class="rs-g-actions">
              <ResearchLink to={e.path} class="btn btn-primary btn-sm">{s.readRun}</ResearchLink>
              <a class="btn btn-ghost btn-sm" href="https://doi.org/{p.doi}" rel="noreferrer" target="_blank">{s.paper} ↗</a>
              {#if isHttpUrl(e.code)}<a class="btn btn-ghost btn-sm" href={e.code} rel="noreferrer" target="_blank">{s.code} ↗</a>{/if}
              {#if e.editor}<ResearchLink to="{e.path}#edit" class="btn btn-ghost btn-sm">{s.editInStabileo}</ResearchLink>{/if}
            </div>
          </div>
        </li>
      {/each}
    </ul>

    {#if SHOW_COMING_NEXT && COMING_NEXT.length}
      <h2 class="rs-g-h2">{s.comingNext}</h2>
      <ul class="rs-g-next">
        {#each COMING_NEXT as c (c.name)}
          <li><FieldIcon field={c.field} size={36} /><div><span class="rs-g-tag">{s.inProgress}</span><br /><strong>{c.name}</strong><br /><span class="rs-g-by">{c.note}</span></div></li>
        {/each}
      </ul>
    {/if}

    <section id="stabileo-research" class="rs-g-own" aria-labelledby="stabileo-research-title">
      <h2 class="rs-g-h2" id="stabileo-research-title">{o.title}</h2>
      <p class="rs-g-own-lead">{o.lead}</p>
      <div class="rs-g-actions">
        <a class="btn btn-primary btn-sm" href="https://doi.org/{PORTFOLIO_DOI}" rel="noreferrer" target="_blank">{o.portfolio} · {"doi:"}{PORTFOLIO_DOI} ↗</a>
        <a class="btn btn-ghost btn-sm" href={SOURCE_URL} rel="noreferrer" target="_blank">{o.source} ↗</a>
        <PublicLink to="/blog/nineteen-papers-verified-structural-engineering" class="btn btn-ghost btn-sm">{o.overview} →</PublicLink>
      </div>
      <div class="rs-g-filters">
        <div role="group" aria-label={o.track}>
          <span class="rs-g-flabel">{o.track}</span>
          <button class:on={track === null} aria-pressed={track === null} onclick={() => (track = null)}>{s.all} ({stabileoPapers.length})</button>
          {#each TRACKS as t (t)}<button class:on={track === t} aria-pressed={track === t} onclick={() => (track = t)}>{o.tracks[t]} ({inTrack(stabileoPapers, t).length})</button>{/each}
        </div>
      </div>
      <ul class="rs-g-own-list">
        {#each ownShown as p (p.id)}
          {@const t = STABILEO_PAPERS[p.id].track}
          {@const files = archiveUrl(p)}
          {@const page = stabileoPaperPathOf(p.id)}
          {@const badge = preprintBadge(p)}
          <li class="rs-g-card rs-g-own-card" data-track={t}>
            <span class="rs-g-own-no">{paperNumber(p.id)}</span>
            <div>
              <div class="rs-g-meta"><span class="rs-g-own-track rs-g-own-{t}">{o.tracks[t]}</span><span>{fieldName(p.area)} · {p.crossref.year}</span><span class="rs-g-status rs-g-{badge}">{o[badge]}</span></div>
              <h3 lang="en">{#if page}<ResearchLink to={page}>{p.crossref.title}</ResearchLink>{:else}{p.crossref.title}{/if}</h3>
              <p class="rs-g-by" lang="en">{citation(p)}</p>
              <div class="rs-g-actions rs-g-own-links">
                <a href="https://doi.org/{p.doi}" rel="noreferrer" target="_blank" lang="en">{"doi:"}{p.doi}</a>
                {#if files}<a href={files} rel="noreferrer" target="_blank">{o.files} ↗</a>{/if}
                {#if page}<ResearchLink to={page} class="rs-g-own-page">{o.plainSummary} →</ResearchLink>{/if}
              </div>
              {#if p.summary && p.summary_source}
                {@const sum = summaryEntryIn(p, publicI18n.locale)}
                <p class="rs-g-sum" lang={sum.lang}>{sum.text}</p>
                <p class="rs-g-by">{s.summaryIntro} {s.sourceLabel[p.summary_source as keyof typeof s.sourceLabel] ?? ''}.</p>
              {/if}
            </div>
          </li>
        {/each}
      </ul>
    </section>

    <h2 class="rs-g-h2">{s.catalog}</h2>
    <div class="rs-g-filters">
      <div role="group" aria-label={s.field}>
        <span class="rs-g-flabel">{s.field}</span>
        <button class:on={field === null} aria-pressed={field === null} onclick={() => (field = null)}>{s.all}</button>
        {#each fields as f (f)}<button class:on={field === f} aria-pressed={field === f} onclick={() => (field = f)}>{fieldName(f)}</button>{/each}
      </div>
      {#if statuses.length > 1}
        <div role="group" aria-label={s.status}>
          <span class="rs-g-flabel">{s.status}</span>
          <button class:on={status === null} aria-pressed={status === null} onclick={() => (status = null)}>{s.all}</button>
          {#each statuses as st (st)}<button class:on={status === st} aria-pressed={status === st} onclick={() => (status = st)}>{statusName(st)}</button>{/each}
        </div>
      {/if}
    </div>
    <ul class="rs-g-list">
      {#each shown as p (p.id)}
        <li class="rs-g-card">
          <FieldIcon field={p.area} size={28} />
          <div>
            <div class="rs-g-meta"><span>{fieldName(p.area)} · {p.crossref.year}</span><span class="rs-g-status rs-g-{p.status}">{statusName(p.status)}</span></div>
            <h3 lang="en">{p.crossref.title}</h3>
            <p class="rs-g-by" lang="en">{citation(p)} · <a href="https://doi.org/{p.doi}" rel="noreferrer" target="_blank">{"doi:"}{p.doi}</a></p>
            {#if p.summary && p.summary_source}
              {@const sum = summaryEntryIn(p, publicI18n.locale)}
              <p class="rs-g-sum" lang={sum.lang}>{sum.text}</p>
              <p class="rs-g-by">{s.summaryIntro} {s.sourceLabel[p.summary_source as keyof typeof s.sourceLabel] ?? ''}.</p>
            {/if}
            {#if p.id === 'ferrari-2025'}
              <p><PublicLink to="/research/stability/ferrari-sigmund-2025">{ferrariCardCopy().title}</PublicLink></p>
            {/if}
            {#if p.code.length}
              <p class="rs-g-by">{s.code}: {#each p.code as c, i (c.url)}{i ? ', ' : ''}{#if isHttpUrl(c.url)}<a href={c.url} rel="noreferrer" target="_blank">{c.url.replace('https://github.com/', '')}</a>{:else}{c.url}{/if} ({c.license === 'none' ? s.noLicence : c.license}){/each}</p>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
    <p class="rs-g-suggest">
      <a href="https://github.com/lambdaclass/stabileo/issues/new?template=research-paper.yml&labels=research-paper" rel="noreferrer" target="_blank">{s.suggest}</a>
    </p>
  </div>
</section>

<style>
  .rs-g :global(a:link), .rs-g :global(a:visited) { color: var(--fg); }
  .rs-g :global(a:hover) { color: var(--lp-accent); }
  .rs-g :global(a.btn-primary:link), .rs-g :global(a.btn-primary:visited) { color: var(--lp-paper-2); }

  .rs-g {
    padding-top: clamp(4.5rem, 8vw, 6rem);
    padding-bottom: 4rem;
  }
  .rs-g-col {
    max-width: 68rem;
  }
  h1 {
    font-family: var(--lp-display);
    font-size: clamp(2.2rem, 5vw, 3.2rem);
    color: var(--fg);
    margin: 0 0 0.75rem;
  }
  .rs-g-lead {
    font-size: 1.1rem;
    color: var(--fg);
    max-width: 52rem;
  }
  .rs-g-note {
    color: var(--fg-2);
    font-size: 0.95rem;
  }
  a {
    color: inherit;
  }
  .rs-g-h2 {
    font-family: var(--lp-display);
    color: var(--fg);
    font-size: 1.4rem;
    margin: 2.5rem 0 1rem;
  }
  ul {
    list-style: none;
    padding: 0;
    margin: 0;
  }
  .rs-g-runcard {
    display: grid;
    gap: 1.25rem;
    background: var(--card);
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    overflow: hidden;
  }
  @media (min-width: 52rem) {
    .rs-g-runcard {
      grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    }
  }
  .rs-g-runcard :global(.rs-g-thumb) {
    display: block;
    background: #0f1e2b;
    aspect-ratio: 16 / 10;
  }
  @media (min-width: 52rem) {
    .rs-g-runcard :global(.rs-g-thumb) {
      aspect-ratio: auto;
      height: 100%;
      min-height: 16rem;
    }
  }
  .rs-g-runcard img {
    width: 100%;
    height: 100%;
    object-fit: contain;
    display: block;
  }
  .rs-g-thumb-icon {
    display: grid;
    place-items: center;
    height: 100%;
  }
  .rs-g-runbody {
    min-width: 0;
    overflow-wrap: anywhere;
    padding: 1.25rem 1.25rem 1.25rem 0.25rem;
    color: var(--fg);
  }
  @media (max-width: 52rem) {
    .rs-g-runbody {
    min-width: 0;
    overflow-wrap: anywhere;
      padding: 0 1.25rem 1.25rem;
    }
  }
  .rs-g-runbody h3 {
    font-family: var(--lp-display);
    font-size: 1.5rem;
    line-height: 1.2;
    margin: 0.4rem 0 0.6rem;
  }
  .rs-g-runbody h3 :global(a) {
    color: var(--fg);
    text-decoration: none;
    color: var(--fg);
  }
  .rs-g-runbody h3 :global(a:hover) {
    color: var(--lp-accent, #e5482a);
  }
  .rs-g-runbody h3 :global(a:hover) {
    text-decoration: underline;
    text-underline-offset: 3px;
  }
  .rs-g-hook {
    font-size: 1rem;
  }
  .rs-g-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-top: 1rem;
  }
  .rs-g-soon {
    font-size: 0.8rem;
    color: var(--fg-2);
  }
  .rs-g-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: flex-start;
    gap: 1rem;
    font: 500 var(--rs-micro) var(--lp-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .rs-g-status {
    border: 1px solid var(--hair);
    border-radius: 3px;
    padding: 0 0.4rem;
    white-space: normal;
    max-width: 100%;
    overflow-wrap: anywhere;
  }
  .rs-g-numerically-validated,
  .rs-g-interactive,
  .rs-g-published-figures-compared {
    color: var(--ok);
    border-color: var(--ok);
  }
  .rs-g-next {
    display: grid;
    gap: 0.75rem;
  }
  @media (min-width: 52rem) {
    .rs-g-next {
      grid-template-columns: 1fr 1fr;
    }
  }
  .rs-g-next li {
    display: flex;
    gap: 0.75rem;
    align-items: center;
    border: 1px dashed var(--hair);
    border-radius: 6px;
    padding: 0.75rem 1rem;
    color: var(--fg);
  }
  .rs-g-tag {
    white-space: nowrap;
    display: inline-block;
    font: 500 0.8125rem var(--st-sans);
    color: #d9a441;
    border: 1px solid #d9a441;
    border-radius: 3px;
    padding: 0 0.3rem;
  }
  .rs-g-filters {
    display: grid;
    gap: 0.5rem;
    margin-bottom: 1rem;
  }
  .rs-g-filters div {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    align-items: center;
  }
  .rs-g-flabel {
    font: var(--rs-ui) var(--st-sans);
    color: var(--fg-2);
    min-width: 4rem;
  }
  .rs-g-filters button {
    min-height: 44px;
    min-width: 44px;
    font: 13px var(--lp-sans);
    border: 1px solid var(--hair);
    background: transparent;
    color: var(--fg);
    border-radius: 3px;
    padding: 0.25rem 0.55rem;
    cursor: pointer;
  }
  .rs-g-filters button.on {
    background: var(--fg);
    color: var(--bg);
  }
  .rs-g-list {
    display: grid;
    gap: 0;
  }
  .rs-g-card {
    display: grid;
    grid-template-columns: 28px minmax(0, 1fr);
    gap: 0.75rem;
    border-bottom: 1px solid var(--card-hair);
    padding: 0.6rem 0.25rem;
    color: var(--fg);
  }
  .rs-g-card h3 {
    font-size: 0.95rem;
    font-weight: 500;
    line-height: 1.35;
    margin: 0.2rem 0;
  }
  .rs-g-own {
    margin: 3rem 0 1rem;
    padding: 1.5rem 1.25rem 0.75rem;
    background: var(--card);
    border: 1px solid var(--card-hair);
    border-top: 3px solid var(--lp-accent);
    border-radius: 6px;
  }
  .rs-g-own .rs-g-h2 {
    margin-top: 0;
  }
  .rs-g-own-lead {
    color: var(--fg);
    font-size: 1rem;
    max-width: 52rem;
    margin: 0 0 0.5rem;
  }
  .rs-g-own .rs-g-actions {
    margin: 0 0 1.25rem;
  }
  .rs-g-own .rs-g-actions :global(.btn) {
    white-space: normal;
    overflow-wrap: anywhere;
    line-height: 1.25;
  }
  .rs-g-own-list {
    display: grid;
  }
  .rs-g-own-card {
    grid-template-columns: 2rem minmax(0, 1fr);
  }
  .rs-g-own-card:last-child {
    border-bottom: 0;
  }
  .rs-g-own .rs-g-own-links {
    gap: 0.4rem;
    margin: 0.35rem 0 0.2rem;
  }
  .rs-g-own-links :global(a) {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    min-inline-size: 44px;
    min-block-size: 44px;
    box-sizing: border-box;
    padding: 0 0.65rem;
    border: 1px solid var(--hair);
    border-radius: 3px;
    font: 0.8125rem var(--lp-sans);
    text-decoration: none;
    overflow-wrap: anywhere;
  }
  .rs-g-own-links :global(a:hover) {
    border-color: currentColor;
  }
  .rs-g-own-links :global(a.rs-g-own-page) {
    border-color: var(--lp-accent);
  }
  .rs-g-own-card h3 :global(a) {
    color: var(--fg);
    text-underline-offset: 3px;
  }
  .rs-g-own-no {
    font: 600 0.95rem/1.6 var(--lp-mono);
    color: var(--lp-accent);
  }
  .rs-g-own-track {
    border-left: 3px solid var(--fg-2);
    padding-left: 0.4rem;
    color: var(--fg);
  }
  .rs-g-own-math {
    border-left-color: var(--lp-accent);
  }
  .rs-g-suggest {
    margin-top: 2rem;
    color: var(--fg-2);
  }
  .rs-g-by {
    color: var(--fg-2);
    font-size: 0.86rem;
    margin: 0.2rem 0;
  }
  .rs-g-sum {
    font-size: 0.92rem;
    margin: 0.4rem 0 0.2rem;
  }
</style>
