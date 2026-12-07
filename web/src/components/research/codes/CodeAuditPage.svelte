<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { publicUrl } from '../../../lib/i18n/public-routes';
  import { stabileoPaperPath } from '../../../lib/research/stabileo-paper-pages';
  import PublicLink from '../../landing/PublicLink.svelte';
  import { rs } from '../i18n';
  import AutoresearchPipeline from './AutoresearchPipeline.svelte';
  import ClauseCliffExplorer from './ClauseCliffExplorer.svelte';
  import CodeFindings from './CodeFindings.svelte';
  import DiscoveryFeed from './DiscoveryFeed.svelte';
  import GlobalComparisonCharts from './GlobalComparisonCharts.svelte';
  import LeanBlueprint from './LeanBlueprint.svelte';
  import LedgerLinks from './LedgerLinks.svelte';
  import ProgressChart from './ProgressChart.svelte';
  import { LAB_STRINGS } from './lab-copy';
  import OpenProvingBoard from './OpenProvingBoard.svelte';
  import WorldCodeMap from './WorldCodeMap.svelte';
  import { EXPLORER_STRINGS } from './copy-explorer';
  import { CODECHECK_URL, CODE_AUDIT_PATH, CROSS_CODE, DOSSIERS, HUB, LEAN_ROOT, PAPER_URL, REPORT_URL, REPRODUCE, STATS, dossierUrl, type DossierId, type RegionFilter, type TierFilter } from './data';
  import { HUB_STRINGS } from './hub-copy';
  import { AUDIT_STRINGS, auditLocale, fill } from './i18n';
  import { codeAuditHead, type SectionHead } from './meta';

  let { region = $bindable<RegionFilter>('all'), tier = $bindable<TierFilter>('all'), onhead }: { region?: RegionFilter; tier?: TierFilter; onhead?: (head: SectionHead) => void } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const t = $derived(AUDIT_STRINGS[locale]);
  const h = $derived(HUB_STRINGS[locale]);
  const x = $derived(EXPLORER_STRINGS[locale]);
  const lab = $derived(LAB_STRINGS[locale]);
  const url = $derived(publicUrl(CODE_AUDIT_PATH, locale));
  const dossierIds = Object.keys(DOSSIERS) as DossierId[];
  const count = (n: number) => n.toLocaleString(locale);

  const stats = $derived([
    { id: 'codes', value: count(STATS.codes), ...t.stats.codes },
    { id: 'checks', value: count(STATS.checks), ...t.stats.checks },
    { id: 'proofs', value: count(STATS.proofs), ...t.stats.proofs },
    { id: 'notes', value: count(STATS.dossiers), ...t.stats.notes },
    { id: 'libraries', value: count(HUB.libraries), label: t.stats.libraries.label, note: fill(t.stats.libraries.note, { n: count(HUB.declarations) }) },
  ]);

  const toc = $derived([
    { href: '#pipeline', label: t.toc.pipeline },
    { href: '#explorer', label: t.toc.explorer },
    { href: '#findings', label: t.toc.findings },
    { href: '#open-problems', label: t.toc.problems },
    { href: '#map', label: t.toc.world },
    { href: '#blueprint', label: t.toc.blueprint },
    { href: '#reproduce', label: t.toc.reproduce },
  ]);

  $effect(() => {
    onhead?.(codeAuditHead(locale, rs()));
  });
</script>

