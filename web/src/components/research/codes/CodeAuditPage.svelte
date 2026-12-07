<script lang="ts">
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { publicUrl } from '../../../lib/i18n/public-routes';
  import { stabileoPaperPath } from '../../../lib/research/stabileo-paper-pages';
  import PublicLink from '../../landing/PublicLink.svelte';
  import { rs } from '../i18n';
  import AutoresearchPipeline from './AutoresearchPipeline.svelte';
  import ClauseCliffExplorer from './ClauseCliffExplorer.svelte';
  import CodeFindings from './CodeFindings.svelte';
  import CommitteeTracker from './CommitteeTracker.svelte';
  import DiscoveryFeed from './DiscoveryFeed.svelte';
  import GlobalComparisonCharts from './GlobalComparisonCharts.svelte';
  import JoinAutoresearch from './JoinAutoresearch.svelte';
  import LeanBlueprint from './LeanBlueprint.svelte';
  import LedgerLinks from './LedgerLinks.svelte';
  import OpenProvingBoard from './OpenProvingBoard.svelte';
  import ProgressChart from './ProgressChart.svelte';
  import ProverLeaderboard from './ProverLeaderboard.svelte';
  import WorldCodeMap from './WorldCodeMap.svelte';
  import { EXPLORER_STRINGS } from './copy-explorer';
  import { CODECHECK_URL, CODE_AUDIT_PATH, CROSS_CODE, HUB, LEAN_ROOT, PAPER_URL, REPORT_URL, REPRODUCE, STATS, type RegionFilter, type TierFilter } from './data';
  import { reportClauseUrl } from './hub';
  import { HUB_STRINGS } from './hub-copy';
  import { AUDIT_STRINGS, auditLocale, fill } from './i18n';
  import { LAB_STRINGS } from './lab-copy';
  import { codeAuditHead, type SectionHead } from './meta';

  let { region = $bindable<RegionFilter>('all'), tier = $bindable<TierFilter>('all'), onhead }: { region?: RegionFilter; tier?: TierFilter; onhead?: (head: SectionHead) => void } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const t = $derived(AUDIT_STRINGS[locale]);
  const h = $derived(HUB_STRINGS[locale]);
  const x = $derived(EXPLORER_STRINGS[locale]);
  const lab = $derived(LAB_STRINGS[locale]);
  const url = $derived(publicUrl(CODE_AUDIT_PATH, locale));
  const reportHref = $derived(reportClauseUrl(locale));
  const count = (n: number) => n.toLocaleString(locale);

  const engineerItems = $derived([
    { id: 'what', ...t.engineer.items.what },
    { id: 'proof', ...t.engineer.items.proof },
    { id: 'join', ...t.engineer.items.join },
  ]);

  const stats = $derived([
    { id: 'codes', value: count(STATS.codes), ...t.stats.codes },
    { id: 'checks', value: count(STATS.checks), ...t.stats.checks },
    { id: 'proofs', value: count(STATS.proofs), ...t.stats.proofs },
    { id: 'notes', value: count(STATS.dossiers), ...t.stats.notes },
    { id: 'libraries', value: count(HUB.libraries), label: t.stats.libraries.label, note: fill(t.stats.libraries.note, { n: count(HUB.declarations) }) },
  ]);

  const toc = $derived([
    { href: '#timeline', label: t.toc.timeline },
    { href: '#leaderboard', label: t.toc.leaderboard },
    { href: '#open-problems', label: t.toc.problems },
    { href: '#join', label: t.toc.join },
    { href: '#findings', label: t.toc.findings },
    { href: '#explorer', label: t.toc.explorer },
    { href: '#pipeline', label: t.toc.pipeline },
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
      <PublicLink to="/research#stabileo-research"><span aria-hidden="true">←</span> {t.crumb}</PublicLink>
    </nav>

    <div class="ca-band" data-band="intro">
      <header class="ca-hero">
        <p class="ca-kicker">{t.kicker}</p>
        <h1>{t.title}</h1>
        <p class="ca-lead">{t.lead}</p>
        <p class="ca-design-note">{t.designNote}</p>
        <div class="ca-hero-actions" data-testid="ca-hero-cta">
          <a class="btn btn-primary ca-hero-btn" href="#open-problems">{t.heroCta.problems} <span aria-hidden="true">↓</span></a>
          <a class="btn btn-ghost ca-hero-btn" href={reportHref} rel="noreferrer" target="_blank">{t.heroCta.report} <span aria-hidden="true">↗</span></a>
          <a class="ca-hero-link" href="#timeline">{t.heroCta.timeline} <span aria-hidden="true">↓</span></a>
        </div>
      </header>

      <ul class="ca-eng" aria-label={t.engineer.label} data-testid="ca-engineer">
        {#each engineerItems as item (item.id)}
          <li data-engineer={item.id}>
            <h2>{item.title}</h2>
            <p>{item.text}</p>
          </li>
        {/each}
      </ul>

      <nav class="ca-toc" aria-label={t.toc.label} data-testid="ca-toc">
        {#each toc as item (item.href)}
          <a class="ca-toc-link" href={item.href}>{item.label}</a>
        {/each}
      </nav>
    </div>

    <div class="ca-band" data-band="timeline" id="recent">
      <section class="ca-block" aria-labelledby="ca-feed" id="timeline">
        <h2 id="ca-feed">{h.bands.feed.heading}</h2>
        <p class="ca-prose">{h.bands.feed.intro}</p>
        <DiscoveryFeed />
      </section>
    </div>

    <div class="ca-band" data-band="problems">
      <section class="ca-block" aria-labelledby="ca-leaderboard" id="leaderboard">
        <h2 id="ca-leaderboard">{h.bands.leaderboard.heading}</h2>
        <p class="ca-prose">{h.bands.leaderboard.intro}</p>
        <ProverLeaderboard />
      </section>

      <section class="ca-block" aria-labelledby="ca-board" id="open-problems">
        <h2 id="ca-board">{h.bands.board.heading}</h2>
        <p class="ca-prose">{h.bands.board.intro}</p>
        <OpenProvingBoard />
      </section>

      <section class="ca-block" aria-labelledby="ca-join" id="join">
        <h2 id="ca-join">{h.bands.join.heading}</h2>
        <p class="ca-prose">{h.bands.join.intro}</p>
        <JoinAutoresearch />
      </section>
    </div>

    <div class="ca-band" data-band="codes">
      <dl class="ca-stats" aria-label={h.stripLabel} data-testid="ca-stats">
        {#each stats as stat (stat.id)}
          <div data-stat={stat.id}>
            <dt>{stat.label}<span>{stat.note}</span></dt>
            <dd>{stat.value}</dd>
          </div>
        {/each}
      </dl>

      <section class="ca-block" aria-labelledby="ca-audit" id="findings">
        <h2 id="ca-audit">{t.audit.heading}</h2>
        <CodeFindings bind:region bind:tier />
      </section>

      <section class="ca-block" aria-labelledby="ca-explore" id="explorer">
        <h2 id="ca-explore">{x.heading}</h2>
        <p class="ca-prose">{x.intro}</p>
        <ClauseCliffExplorer />
      </section>
    </div>

    <div class="ca-band" data-band="method">
      <section class="ca-block" aria-labelledby="ca-pipeline" id="pipeline">
        <h2 id="ca-pipeline">{h.bands.pipeline.heading}</h2>
        <p class="ca-prose">{h.bands.pipeline.intro}</p>
        <AutoresearchPipeline />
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
        <p class="ca-source"><a href={PAPER_URL} rel="noreferrer" target="_blank">{h.charts.source} <span aria-hidden="true">↗</span></a></p>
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
                  <li><PublicLink to={stabileoPaperPath(paper)!} class="btn btn-ghost btn-sm">{fill(t.cross.open, { n: paper })} <span aria-hidden="true">→</span></PublicLink></li>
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
    </div>

    <div class="ca-band" data-band="reproduce">
      <LedgerLinks />

      <section class="ca-block" aria-labelledby="ca-reproduce" id="reproduce">
        <h2 id="ca-reproduce">{t.reproduce.heading}</h2>
        <p class="ca-prose">{t.reproduce.intro} {t.reproduce.root}</p>
        <pre class="ca-pre" lang="en"><code>{REPRODUCE.join('\n')}</code></pre>
        <CommitteeTracker />
        <ul class="ca-links ca-links-list">
          <li><a href={REPORT_URL} rel="noreferrer" target="_blank">{t.reproduce.report} <span aria-hidden="true">↗</span></a></li>
          <li><a href={LEAN_ROOT} rel="noreferrer" target="_blank" data-kind="lean">{t.reproduce.lean} <span aria-hidden="true">↗</span></a></li>
          <li><a href={CODECHECK_URL} rel="noreferrer" target="_blank">{t.reproduce.codecheck} <span aria-hidden="true">↗</span></a></li>
        </ul>
        <h3>{t.reproduce.cite}</h3>
        <p class="ca-citation">{t.reproduce.citation} <a href={url}>{url}</a></p>
      </section>
    </div>
  </article>
</section>

<style>
  .ca {
    padding-top: clamp(3.25rem, 5vw, 4.25rem);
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
  .ca-citation a,
  .ca-hero-link {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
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
    margin: 0.35rem 0 0.3rem;
    font: 600 0.78rem var(--lp-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--lp-accent);
  }
  h1 {
    font-family: var(--lp-display);
    font-size: clamp(1.95rem, 4.3vw, 2.8rem);
    line-height: 1.08;
    margin: 0 0 0.55rem;
    color: var(--fg);
    text-wrap: balance;
  }
  h2 {
    font-family: var(--lp-display);
    font-size: clamp(1.36rem, 2.5vw, 1.7rem);
    margin: 2rem 0 0.75rem;
    color: var(--fg);
  }
  h3 {
    font-size: 1.05rem;
    margin: 0 0 0.5rem;
    color: var(--fg);
  }
  .ca-lead {
    max-width: 52rem;
    margin: 0 0 0.45rem;
    font-size: 1.06rem;
    line-height: 1.5;
    color: var(--fg);
  }
  .ca-design-note {
    margin: 0 0 0.85rem;
    font-size: 0.85rem;
    color: var(--fg-2);
  }
  .ca-hero-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 0.75rem;
    margin: 0 0 0.9rem;
  }
  .ca-hero-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 44px;
    min-width: 44px;
    box-sizing: border-box;
    white-space: normal;
  }
  .ca-hero-link {
    font-size: 0.9rem;
    font-weight: 600;
    text-decoration: underline;
    text-decoration-color: var(--lp-accent);
    text-underline-offset: 4px;
  }
  .ca-eng {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr));
    gap: 0.65rem 1.2rem;
    margin: 0 0 0.75rem;
    padding: 0;
    list-style: none;
  }
  @media (min-width: 52rem) {
    .ca-eng {
      grid-template-columns: repeat(3, minmax(0, 1fr));
    }
  }
  .ca-eng li {
    display: grid;
    align-content: start;
    gap: 0.2rem;
    min-width: 0;
    padding: 0.55rem 0 0;
    border-top: 2px solid var(--lp-accent);
  }
  .ca-eng h2 {
    margin: 0;
    font-family: var(--lp-sans);
    font-size: 0.92rem;
    font-weight: 600;
    line-height: 1.3;
    color: var(--fg);
  }
  .ca-eng p {
    margin: 0;
    font-size: 0.84rem;
    line-height: 1.45;
    color: var(--fg-2);
  }
  .ca-prose {
    max-width: 52rem;
    margin: 0 0 0.9rem;
    font-size: 0.96rem;
    line-height: 1.56;
    color: var(--fg-2);
  }
  .ca-band {
    min-width: 0;
    scroll-margin-top: 5rem;
  }
  .ca-band + .ca-band {
    margin-top: 1.25rem;
    border-top: 1px solid var(--card-hair);
  }
  .ca-stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
    gap: 0.85rem 1.25rem;
    margin: 1.35rem 0 0.35rem;
    padding: 0.85rem 0;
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
    gap: 0.25rem;
    min-width: 0;
  }
  .ca-stats dd {
    margin: 0;
    font: 600 1.85rem/1 var(--lp-display);
    color: var(--fg);
    font-variant-numeric: tabular-nums lining-nums;
  }
  .ca-stats dt {
    display: grid;
    gap: 0.1rem;
    font-size: 0.84rem;
    line-height: 1.3;
    color: var(--fg);
  }
  .ca-stats dt span {
    color: var(--fg-2);
    font: 0.76rem/1.35 var(--lp-mono);
  }
  .ca-toc {
    display: flex;
    flex-wrap: wrap;
    gap: 0.38rem;
    margin: 0 0 0.15rem;
    padding: 0.25rem 0;
  }
  @media (max-width: 44rem) {
    .ca-toc {
      flex-wrap: nowrap;
      overflow-x: auto;
      padding-bottom: 0.4rem;
      scrollbar-width: thin;
    }
  }
  .ca-toc-link {
    flex: none;
    display: inline-flex;
    align-items: center;
    min-height: 44px;
    min-width: 44px;
    padding: 0.28rem 0.78rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: var(--card);
    font: 500 0.83rem/1.2 var(--lp-sans);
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
