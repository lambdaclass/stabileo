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
  import { LEAN_URL, PORTFOLIO_DOI, STABILEO_PAPERS, TRACKS, archiveUrl, displayTitle, hasExplorer, inTrack, paperNumber, partitionCatalogue, preprintBadge, thumbOf, type Track } from './stabileo-research';
  import { stabileoPaperPathOf } from '../../lib/research/stabileo-paper-pages';
  import { stabileoResearchIn } from './stabileo-research-i18n';
  import { GALLERY_TABS, hashOfTab, tabAfterKey, tabOfHash, type GalleryTab } from './gallery-tabs';
  import { onMount, tick } from 'svelte';
  import { PDF_HREF, ORIGINAL_PDF_HREF } from '../../lib/paper/pdfs';
  import { NO_RESEARCH_QUERY, decades, isDefaultResearchQuery, searchResearch, type ResearchQuery, type Searchable } from './gallery-search';
  import { searchStrings } from './search-i18n';

  type Paper = (typeof catalog.papers)[number];
  const ORDER = ['published-figures-compared', 'numerically-validated', 'implementation-in-progress', 'reference-reproduced', 'proposed'];
  const papers: Paper[] = [...catalog.papers].sort((a, b) => ORDER.indexOf(a.status) - ORDER.indexOf(b.status) || b.crossref.year - a.crossref.year);
  const byId = new Map(papers.map((p) => [p.id, p]));
  const run = EXPERIMENTS.map((e) => ({ e, p: byId.get(e.paperId)! })).filter((x) => x.p);
  const { stabileoPapers, externalCatalogue } = partitionCatalogue(papers.filter((p) => !EXPERIMENTS.some((e) => e.paperId === p.id)));

  let query = $state<ResearchQuery>({ ...NO_RESEARCH_QUERY });
  let searchInput = $state<HTMLInputElement>();
  const filtering = $derived(!isDefaultResearchQuery(query));
  const q = $derived(searchStrings());
  const paperText = (p: Paper) => [p.crossref.title, ...p.crossref.authors, p.crossref.venue ?? '', p.doi, p.area, fieldName(p.area), statusName(p.status), ...(p.keywords ?? [])];
  const runView = ({ e, p }: (typeof run)[number]): Searchable => ({ id: p.id, title: cardTitle(e), year: p.crossref.year, field: p.area, statuses: [p.status, 'interactive'], text: [cardHook(e), ...paperText(p)] });
  const paperView = (p: Paper): Searchable => ({ id: p.id, title: displayTitle(p.crossref.title), year: p.crossref.year, field: p.area, statuses: hasExplorer(p.id) ? [p.status, 'interactive'] : [p.status], text: [p.summary ?? '', ...paperText(p)] });
  const everyPaper = [...run.map(({ p }) => p), ...externalCatalogue, ...stabileoPapers];
  const fieldOptions = [...new Set(everyPaper.map((p) => p.area))].map((f) => [f, everyPaper.filter((p) => p.area === f).length] as const).sort((a, b) => b[1] - a[1]);
  const statusOptions = [...ORDER.filter((st) => everyPaper.some((p) => p.status === st)), 'interactive'];
  const decadeOptions = decades(everyPaper.map((p) => p.crossref.year));
  const runShown = $derived(searchResearch(run, runView, query));
  const shown = $derived(searchResearch(externalCatalogue, paperView, query));

  let track = $state<Track | null>(null);
  let interactiveOnly = $state(false);
  const ownInteractiveCount = stabileoPapers.filter((p) => hasExplorer(p.id)).length;
  const ownShown = $derived(searchResearch(inTrack(stabileoPapers, track).filter((p) => !interactiveOnly || hasExplorer(p.id)), paperView, query));
  const literatureCount = $derived(runShown.length + shown.length);
  const ownCount = $derived(ownShown.length);
  const fill = (template: string, n: number | string) => template.replace(/\{(n|decade)\}/g, String(n));
  let thumbFailed = $state<Record<string, boolean>>({});

  const base = import.meta.env.BASE_URL;
  const s = $derived(rs());
  const o = $derived(stabileoResearchIn(publicI18n.locale));

  const PANELS: Record<GalleryTab, string> = { own: 'original-research', literature: 'literature' };
  let activeTab = $state<GalleryTab>('literature');

  function select(tab: GalleryTab) {
    activeTab = tab;
    history.replaceState(history.state, '', hashOfTab(tab) || location.pathname + location.search);
  }

  function onTabKey(event: KeyboardEvent) {
    const tab = tabAfterKey(activeTab, event.key);
    if (!tab) return;
    event.preventDefault();
    select(tab);
    document.getElementById(`research-tab-${tab}`)?.focus();
  }

  const TAB_ROOT_HASHES = new Set(['#stabileo-research', '#original-research', '#original']);

  async function followHash() {
    activeTab = tabOfHash(location.hash);
    if (!location.hash) return;
    await tick();
    if (TAB_ROOT_HASHES.has(location.hash)) {
      const resetTop = () => {
        document.querySelector<HTMLElement>('.landing')?.scrollTo({ top: 0, behavior: 'auto' });
        window.scrollTo({ top: 0, behavior: 'auto' });
      };
      resetTop();
      requestAnimationFrame(resetTop);
      return;
    }
    document.getElementById(decodeURIComponent(location.hash.slice(1)))?.scrollIntoView();
  }

  onMount(() => {
    const early = document.querySelector<HTMLInputElement>('#prerender [data-testid="research-search"]');
    if (early?.value) query.text = early.value;
    if (early && document.activeElement === early) requestAnimationFrame(() => searchInput?.focus());
    followHash();
    addEventListener('hashchange', followHash);
    return () => removeEventListener('hashchange', followHash);
  });