<section class="sec sec--ink ca">
  <article class="wrap ca-col">
    <nav class="ca-crumb" aria-label={t.kicker}>
      <PublicLink to="/research#stabileo-research">← {t.crumb}</PublicLink>
    </nav>

    <div class="ca-band" data-band="intro">
      <header class="ca-hero">
        <p class="ca-kicker">{t.kicker}</p>
        <h1>{t.title}</h1>
        <p class="ca-lead">{t.lead}</p>
      </header>

      <ul class="ca-spot" aria-label={t.spotlight.label} data-testid="ca-spotlight">
        <li class="ca-spot-card" data-spot="finding">
          <p class="ca-spot-tag">{t.spotlight.finding.tag}</p>
          <h2 class="ca-spot-title">{t.spotlight.finding.title}</h2>
          <p class="ca-spot-eq" lang="en"><s>{t.spotlight.finding.printed}</s></p>
          <p class="ca-spot-eq" lang="en">{t.spotlight.finding.intended}</p>
          <p class="ca-spot-text">{t.spotlight.finding.effect}</p>
          <a class="btn btn-primary ca-spot-cta" href="#explorer">{t.spotlight.finding.cta} ↓</a>
        </li>
        <li class="ca-spot-card" data-spot="problem">
          <p class="ca-spot-tag">{t.spotlight.problem.tag}</p>
          <h2 class="ca-spot-title">{t.spotlight.problem.title}</h2>
          <p class="ca-spot-text">{t.spotlight.problem.text}</p>
          <p class="ca-spot-text ca-spot-gate">{t.spotlight.problem.gate}</p>
          <a class="btn btn-primary ca-spot-cta" href="#open-problems">{t.spotlight.problem.cta} ↓</a>
        </li>
      </ul>

      <dl class="ca-stats" aria-label={h.stripLabel} data-testid="ca-stats">
        {#each stats as stat (stat.id)}
          <div data-stat={stat.id}>
            <dt>{stat.label}<span>{stat.note}</span></dt>
            <dd>{stat.value}</dd>
          </div>
        {/each}
      </dl>

      <nav class="ca-toc" aria-label={t.toc.label} data-testid="ca-toc">
        {#each toc as item (item.href)}
          <a class="ca-toc-link" href={item.href}>{item.label}</a>
        {/each}
      </nav>
    </div>

    <div class="ca-band" data-band="method">
      <section class="ca-block" aria-labelledby="ca-pipeline" id="pipeline">
        <h2 id="ca-pipeline">{h.bands.pipeline.heading}</h2>
        {#if h.bands.pipeline.intro}<p class="ca-prose">{h.bands.pipeline.intro}</p>{/if}
        <AutoresearchPipeline />
      </section>
    </div>

    <div class="ca-band" data-band="codes">
      <section class="ca-block" aria-labelledby="ca-explore" id="explorer">
        <h2 id="ca-explore">{x.heading}</h2>
        <p class="ca-prose">{x.intro}</p>
        <ClauseCliffExplorer />
      </section>

      <section class="ca-block" aria-labelledby="ca-audit" id="findings">
        <h2 id="ca-audit">{t.audit.heading}</h2>
        <CodeFindings bind:region bind:tier />
      </section>
    </div>

    <div class="ca-band" data-band="problems">
      <section class="ca-block" aria-labelledby="ca-board" id="open-problems">
        <h2 id="ca-board">{h.bands.board.heading}</h2>
        {#if h.bands.board.intro}<p class="ca-prose">{h.bands.board.intro}</p>{/if}
        <OpenProvingBoard />
      </section>
    </div>

    <div class="ca-band" data-band="world">
      <section class="ca-block" aria-labelledby="ca-map" id="map">
        <h2 id="ca-map">{h.bands.map.heading}</h2>
        <p class="ca-prose">{h.bands.map.intro}</p>
        <WorldCodeMap bind:region />
      </section>

      <section class="ca-block" aria-labelledby="ca-charts" id="charts">
        <h2 id="ca-charts">{h.bands.charts.heading}</h2>
        <p class="ca-prose">{h.bands.charts.intro}</p>
        <p class="ca-source"><a href={PAPER_URL} rel="noreferrer" target="_blank">{h.charts.source} ↗</a></p>
        <GlobalComparisonCharts />
      </section>
    </div>

    <div class="ca-band" data-band="releases">
      <section class="ca-block" aria-labelledby="ca-blueprint" id="blueprint">
        <h2 id="ca-blueprint">{lab.blueprint.heading}</h2>
        <p class="ca-prose">{lab.blueprint.intro}</p>
        <LeanBlueprint />
      </section>

      <section class="ca-block" aria-labelledby="ca-cross" id="studies">
        <h2 id="ca-cross">{t.cross.heading}</h2>
        <p class="ca-prose">{t.cross.intro}</p>
        <ul class="ca-cross">
          {#each CROSS_CODE as card (card.id)}
            {@const copy = t.cross.cards[card.id]}
            <li data-cross={card.id}>
              <p class="ca-rule">{copy.rule}</p>
              <h3>{copy.title}</h3>
              <strong class="ca-cross-value">{copy.value}</strong>
              <p>{copy.text}</p>
              <ul class="ca-cross-links">
                {#each card.papers as paper (paper)}
                  <li><PublicLink to={stabileoPaperPath(paper)!} class="btn btn-ghost btn-sm">{fill(t.cross.open, { n: paper })} →</PublicLink></li>
                {/each}
              </ul>
            </li>
          {/each}
        </ul>
      </section>

      <section class="ca-block" aria-labelledby="ca-progress" id="progress">
        <h2 id="ca-progress">{lab.progress.heading}</h2>
        <p class="ca-prose">{lab.progress.intro}</p>
        <ProgressChart />
      </section>

      <section class="ca-block" aria-labelledby="ca-feed" id="recent">
        <h2 id="ca-feed">{h.bands.feed.heading}</h2>
        {#if h.bands.feed.intro}<p class="ca-prose">{h.bands.feed.intro}</p>{/if}
        <DiscoveryFeed />
      </section>
    </div>

    <div class="ca-band" data-band="reproduce">
      <LedgerLinks />

      <section class="ca-block" aria-labelledby="ca-reproduce" id="reproduce">
        <h2 id="ca-reproduce">{t.reproduce.heading}</h2>
        <p class="ca-prose">{t.reproduce.intro} {t.reproduce.root}</p>
        <pre class="ca-pre" lang="en"><code>{REPRODUCE.join('\n')}</code></pre>
        <h3>{t.reproduce.dossiers}</h3>
        <ul class="ca-links ca-links-list">
          {#each dossierIds as id (id)}
            <li><a href={dossierUrl(id)} rel="noreferrer" target="_blank" data-kind="dossier">{t.reproduce.names[id]} ↗</a></li>
          {/each}
          <li><a href={REPORT_URL} rel="noreferrer" target="_blank">{t.reproduce.report} ↗</a></li>
          <li><a href={LEAN_ROOT} rel="noreferrer" target="_blank" data-kind="lean">{t.reproduce.lean} ↗</a></li>
          <li><a href={CODECHECK_URL} rel="noreferrer" target="_blank">{t.reproduce.codecheck} ↗</a></li>
        </ul>
        <h3>{t.reproduce.cite}</h3>
        <p class="ca-citation">{t.reproduce.citation} <a href={url}>{url}</a></p>
      </section>
    </div>
  </article>
</section>

<style>
  .ca {
    padding-top: clamp(3.75rem, 6vw, 4.75rem);
    padding-bottom: 3rem;
    color: var(--fg);
  }
  .ca-col {
    max-width: 64rem;
    min-width: 0;
  }
  .ca :global(a:not(.btn-primary):link),
  .ca :global(a:not(.btn-primary):visited) {
    color: var(--fg);
  }
  .ca :global(a:not(.btn-primary):hover) {
    color: var(--lp-accent);
  }
  .ca-crumb {
    font-size: 0.9rem;
    color: var(--fg-2);
  }
  .ca-crumb :global(a),
  .ca-source a,
  .ca-links a,
  .ca-citation a {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    min-width: 44px;
    max-width: 100%;
    box-sizing: border-box;
    overflow-wrap: anywhere;
  }
  .ca-source {
    margin: -0.75rem 0 0.5rem;
  }
  .ca-kicker {
    margin: 0.65rem 0 0.45rem;
    font: 600 0.78rem var(--lp-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--lp-accent);
  }
  h1 {
    font-family: var(--lp-display);
    font-size: clamp(2rem, 4.5vw, 3rem);
    line-height: 1.1;
    margin: 0 0 0.75rem;
    color: var(--fg);
    text-wrap: balance;
  }
  h2 {
    font-family: var(--lp-display);
    font-size: clamp(1.4rem, 2.6vw, 1.75rem);
    margin: 2.75rem 0 0.9rem;
    color: var(--fg);
  }
  h3 {
    font-size: 1.05rem;
    margin: 0 0 0.5rem;
    color: var(--fg);
  }
  .ca-lead {
    max-width: 50rem;
    margin: 0 0 1.15rem;
    font-size: 1.1rem;
    line-height: 1.5;
  }
  .ca-prose {
    max-width: 46rem;
    margin: 0 0 1rem;
    font-size: 1rem;
    line-height: 1.6;
    color: var(--fg-2);
  }
  .ca-band {
    min-width: 0;
  }
  .ca-band + .ca-band {
    margin-top: 1.5rem;
    border-top: 1px solid var(--card-hair);
  }
  .ca-spot {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
    gap: 1rem;
    margin: 0 0 1.15rem;
    padding: 0;
    list-style: none;
  }
  .ca-spot-card {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
    min-width: 0;
    padding: 0.95rem 1.15rem 1.05rem;
    border: 1px solid var(--card-hair);
    border-top: 3px solid var(--lp-accent);
    border-radius: 6px;
    background: var(--card);
  }
  .ca-spot-card p {
    margin: 0;
  }
  .ca-spot-tag {
    font: 600 0.76rem/1.4 var(--lp-mono);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--accent-text);
    overflow-wrap: anywhere;
  }
  h2.ca-spot-title {
    margin: 0;
    font-size: clamp(1.2rem, 2.2vw, 1.4rem);
    line-height: 1.25;
  }
  .ca-spot-eq {
    font: 0.88rem/1.5 var(--lp-mono);
    color: var(--fg);
    overflow-wrap: anywhere;
  }
  .ca-spot-eq s {
    color: var(--fg-2);
  }
  .ca-spot-text {
    font-size: 0.95rem;
    line-height: 1.5;
  }
  .ca-spot-gate {
    color: var(--fg-2);
    font-size: 0.88rem;
  }
  .ca-spot-cta {
    align-self: flex-start;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    margin-top: auto;
    box-sizing: border-box;
    white-space: normal;
  }
  .ca-stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 10.5rem), 1fr));
    gap: 1rem 1.5rem;
    margin: 0 0 0.85rem;
    padding: 0.9rem 0;
    border-top: 1px solid var(--card-hair);
    border-bottom: 1px solid var(--card-hair);
  }
  @media (min-width: 52rem) {
    .ca-stats {
      grid-template-columns: repeat(5, minmax(0, 1fr));
    }
  }
  .ca-stats div {
    display: flex;
    flex-direction: column-reverse;
    justify-content: flex-end;
    gap: 0.35rem;
    min-width: 0;
  }
  .ca-stats dd {
    margin: 0;
    font: 600 2.1rem/1 var(--lp-display);
    color: var(--fg);
    font-variant-numeric: tabular-nums lining-nums;
  }
  .ca-stats dt {
    display: grid;
    gap: 0.15rem;
    font-size: 0.86rem;
    line-height: 1.35;
    color: var(--fg);
  }
  .ca-stats dt span {
    color: var(--fg-2);
    font: 0.76rem/1.4 var(--lp-mono);
  }
  .ca-toc {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
    margin: 0 0 0.5rem;
    padding: 0.5rem 0;
  }
  .ca-toc-link {
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    min-width: 44px;
    padding: 0.35rem 0.85rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: var(--card);
    font: 500 0.86rem/1.25 var(--lp-sans);
    text-decoration: none;
    box-sizing: border-box;
    white-space: nowrap;
  }
  .ca-toc-link:hover {
    border-color: var(--lp-accent);
  }
  .ca-toc-link:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .ca-block {
    min-width: 0;
    scroll-margin-top: 5rem;
  }
  .ca-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0 1rem;
    margin: 0 0 0.75rem;
    padding: 0;
    list-style: none;
    font-size: 0.9rem;
  }
  .ca-links-list {
    display: grid;
    gap: 0;
  }
  .ca-cross {
    display: grid;
    gap: 0.75rem;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 22rem), 1fr));
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .ca-cross > li {
    display: grid;
    align-content: start;
    gap: 0.5rem;
    min-width: 0;
    padding-top: 0.75rem;
    border-top: 1px solid var(--card-hair);
    font-size: 0.95rem;
    line-height: 1.5;
  }
  .ca-cross p,
  .ca-cross h3 {
    margin: 0;
  }
  .ca-rule {
    font: 600 0.78rem var(--lp-mono);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .ca-cross-value {
    font: 600 1.35rem/1.2 var(--lp-display);
    color: var(--fg);
  }
  .ca-cross-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.4rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }
  .ca-cross-links :global(.btn) {
    min-height: 44px;
    min-width: 44px;
    box-sizing: border-box;
    display: inline-flex;
    align-items: center;
    white-space: normal;
    line-height: 1.25;
  }
  .ca-pre {
    margin: 0 0 1.25rem;
    padding: 0.75rem 1rem;
    overflow-x: auto;
    background: var(--card);
    border-left: 3px solid var(--card-hair);
    font: 0.85rem/1.6 var(--lp-mono);
  }
  .ca-citation {
    max-width: 46rem;
    margin: 0;
    font-size: 0.95rem;
    overflow-wrap: anywhere;
  }
</style>