</script>

<section class="sec sec--ink rs-g">
  <div class="wrap rs-g-col">
    <header class="rs-g-head">
      <h1>{s.researchTitle}</h1>
      <p class="rs-g-lead">
        {s.galleryLead}
      </p>
      <p class="link-row">
        <PublicLink to="/paper" class="link-arrow">{tPublic('landing.navPaper')}{' · JAIE 2026'}</PublicLink>
        <ResearchLink to="/autoresearch" class="link-arrow">{tPublic('landing.navAutoresearch')}</ResearchLink>
      </p>
      <p class="rs-g-note"><strong>{s.notDesign}.</strong> {s.galleryDisclaimer} <a href="https://github.com/lambdaclass/stabileo/blob/main/research/CONTRIBUTING.md" rel="noreferrer" target="_blank">{"CONTRIBUTING.md"}</a>.</p>
    </header>

    <div class="blog-tools rs-g-tools" role="search" aria-label={q.label} data-testid="research-tools">
      <label class="bt-search">
        <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
        <span class="sr-only">{q.label}</span>
        <input type="search" bind:this={searchInput} bind:value={query.text} placeholder={q.placeholder} data-testid="research-search" />
      </label>
      <select bind:value={query.field} aria-label={q.field} data-testid="research-field">
        <option value="">{q.allFields}</option>
        {#each fieldOptions as [f, n] (f)}<option value={f}>{fieldName(f)} ({n})</option>{/each}
      </select>
      <select bind:value={query.status} aria-label={q.status} data-testid="research-status">
        <option value="">{q.anyStatus}</option>
        {#each statusOptions as st (st)}<option value={st}>{statusName(st)}</option>{/each}
      </select>
      <select bind:value={query.decade} aria-label={q.period} data-testid="research-decade">
        <option value="">{q.anyPeriod}</option>
        {#each decadeOptions as [d, n] (d)}<option value={d}>{fill(q.decade, d)} ({n})</option>{/each}
      </select>
      <select bind:value={query.order} aria-label={q.sort} data-testid="research-order">
        <option value="curated">{q.curated}</option>
        <option value="newest">{q.newest}</option>
        <option value="oldest">{q.oldest}</option>
        <option value="title">{q.title}</option>
      </select>
    </div>
    {#if filtering}
      <p class="bt-count rs-g-count" aria-live="polite" data-testid="research-count">
        {fill((activeTab === 'own' ? ownCount : literatureCount) === 1 ? q.resultsOne : q.resultsMany, activeTab === 'own' ? ownCount : literatureCount)}
        {#if (activeTab === 'own' ? literatureCount : ownCount) > 0}<button type="button" class="bt-clear rs-g-other" onclick={() => select(activeTab === 'own' ? 'literature' : 'own')}>{fill(q.otherTab, activeTab === 'own' ? literatureCount : ownCount)}</button>{/if}
        <button type="button" class="bt-clear" onclick={() => (query = { ...NO_RESEARCH_QUERY })} data-testid="research-clear">{q.clear}</button>
      </p>
    {/if}

    <div class="rs-g-tabs" role="tablist" aria-label={o.tabsLabel}>
      {#each GALLERY_TABS as tab (tab)}
        <button
          type="button"
          role="tab"
          id="research-tab-{tab}"
          class="rs-g-tab"
          aria-selected={activeTab === tab}
          aria-controls={PANELS[tab]}
          tabindex={activeTab === tab ? 0 : -1}
          onclick={() => select(tab)}
          onkeydown={onTabKey}
        >
          {#if tab === 'own'}
            <span class="rs-g-tab-name">{o.tabOwn} ({filtering ? ownCount : stabileoPapers.length + 1})</span>
            <span class="rs-g-tab-note">{o.tabOwnNote.replace('{n}', String(stabileoPapers.length))}</span>
          {:else}
            <span class="rs-g-tab-name">{o.tabLiterature} ({filtering ? literatureCount : o.tabLiteratureCount.replace('{n}', String(run.length))})</span>
            <span class="rs-g-tab-note">{o.tabCatalogueNote.replace('{n}', String(externalCatalogue.length))}</span>
          {/if}
        </button>
      {/each}
    </div>

    <div role="tabpanel" id={PANELS.literature} class="rs-g-panel" aria-labelledby="research-tab-literature" hidden={activeTab !== 'literature'}>
      {#if runShown.length}<h2 class="rs-g-h2" id="benchmarks">{s.runIt}</h2>{/if}
      <ul class="rs-g-run">
        {#each runShown as { e, p } (e.paperId)}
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

      {#if SHOW_COMING_NEXT && COMING_NEXT.length && !filtering}
        <h2 class="rs-g-h2">{s.comingNext}</h2>
        <ul class="rs-g-next">
          {#each COMING_NEXT as c (c.name)}
            <li><FieldIcon field={c.field} size={36} /><div><span class="rs-g-tag">{s.inProgress}</span><br /><strong>{c.name}</strong><br /><span class="rs-g-by">{c.note}</span></div></li>
          {/each}
        </ul>
      {/if}

      {#if shown.length}<h2 class="rs-g-h2" id="catalogue">{s.catalog}</h2>{/if}
      {#if filtering && !literatureCount}<p class="bt-empty" data-testid="research-empty">{q.noMatch}</p>{/if}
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

    <div role="tabpanel" id={PANELS.own} class="rs-g-panel" aria-labelledby="research-tab-own" hidden={activeTab !== 'own'}>
      <section id="stabileo-research" class="rs-g-own" aria-labelledby="stabileo-research-title">
        <h2 class="rs-g-h2 sr-only" id="stabileo-research-title">{o.title}</h2>
        <article class="rs-g-jaie" aria-labelledby="jaie-2026-title">
          <span class="rs-g-jaie-badge">{o.jaieBadge}</span>
          <h3 id="jaie-2026-title" lang="en"><PublicLink to="/paper">{'Developing a structural calculation agent on top of a verified solver'}</PublicLink></h3>
          <p class="rs-g-by">{'Bautista Chesta, Raúl Bertero, Federico Carrone, Diego Kingston · FIUBA & Stabileo · 2026'}</p>
          <p class="rs-g-jaie-sum">{o.jaieSummary}</p>
          <div class="rs-g-actions rs-g-quiet">
            <PublicLink to="/paper" class="btn btn-primary btn-sm">{o.jaieRead} →</PublicLink>
            <a href={PDF_HREF} download>{o.jaiePdf} ↓</a>
            <a href={ORIGINAL_PDF_HREF} download>{o.jaieOriginal} ↓</a>
            <PublicLink to="/blog/jaie-2026-talk">{o.jaieTalk} →</PublicLink>
          </div>
        </article>
        <article class="rs-g-auto" aria-labelledby="autoresearch-title">
          <h3 id="autoresearch-title"><ResearchLink to="/autoresearch">{tPublic('landing.navAutoresearch')} →</ResearchLink></h3>
          <p>{o.codesAuditLead}</p>
        </article>
        <div class="rs-g-portfolio">
          <p class="rs-g-portfolio-title">{o.papersHeading.replace('{n}', String(stabileoPapers.length))}</p>
          <p class="rs-g-own-lead">{o.lead}</p>
          <div class="rs-g-actions rs-g-quiet">
            <a href="https://doi.org/{PORTFOLIO_DOI}" rel="noreferrer" target="_blank">{o.portfolio} ↗</a>
            <a href={LEAN_URL} rel="noreferrer" target="_blank">{o.source} ↗</a>
            <PublicLink to="/blog/nineteen-papers-verified-structural-engineering">{o.overview} →</PublicLink>
          </div>
        </div>
        <div class="rs-g-filters rs-g-segments">
          <div role="group" aria-label={o.track}>
            <button type="button" class:on={track === null} aria-pressed={track === null} onclick={() => (track = null)}>{s.all} ({stabileoPapers.length})</button>
            {#each TRACKS as t (t)}<button type="button" class:on={track === t} aria-pressed={track === t} onclick={() => (track = t)}>{o.tracks[t]} ({inTrack(stabileoPapers, t).length})</button>{/each}
            <span class="rs-g-fsep" aria-hidden="true"></span>
            <button type="button" class="rs-g-interactive-toggle" class:on={interactiveOnly} aria-pressed={interactiveOnly} onclick={() => (interactiveOnly = !interactiveOnly)}>{statusName('interactive')} ({ownInteractiveCount})</button>
          </div>
        </div>
        {#if filtering && !ownCount}<p class="bt-empty">{q.noMatch}</p>{/if}
        <ul class="rs-g-own-list">
          {#each ownShown as p (p.id)}
            {@const t = STABILEO_PAPERS[p.id].track}
            {@const files = archiveUrl(p)}
            {@const page = stabileoPaperPathOf(p.id)}
            {@const badge = preprintBadge(p)}
            {@const figure = `${base}screenshots/stabileo-papers/${thumbOf(p.id)}-800.webp`}
            <li class="rs-g-card rs-g-own-card" data-track={t}>
              {#if page}
                <ResearchLink to={page} class="rs-g-own-thumb" tabindex={-1} aria-hidden="true"><img src={figure} width="800" height="360" loading="lazy" decoding="async" alt="" /></ResearchLink>
              {:else}
                <span class="rs-g-own-thumb"><img src={figure} width="800" height="360" loading="lazy" decoding="async" alt="" /></span>
              {/if}
              <div class="rs-g-own-body">
                <div class="rs-g-meta rs-g-own-meta"><span class="rs-g-own-no">{paperNumber(p.id)}</span><span>{fieldName(p.area)}</span><span class="rs-g-status rs-g-{badge}">{o[badge]}</span>{#if hasExplorer(p.id)}<span class="rs-g-status rs-g-interactive">{statusName('interactive')}</span>{/if}</div>
                <h3 lang="en">{#if page}<ResearchLink to={page}>{displayTitle(p.crossref.title)}</ResearchLink>{:else}{displayTitle(p.crossref.title)}{/if}</h3>
                {#if p.summary && p.summary_source}
                  {@const sum = summaryEntryIn(p, publicI18n.locale)}
                  <p class="rs-g-sum" lang={sum.lang}>{sum.text}</p>
                {/if}
                <div class="rs-g-actions rs-g-quiet rs-g-own-links">
                  {#if page}<ResearchLink to={page} class="rs-g-own-page">{o.plainSummary} →</ResearchLink>{/if}
                  <a href="https://doi.org/{p.doi}" rel="noreferrer" target="_blank" lang="en">{"doi:"}{p.doi} ↗</a>
                  {#if files}<a href={files} rel="noreferrer" target="_blank">{o.files} ↗</a>{/if}
                </div>
              </div>
            </li>
          {/each}
        </ul>
      </section>
    </div>
  </div>
</section>

<style>
  .rs-g :global(a:link), .rs-g :global(a:visited) { color: var(--fg); }
  .rs-g :global(a:hover) { color: var(--lp-accent); }
  .rs-g :global(a.btn-primary:link), .rs-g :global(a.btn-primary:visited) { color: var(--lp-paper-2); }
  .rs-g :global(.link-row a.link-arrow) {
    gap: 0.35em;
    min-width: 44px;
  }

  .rs-g {
    padding-top: clamp(4.5rem, 8vw, 6rem);
    padding-bottom: 4rem;
  }
  .rs-g > .rs-g-col {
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

  .rs-g-tabs {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0 clamp(1.25rem, 4vw, 3rem);
    margin: 2.5rem 0 0;
    border-bottom: 1px solid var(--card-hair);
  }
  @media (min-width: 40rem) {
    .rs-g-tabs {
      grid-template-columns: repeat(2, minmax(0, max-content));
    }
  }
  .rs-g-tab {
    display: grid;
    align-content: end;
    gap: 0.3rem;
    min-width: 44px;
    min-height: 44px;
    margin-bottom: -1px;
    padding: 0.5rem 0 0.85rem;
    font: inherit;
    text-align: start;
    hyphens: auto;
    overflow-wrap: anywhere;
    color: var(--fg-2);
    background: transparent;
    border: 0;
    border-bottom: 2px solid transparent;
    cursor: pointer;
    transition: color 120ms ease, border-color 120ms ease;
  }
  .rs-g-tab:hover {
    color: var(--fg);
  }
  .rs-g-tab[aria-selected='true'] {
    color: var(--fg);
    border-bottom-color: var(--lp-accent);
  }
  .rs-g-tab:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .rs-g-tab-name {
    font: 600 clamp(1.05rem, 2.2vw, 1.25rem) / 1.25 var(--lp-display);
  }
  .rs-g-tab-note {
    font: 400 var(--rs-micro) / 1.35 var(--lp-mono);
    letter-spacing: 0.06em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  @media (prefers-reduced-motion: reduce) {
    .rs-g-tab {
      transition: none;
    }
  }
  .rs-g-panel > .rs-g-h2:first-child {
    margin-top: 2.5rem;
  }

  .rs-g-meta {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.4rem 1rem;
    font: 500 var(--rs-micro) var(--lp-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .rs-g-status {
    border: 1px solid var(--hair);
    border-radius: 3px;
    padding: 0 0.4rem;
    max-width: 100%;
    overflow-wrap: anywhere;
  }
  .rs-g-numerically-validated,
  .rs-g-interactive,
  .rs-g-published-figures-compared {
    color: var(--ok);
    border-color: var(--ok);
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

  .rs-g-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem;
    margin-top: 1rem;
  }
  .rs-g-quiet {
    gap: 0 1.5rem;
  }
  .rs-g-quiet > :global(a:not(.btn)) {
    display: inline-flex;
    align-items: center;
    min-width: 44px;
    min-height: 44px;
    font: 500 0.875rem var(--lp-sans);
    text-decoration: none;
    overflow-wrap: anywhere;
  }
  .rs-g-quiet > :global(a:not(.btn):hover) {
    text-decoration: underline;
    text-underline-offset: 4px;
  }
  .rs-g-actions > :global(.btn) {
    min-height: 44px;
    box-sizing: border-box;
  }
  .rs-g-quiet > :global(.btn) {
    margin-inline-end: 0.25rem;
  }

  .rs-g-own {
    margin: 2.5rem 0 1rem;
  }
  .rs-g-jaie {
    margin: 0 0 3.5rem;
    padding: clamp(1.1rem, 4vw, 1.5rem) clamp(1.1rem, 4vw, 1.75rem);
    background: var(--card);
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    color: var(--fg);
  }
  .rs-g-jaie-badge {
    font: 500 var(--rs-micro) / 1.4 var(--lp-mono);
    letter-spacing: 0.1em;
    text-transform: uppercase;
    color: var(--accent-text);
  }
  .rs-g-jaie h3 {
    font: 600 clamp(1.4rem, 2.8vw, 1.9rem) / 1.2 var(--lp-display);
    margin: 0.6rem 0 0.5rem;
    text-wrap: balance;
  }
  .rs-g-jaie h3 :global(a),
  .rs-g-own-card h3 :global(a),
  .rs-g-runbody h3 :global(a) {
    color: var(--fg);
    text-decoration: none;
  }
  .rs-g-jaie h3 :global(a:hover),
  .rs-g-own-card h3 :global(a:hover),
  .rs-g-runbody h3 :global(a:hover) {
    color: var(--lp-accent);
  }
  .rs-g-jaie-sum {
    max-width: 46rem;
    line-height: 1.6;
    margin: 0.75rem 0 0;
  }
  .rs-g-jaie .rs-g-actions {
    margin-top: 1.25rem;
  }

  .rs-g-auto {
    margin: 0 0 3rem;
    padding: 0.25rem 0 0.25rem 1rem;
    border-left: 3px solid var(--lp-accent);
  }
  .rs-g-auto h3 {
    font: 600 clamp(1.25rem, 2.4vw, 1.6rem) / 1.2 var(--lp-display);
    margin: 0 0 0.35rem;
  }
  .rs-g-auto h3 :global(a) {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    color: var(--fg);
    text-decoration: none;
  }
  .rs-g-auto h3 :global(a:hover) {
    color: var(--lp-accent);
  }
  .rs-g-auto p {
    color: var(--fg-2);
    line-height: 1.6;
    margin: 0;
  }
  .rs-g-portfolio {
    margin: 0 0 1.5rem;
  }
  .rs-g-portfolio-title {
    font: 600 clamp(1.5rem, 3vw, 2rem) / 1.15 var(--lp-display);
    color: var(--fg);
    margin: 0 0 0.6rem;
  }
  .rs-g-own-lead {
    color: var(--fg-2);
    line-height: 1.6;
    max-width: 48rem;
    margin: 0;
  }
  .rs-g-portfolio .rs-g-actions {
    margin-top: 0.5rem;
  }

  .rs-g-filters {
    display: grid;
    gap: 0.5rem;
    margin-bottom: 1.25rem;
  }
  .rs-g-filters div {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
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
    font: 500 0.875rem var(--lp-sans);
    border: 1px solid var(--card-hair);
    background: transparent;
    color: var(--fg-2);
    border-radius: 999px;
    padding: 0.25rem 1rem;
    cursor: pointer;
    transition: color 120ms ease, border-color 120ms ease;
  }
  .rs-g-filters button:hover {
    color: var(--fg);
    border-color: var(--fg-2);
  }
  .rs-g-filters button.on {
    background: var(--fg);
    border-color: var(--fg);
    color: var(--bg);
  }
  .rs-g-fsep {
    display: none;
    width: 1px;
    height: 1.5rem;
    background: var(--card-hair);
    margin: 0 0.2rem;
  }
  @media (min-width: 40rem) {
    .rs-g-fsep {
      display: inline-block;
    }
  }
  .rs-g-filters button.rs-g-interactive-toggle {
    border-color: var(--ok);
    color: var(--ok);
  }
  .rs-g-filters button.rs-g-interactive-toggle.on {
    background: var(--ok);
    border-color: var(--ok);
    color: var(--bg);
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
  .rs-g-list {
    display: grid;
  }

  .rs-g-own-list {
    display: grid;
    border-top: 1px solid var(--card-hair);
  }
  .rs-g-own-card {
    grid-template-columns: minmax(0, 1fr);
    gap: 1rem;
    padding: 1.75rem 0;
  }
  @media (min-width: 46rem) {
    .rs-g-own-card {
      grid-template-columns: 16rem minmax(0, 1fr);
      gap: 1.75rem;
    }
  }
  .rs-g-own-card :global(.rs-g-own-thumb) {
    display: block;
    align-self: start;
    aspect-ratio: 2 / 1;
    padding: 0.4rem;
    box-sizing: border-box;
    background: var(--lp-paper-2);
    border: 1px solid var(--card-hair);
    border-radius: 4px;
    transition: border-color 120ms ease;
  }
  @media (min-width: 46rem) {
    .rs-g-own-card :global(.rs-g-own-thumb) {
      aspect-ratio: 16 / 9;
    }
  }
  .rs-g-own-card :global(a.rs-g-own-thumb:hover) {
    border-color: var(--lp-accent);
  }
  .rs-g-own-card img {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }
  .rs-g-own-body {
    min-width: 0;
    overflow-wrap: anywhere;
  }
  .rs-g-own-meta {
    gap: 0.35rem 0.6rem;
  }
  .rs-g-own-meta > span:has(+ span:not(.rs-g-interactive, .rs-g-workingPreprint))::after {
    content: '·';
    margin-inline-start: 0.6rem;
  }
  .rs-g-own-meta .rs-g-status {
    border: 0;
    padding: 0;
  }
  .rs-g-own-meta .rs-g-interactive,
  .rs-g-own-meta .rs-g-workingPreprint {
    border: 1px solid currentColor;
    border-radius: 999px;
    padding: 0 0.5rem;
  }
  .rs-g-own-meta .rs-g-workingPreprint {
    color: var(--rs-warn-text);
  }
  .rs-g-own-no {
    font-weight: 600;
    color: var(--accent-text);
  }
  .rs-g-card.rs-g-own-card h3 {
    font: 600 clamp(1.15rem, 2vw, 1.35rem) / 1.25 var(--lp-display);
    margin: 0.5rem 0 0.4rem;
    text-wrap: balance;
  }
  .rs-g-own-card .rs-g-sum {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    line-clamp: 3;
    overflow: hidden;
    max-width: 46rem;
    font-size: 0.95rem;
    line-height: 1.6;
    color: var(--fg-2);
    margin: 0;
  }
  .rs-g-own-links {
    margin-top: 0.35rem;
  }
  .rs-g-own-links > :global(a.rs-g-own-page:link),
  .rs-g-own-links > :global(a.rs-g-own-page:visited) {
    color: var(--accent-text);
  }

  .rs-g-run {
    display: grid;
    gap: 1.25rem;
  }
  .rs-g-runcard {
    display: grid;
    gap: 1.25rem;
    background: var(--card);
    border: 1px solid var(--card-hair);
    border-radius: 6px;
    overflow: hidden;
  }
  .rs-g-runcard :global(.rs-g-thumb) {
    display: block;
    background: var(--st-surface);
    aspect-ratio: 16 / 10;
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
    padding: 0 1.25rem 1.25rem;
    color: var(--fg);
  }
  @media (min-width: 52rem) {
    .rs-g-runcard {
      grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    }
    .rs-g-runcard :global(.rs-g-thumb) {
      aspect-ratio: auto;
      height: 100%;
      min-height: 16rem;
    }
    .rs-g-runbody {
      padding: 1.25rem 1.25rem 1.25rem 0.25rem;
    }
  }
  .rs-g-runbody h3 {
    font-family: var(--lp-display);
    font-size: 1.5rem;
    line-height: 1.2;
    margin: 0.4rem 0 0.6rem;
  }
  .rs-g-hook {
    font-size: 1rem;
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
    color: var(--rs-warn-text);
    border: 1px solid currentColor;
    border-radius: 3px;
    padding: 0 0.3rem;
  }
  .rs-g-suggest {
    margin-top: 2rem;
    color: var(--fg-2);
  }
</style>
