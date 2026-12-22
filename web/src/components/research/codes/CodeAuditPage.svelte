<script lang="ts">
  import { onMount } from 'svelte';
  import { publicI18n } from '../../../lib/i18n/store.svelte';
  import { publicUrl } from '../../../lib/i18n/public-routes';
  import { stabileoPaperPath } from '../../../lib/research/stabileo-paper-pages';
  import PublicLink from '../../landing/PublicLink.svelte';
  import { rs } from '../i18n';
  import type { ScenarioId } from './cliffs';
  import ClauseCliffExplorer from './ClauseCliffExplorer.svelte';
  import CodeFindings from './CodeFindings.svelte';
  import CodeLookup from './CodeLookup.svelte';
  import CommitteeTracker from './CommitteeTracker.svelte';
  import DiscoveriesBoard from './DiscoveriesBoard.svelte';
  import DiscoveryFeed from './DiscoveryFeed.svelte';
  import GlobalComparisonCharts from './GlobalComparisonCharts.svelte';
  import HelpByRole from './HelpByRole.svelte';
  import HeroCheckSheet from './HeroCheckSheet.svelte';
  import LeanBlueprint from './LeanBlueprint.svelte';
  import LedgerLinks from './LedgerLinks.svelte';
  import LiveEngineBar from './LiveEngineBar.svelte';
  import MechanicsShowcase from './MechanicsShowcase.svelte';
  import OpenProvingBoard from './OpenProvingBoard.svelte';
  import ProgressChart from './ProgressChart.svelte';
  import ProverLeaderboard from './ProverLeaderboard.svelte';
  import SoftwareChecks from './SoftwareChecks.svelte';
  import TitleBlockPipeline from './TitleBlockPipeline.svelte';
  import TopCliffsStrip from './TopCliffsStrip.svelte';
  import WorldCodeMap from './WorldCodeMap.svelte';
  import {
    CODECHECK_URL,
    CODES,
    CODE_AUDIT_PATH,
    CROSS_CODE,
    LEAN_ROOT,
    PAPER_URL,
    REPORT_URL,
    REPRODUCE,
    type RegionFilter,
    type TierFilter,
  } from './data';
  import { ENGINEER_STRINGS } from './engineer-copy';
  import {
    CODE_BROWSER_TABS,
    DERIVED_COUNTS,
    type CodeBrowserTab,
    type CodeDirectoryEntry,
    type ReportDraft,
    type RoleTabId,
    type SubmissionCategory,
  } from './engineer-data';
  import { CERTIFY } from './progress';
  import type { BoardTab } from './hub';
  import { HUB_STRINGS } from './hub-copy';
  import { AUDIT_STRINGS, auditLocale, fill } from './i18n';
  import { codeAuditHead, type SectionHead } from './meta';

  let {
    region = $bindable<RegionFilter>('all'),
    tier = $bindable<TierFilter>('all'),
    onhead,
  }: {
    region?: RegionFilter;
    tier?: TierFilter;
    onhead?: (head: SectionHead) => void;
  } = $props();

  const locale = $derived(auditLocale(publicI18n.locale));
  const t = $derived(AUDIT_STRINGS[locale]);
  const h = $derived(HUB_STRINGS[locale]);
  const e = $derived(ENGINEER_STRINGS[locale]);
  const url = $derived(publicUrl(CODE_AUDIT_PATH, locale));
  const count = (n: number) => n.toLocaleString(locale);

  let codeTab = $state<CodeBrowserTab>('findings');
  let findingsQuery = $state('');
  let explorerScenario = $state<ScenarioId>('shear');
  let activeRole = $state<RoleTabId>('engineer');
  let reportDraft = $state<ReportDraft>({
    category: 'code_clause',
    target: '',
    inputs: '',
    expectedVsActual: '',
    contactEmail: '',
  });
  let liveRefreshKey = $state(0);
  let proofLabOpen = $state(false);
  let boardTab = $state<BoardTab>('theorems');

  const heroStats = $derived([
    { id: 'mechanics', value: count(DERIVED_COUNTS.declarations), ...e.hero.stats.mechanics },
    { id: 'ai', value: count(1), ...e.hero.stats.ai },
    { id: 'software', value: count(CERTIFY.declarations), ...e.hero.stats.software },
    { id: 'codes', value: count(DERIVED_COUNTS.codeProofs), ...e.hero.stats.codes },
  ]);

  const navItems = $derived([
    { href: '#discoveries', label: e.nav.discoveries },
    { href: '#mechanics', label: e.nav.mechanics },
    { href: '#software', label: e.nav.software },
    { href: '#check-your-code', label: e.nav.checkCode },
    { href: '#how-we-check', label: e.nav.howWeCheck },
    { href: '#join', label: e.nav.help },
  ]);

  const PROOF_LAB_HASHES = new Set(['proofs', 'leaderboard', 'open-problems', 'blueprint', 'progress', 'timeline']);

  function scrollToId(id: string) {
    if (typeof document === 'undefined') return;
    requestAnimationFrame(() => {
      const target = document.getElementById(id);
      if (!target) return;
      const reduced = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      target.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth', block: 'start' });
      const focusable = target.matches('input, textarea, button, a[href], summary, [tabindex]')
        ? target
        : target.querySelector<HTMLElement>('h2, h3, input, textarea, button, a[href], summary');
      if (focusable) {
        if (!focusable.hasAttribute('tabindex') && !focusable.matches('input, textarea, button, a[href], summary')) {
          focusable.setAttribute('tabindex', '-1');
          focusable.addEventListener('blur', () => focusable.removeAttribute('tabindex'), { once: true });
        }
        focusable.focus({ preventScroll: true });
      }
    });
  }

  function keyedCodeTab(event: KeyboardEvent) {
    const idx = CODE_BROWSER_TABS.indexOf(codeTab);
    const next = event.key === 'ArrowRight' ? idx + 1 : event.key === 'ArrowLeft' ? idx - 1 : null;
    if (next === null) return;
    event.preventDefault();
    codeTab = CODE_BROWSER_TABS[(next + CODE_BROWSER_TABS.length) % CODE_BROWSER_TABS.length];
    (event.currentTarget as HTMLElement).parentElement?.querySelector<HTMLElement>(`[data-code-tab="${codeTab}"]`)?.focus();
  }

  function jumpSection(id: string, opts?: { region?: RegionFilter; query?: string }) {
    if (opts?.region !== undefined) region = opts.region;
    if (opts?.query !== undefined) {
      tier = 'all';
      findingsQuery = opts.query;
    }
    if (id === 'findings' || id === 'map' || id === 'charts') {
      codeTab = id;
    }
    scrollToId(id);
  }

  function openDemo(scenarioId: ScenarioId) {
    explorerScenario = scenarioId;
    scrollToId('explorer');
  }

  function jumpToCodeFindings(entry: CodeDirectoryEntry) {
    region = entry.region;
    tier = 'all';
    const canonical = entry.codeId ? CODES.find((c) => c.id === entry.codeId)?.name : undefined;
    findingsQuery = canonical ?? entry.name.split(' (')[0].split(' /')[0];
    codeTab = 'findings';
    scrollToId('findings');
  }

  function requestAudit(targetName: string, category: SubmissionCategory = 'code_clause') {
    activeRole = 'engineer';
    reportDraft = { ...reportDraft, category, target: targetName };
    scrollToId('join');
  }

  function openProofLab(section: 'leaderboard' | 'board' | 'blueprint' | 'timeline' = 'leaderboard', targetBoardTab?: BoardTab) {
    proofLabOpen = true;
    if (targetBoardTab) boardTab = targetBoardTab;
    const targetId =
      section === 'board'
        ? 'open-problems'
        : section === 'blueprint'
          ? 'blueprint'
          : section === 'timeline'
            ? 'timeline'
            : 'leaderboard';
    scrollToId(targetId);
  }

  function syncHash() {
    if (typeof window === 'undefined') return;
    const hash = window.location.hash.replace(/^#/, '');
    if (!hash) return;
    if (PROOF_LAB_HASHES.has(hash)) {
      proofLabOpen = true;
      scrollToId(hash);
    } else if (hash === 'map') {
      codeTab = 'map';
      scrollToId(hash);
    } else if (hash === 'charts' || hash === 'studies') {
      codeTab = 'charts';
      scrollToId(hash);
    } else if (hash === 'findings') {
      codeTab = 'findings';
      scrollToId(hash);
    }
  }

  onMount(() => {
    syncHash();
    window.addEventListener('hashchange', syncHash);
    return () => window.removeEventListener('hashchange', syncHash);
  });

  $effect(() => {
    onhead?.(codeAuditHead(locale, rs()));
  });
</script>

<section class="sec sec--ink ca">
  <article class="wrap ca-col">
    <nav class="ca-crumb" aria-label={t.kicker}>
      <PublicLink to="/research#stabileo-research"><span aria-hidden="true">←</span> {t.crumb}</PublicLink>
    </nav>

    <!-- §0 · HERO & LIVE CHECK SHEET -->
    <div class="ca-band" data-band="intro">
      <div class="ca-hero-grid">
        <header class="ca-hero">
          <p class="ca-kicker">{e.hero.eyebrow}</p>
          <h1>{e.hero.h1}</h1>
          <p class="ca-lead">{e.hero.lead}</p>

          <div class="ca-hero-actions" data-testid="ca-hero-cta">
            <a class="btn btn-primary ca-hero-btn" href="#discoveries">
              {e.hero.discoveriesCta} <span aria-hidden="true">↓</span>
            </a>
            <a class="btn btn-ghost ca-hero-btn" href="#check-your-code">
              {e.hero.checkCodeCta} <span aria-hidden="true">↓</span>
            </a>
            <a
              class="btn btn-ghost ca-hero-btn"
              href="#join"
              onclick={() => {
                activeRole = 'engineer';
              }}>{e.hero.reportCta} <span aria-hidden="true">↓</span></a
            >
            <button type="button" class="ca-hero-link" onclick={() => openProofLab('leaderboard')}>
              {e.hero.proofLabLink} <span aria-hidden="true">→</span>
            </button>
          </div>
        </header>

        <HeroCheckSheet onExploreAll={() => openDemo('column')} />
      </div>

      <dl class="ca-stats" aria-label={e.hero.statsLabel} data-testid="ca-stats">
        {#each heroStats as stat (stat.id)}
          <div data-stat={stat.id}>
            <dt>{stat.label}<span>{stat.note}</span></dt>
            <dd>{stat.value}</dd>
          </div>
        {/each}
      </dl>

      <p class="ca-design-note">{t.designNote}</p>

      <nav class="ca-nav" aria-label={e.nav.label} data-testid="ca-nav">
        <div class="ca-nav-links">
          {#each navItems as item (item.href)}
            <a class="ca-nav-link" href={item.href}>{item.label}</a>
          {/each}
        </div>
        <button type="button" class="ca-nav-lab" onclick={() => openProofLab('leaderboard')}>
          {e.nav.proofLab} <span aria-hidden="true">→</span>
        </button>
      </nav>

      <LiveEngineBar
        refreshKey={liveRefreshKey}
        onOpenProofLab={() => openProofLab('board', 'theorems')}
        onJumpHelp={() => jumpSection('join')}
      />
    </div>

    <!-- §1 · LIST OF DISCOVERIES (ALL FOUR PILLARS) -->
    <div class="ca-band" data-band="discoveries" id="discoveries">
      <section class="ca-block" aria-labelledby="ca-sec-discoveries">
        <p class="ca-sec-eyebrow">{e.discoveries.eyebrow}</p>
        <h2 id="ca-sec-discoveries">{e.discoveries.heading}</h2>
        <p class="ca-prose">{e.discoveries.intro}</p>
        <DiscoveriesBoard
          onOpenDemo={openDemo}
          onJumpSection={jumpSection}
          onOpenTimeline={() => openProofLab('timeline')}
        />
      </section>
    </div>

    <!-- §2 · VERIFIED MECHANICS, PAPERS & FIRST AI MILESTONE -->
    <div class="ca-band" data-band="mechanics" id="mechanics">
      <section class="ca-block" aria-labelledby="ca-sec-mechanics">
        <p class="ca-sec-eyebrow">{e.sections.mechanics.eyebrow}</p>
        <h2 id="ca-sec-mechanics">{e.sections.mechanics.heading}</h2>
        <p class="ca-prose">{e.sections.mechanics.intro}</p>
        <MechanicsShowcase onOpenProofLab={(sec) => openProofLab(sec ?? 'board', 'theorems')} />
      </section>
    </div>

    <!-- §3 · CHECK STRUCTURAL SOFTWARE -->
    <div class="ca-band" data-band="software" id="software">
      <section class="ca-block" aria-labelledby="ca-sec-software">
        <p class="ca-sec-eyebrow">{e.sections.software.eyebrow}</p>
        <h2 id="ca-sec-software">{e.sections.software.heading}</h2>
        <p class="ca-prose">{e.sections.software.intro}</p>
        <SoftwareChecks
          onOpenSolverTargets={() => openProofLab('board', 'solvers')}
          onReportDisagreement={() => requestAudit(e.sections.software.disagreePrefix, 'solver_disagreement')}
        />
      </section>
    </div>

    <!-- §4 · BUILDING CODE AUDITS & INTERACTIVE CLIFFS -->
    <div class="ca-band" data-band="codes" id="check-your-code">
      <section class="ca-block" aria-labelledby="ca-sec-codes">
        <p class="ca-sec-eyebrow">{e.sections.checkCode.eyebrow}</p>
        <h2 id="ca-sec-codes">{e.sections.checkCode.heading}</h2>
        <p class="ca-prose">{e.sections.checkCode.intro}</p>

        <CodeLookup
          onJumpFindings={jumpToCodeFindings}
          onOpenDemo={openDemo}
          onRequestAudit={requestAudit}
        />

        <h3 class="ca-subhead">{e.sections.checkCode.topCliffsHeading}</h3>
        <TopCliffsStrip onOpenDemo={openDemo} />
      </section>

      <section class="ca-block" aria-labelledby="ca-explore" id="explorer">
        <h3 id="ca-explore" class="ca-subhead">{e.sections.checkCode.explorerHeading}</h3>
        <p class="ca-prose">{e.sections.checkCode.explorerIntro}</p>
        <ClauseCliffExplorer bind:scenarioId={explorerScenario} />
      </section>

      <section class="ca-block" aria-label={e.sections.checkCode.browserLabel}>
        <div class="ca-tabs" role="tablist" aria-label={e.sections.checkCode.browserLabel}>
          {#each CODE_BROWSER_TABS as tab (tab)}
            <button
              type="button"
              class="ca-tab"
              role="tab"
              id="ca-tab-{tab}"
              aria-selected={codeTab === tab}
              aria-controls="ca-panel-{tab}"
              tabindex={codeTab === tab ? 0 : -1}
              data-code-tab={tab}
              onclick={() => (codeTab = tab)}
              onkeydown={keyedCodeTab}
            >
              {e.sections.checkCode.tabs[tab]}
            </button>
          {/each}
        </div>

        <div id="ca-panel-findings" role="tabpanel" aria-labelledby="ca-tab-findings" hidden={codeTab !== 'findings'}>
          <section id="findings" aria-labelledby="ca-audit">
            <h3 id="ca-audit" class="ca-subhead">{t.audit.heading}</h3>
            <CodeFindings bind:region bind:tier bind:query={findingsQuery} />
          </section>
        </div>

        <div id="ca-panel-map" role="tabpanel" aria-labelledby="ca-tab-map" hidden={codeTab !== 'map'}>
          <section id="map" aria-labelledby="ca-map">
            <h3 id="ca-map" class="ca-subhead">{h.bands.map.heading}</h3>
            <p class="ca-prose">{h.bands.map.intro}</p>
            <WorldCodeMap bind:region />
          </section>
        </div>

        <div id="ca-panel-charts" role="tabpanel" aria-labelledby="ca-tab-charts" hidden={codeTab !== 'charts'}>
          <section id="charts" aria-labelledby="ca-charts">
            <h3 id="ca-charts" class="ca-subhead">{h.bands.charts.heading}</h3>
            <p class="ca-prose">{h.bands.charts.intro}</p>
            <p class="ca-source"><a href={PAPER_URL} rel="noreferrer" target="_blank">{h.charts.source} <span aria-hidden="true">↗</span></a></p>
            <GlobalComparisonCharts />
          </section>

          <section id="studies" aria-labelledby="ca-cross" class="ca-studies">
            <h3 id="ca-cross" class="ca-subhead">{e.sections.checkCode.studiesHeading}</h3>
            <p class="ca-prose">{t.cross.intro}</p>
            <ul class="ca-cross">
              {#each CROSS_CODE as card (card.id)}
                {@const copy = t.cross.cards[card.id]}
                <li data-cross={card.id}>
                  <p class="ca-rule">{copy.rule}</p>
                  <h4>{copy.title}</h4>
                  <strong class="ca-cross-value">{copy.value}</strong>
                  <p>{copy.text}</p>
                  <ul class="ca-cross-links">
                    {#each card.papers as paper (paper)}
                      <li>
                        <PublicLink to={stabileoPaperPath(paper)!} class="btn btn-ghost btn-sm">
                          {fill(t.cross.open, { n: paper })} <span aria-hidden="true">→</span>
                        </PublicLink>
                      </li>
                    {/each}
                  </ul>
                </li>
              {/each}
            </ul>
          </section>
        </div>
      </section>
    </div>

    <!-- §5 · HOW WE CHECK & WHY AI CAN'T HALLUCINATE -->
    <div class="ca-band" data-band="method" id="how-we-check">
      <section class="ca-block" aria-labelledby="ca-sec-method" id="pipeline">
        <p class="ca-sec-eyebrow">{e.sections.howWeCheck.eyebrow}</p>
        <h2 id="ca-sec-method">{e.sections.howWeCheck.heading}</h2>
        <p class="ca-prose">{e.sections.howWeCheck.intro}</p>
        <TitleBlockPipeline />
      </section>
    </div>

    <!-- §6 · HOW TO HELP (4 ROLE TABS) -->
    <div class="ca-band" data-band="help" id="join">
      <section class="ca-block" aria-labelledby="ca-sec-help">
        <p class="ca-sec-eyebrow">{e.sections.help.eyebrow}</p>
        <h2 id="ca-sec-help">{e.sections.help.heading}</h2>
        <p class="ca-prose">{e.sections.help.intro}</p>
        <HelpByRole
          bind:activeRole
          bind:draft={reportDraft}
          onOpenProofLab={() => openProofLab('board', 'theorems')}
          onSubmitted={() => (liveRefreshKey += 1)}
        />
      </section>
    </div>

    <!-- COLLAPSIBLE RESEARCHER & PROOF LAB -->
    <div class="ca-band" data-band="proofs" id="proofs">
      <details class="ca-lab" bind:open={proofLabOpen} data-testid="proof-lab">
        <summary class="ca-lab-summary">
          <span class="ca-lab-eyebrow">{e.sections.proofLab.eyebrow}</span>
          <strong>{e.sections.proofLab.summaryTitle}</strong>
          <span class="ca-lab-note">{e.sections.proofLab.summaryNote}</span>
        </summary>

        <div class="ca-lab-body">
          <section class="ca-block" aria-labelledby="ca-leaderboard" id="leaderboard">
            <h2 id="ca-leaderboard">{e.sections.proofLab.leaderboardHeading}</h2>
            <p class="ca-prose">{h.bands.leaderboard.intro}</p>
            <ProverLeaderboard />
          </section>

          <section class="ca-block" aria-labelledby="ca-board" id="open-problems">
            <h2 id="ca-board">{e.sections.proofLab.boardHeading}</h2>
            <p class="ca-prose">{h.bands.board.intro}</p>
            <OpenProvingBoard bind:tab={boardTab} />
          </section>

          <section class="ca-block" aria-labelledby="ca-blueprint" id="blueprint">
            <h2 id="ca-blueprint">{e.sections.proofLab.blueprintHeading}</h2>
            <p class="ca-prose">{h.bands.pipeline.intro}</p>
            <LeanBlueprint />
          </section>

          <section class="ca-block" aria-labelledby="ca-progress" id="progress">
            <h2 id="ca-progress">{e.sections.proofLab.progressHeading}</h2>
            <ProgressChart />
          </section>

          <section class="ca-block" aria-labelledby="ca-feed" id="timeline">
            <h2 id="ca-feed">{e.sections.proofLab.timelineHeading}</h2>
            <p class="ca-prose">{h.bands.feed.intro}</p>
            <DiscoveryFeed />
          </section>
        </div>
      </details>
    </div>

    <!-- FOOTER BAND · COMMITTEE TRACKER, RECENT UPDATES, DATA & CITATION -->
    <div class="ca-band" data-band="reproduce" id="recent">
      <section class="ca-block" aria-labelledby="ca-reproduce" id="reproduce">
        <CommitteeTracker />

        <div class="ca-recent">
          <div class="ca-recent-head">
            <h3>{e.sections.footer.recentHeading}</h3>
            <button type="button" class="ca-hero-link" onclick={() => openProofLab('timeline')}>
              {e.sections.footer.showAllTimeline} <span aria-hidden="true">↑</span>
            </button>
          </div>
          <DiscoveryFeed limit={3} />
        </div>

        <LedgerLinks />

        <h2 id="ca-reproduce">{t.reproduce.heading}</h2>
        <p class="ca-prose">{t.reproduce.intro} {t.reproduce.root}</p>
        <pre class="ca-pre" lang="en"><code>{REPRODUCE.join('\n')}</code></pre>
        <ul class="ca-links ca-links-list">
          <li><a href={REPORT_URL} rel="noreferrer" target="_blank">{t.reproduce.report} <span aria-hidden="true">↗</span></a></li>
          <li><a href={LEAN_ROOT} rel="noreferrer" target="_blank" data-kind="lean">{t.reproduce.lean} <span aria-hidden="true">↗</span></a></li>
          <li><a href={CODECHECK_URL} rel="noreferrer" target="_blank">{t.reproduce.codecheck} <span aria-hidden="true">↗</span></a></li>
        </ul>
        <h3>{t.reproduce.cite}</h3>
        <p class="ca-citation">{t.reproduce.citation} <a href={url}>{url}</a></p>
        <p class="ca-design-note ca-foot-note">{t.designNote}</p>
      </section>
    </div>
  </article>
</section>

<style>
  .ca {
    padding-top: clamp(3rem, 5vw, 4rem);
    padding-bottom: 3rem;
    color: var(--fg);
  }
  .ca-col {
    max-width: 68rem;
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
    gap: 0.25rem;
    min-height: 44px;
    min-width: 44px;
    max-width: 100%;
    box-sizing: border-box;
    overflow-wrap: anywhere;
  }
  .ca-hero-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: 1.5rem 2rem;
    align-items: start;
    margin-top: 0.4rem;
  }
  @media (min-width: 58rem) {
    .ca-hero-grid {
      grid-template-columns: minmax(0, 1.05fr) minmax(0, 0.95fr);
    }
  }
  .ca-hero {
    display: grid;
    gap: 0.7rem;
    min-width: 0;
  }
  .ca-kicker,
  .ca-sec-eyebrow {
    margin: 0;
    font: 700 0.76rem/1.3 var(--lp-mono);
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--accent-text);
  }
  h1 {
    font-family: var(--lp-display);
    font-size: clamp(1.95rem, 4vw, 2.75rem);
    line-height: 1.08;
    margin: 0;
    max-width: none;
    color: var(--fg);
    text-wrap: balance;
  }
  h2 {
    font-family: var(--lp-display);
    font-size: clamp(1.38rem, 2.5vw, 1.75rem);
    line-height: 1.18;
    margin: 0.35rem 0 0.65rem;
    color: var(--fg);
  }
  h3,
  .ca-subhead {
    font-size: 1.08rem;
    margin: 1.4rem 0 0.55rem;
    color: var(--fg);
  }
  .ca-lead {
    margin: 0;
    font-size: 1.02rem;
    line-height: 1.55;
    color: var(--fg-2);
  }
  .ca-hero-actions {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.55rem 1rem;
    margin-top: 0.25rem;
  }
  .ca-hero-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 44px;
    white-space: normal;
  }
  .ca-hero-link {
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 44px;
    padding: 0;
    border: 0;
    background: transparent;
    color: var(--fg);
    font: 600 0.9rem/1.3 var(--lp-sans);
    text-decoration: underline;
    text-decoration-color: var(--lp-accent);
    text-underline-offset: 4px;
    cursor: pointer;
  }
  .ca-hero-link:hover {
    color: var(--lp-accent);
  }
  .ca-stats {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(min(100%, 11rem), 1fr));
    gap: 0.85rem 1.25rem;
    margin: 1.4rem 0 0.65rem;
    padding: 0.95rem 0;
    border-top: 1px solid var(--card-hair);
    border-bottom: 1px solid var(--card-hair);
  }
  @media (min-width: 52rem) {
    .ca-stats {
      grid-template-columns: repeat(4, minmax(0, 1fr));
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
    font-size: 0.86rem;
    line-height: 1.3;
    color: var(--fg);
  }
  .ca-stats dt span {
    color: var(--fg-2);
    font: 500 0.76rem/1.35 var(--lp-mono);
  }
  .ca-design-note {
    margin: 0 0 0.75rem;
    font-size: 0.84rem;
    color: var(--fg-2);
  }
  .ca-foot-note {
    margin-top: 1rem;
  }
  .ca-nav {
    position: static;
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.45rem;
    padding: 0.45rem 0;
    background: var(--bg);
    border-bottom: 1px solid var(--card-hair);
  }
  @media (min-width: 45rem) and (min-height: 32rem) {
    .ca-nav {
      position: sticky;
      top: var(--lp-nav-h, 3.625rem);
      z-index: 20;
    }
  }
  .ca-nav-links {
    display: flex;
    flex-wrap: wrap;
    gap: 0.35rem;
  }
  @media (max-width: 44rem) {
    .ca-nav-links {
      flex-wrap: nowrap;
      overflow-x: auto;
      scrollbar-width: thin;
      max-width: 100%;
    }
  }
  .ca-nav-link,
  .ca-nav-lab {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 0.25rem;
    min-height: 44px;
    padding: 0.25rem 0.75rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: var(--card);
    color: var(--fg);
    font: 600 0.82rem/1.2 var(--lp-sans);
    text-decoration: none;
    white-space: nowrap;
    cursor: pointer;
  }
  .ca-nav-lab {
    border-style: dashed;
    color: var(--accent-text);
  }
  .ca-nav-link:hover,
  .ca-nav-lab:hover {
    border-color: var(--lp-accent);
  }
  .ca-nav-link:focus-visible,
  .ca-nav-lab:focus-visible,
  .ca-tab:focus-visible,
  .ca-hero-link:focus-visible {
    outline: 2px solid var(--lp-accent);
    outline-offset: 2px;
  }
  .ca-prose {
    max-width: 54rem;
    margin: 0 0 1rem;
    font-size: 0.96rem;
    line-height: 1.56;
    color: var(--fg-2);
  }
  .ca-band {
    min-width: 0;
    scroll-margin-top: 7.75rem;
  }
  .ca-band + .ca-band {
    margin-top: 2rem;
    padding-top: 1.75rem;
    border-top: 1px solid var(--card-hair);
  }
  .ca-block {
    min-width: 0;
    scroll-margin-top: 7.75rem;
  }
  .ca-block + .ca-block {
    margin-top: 1.5rem;
  }
  .ca-tabs {
    display: flex;
    flex-wrap: wrap;
    gap: 0.45rem;
    margin-bottom: 1rem;
    padding-bottom: 0.55rem;
    border-bottom: 1px solid var(--card-hair);
  }
  .ca-tab {
    min-height: 44px;
    padding: 0.35rem 0.9rem;
    border: 1px solid var(--card-hair);
    border-radius: 999px;
    background: var(--card);
    color: var(--fg);
    font: 600 0.86rem/1.25 var(--lp-sans);
    cursor: pointer;
  }
  .ca-tab[aria-selected='true'] {
    border-color: var(--lp-accent);
    border-bottom-width: 3px;
    background: var(--st-surface);
    color: var(--accent-text);
    font-weight: 700;
  }
  .ca-source {
    margin: -0.45rem 0 0.5rem;
  }
  .ca-studies {
    margin-top: 1.75rem;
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
    gap: 0.45rem;
    min-width: 0;
    padding-top: 0.75rem;
    border-top: 1px solid var(--card-hair);
    font-size: 0.92rem;
    line-height: 1.5;
  }
  .ca-cross p,
  .ca-cross h4 {
    margin: 0;
  }
  .ca-cross h4 {
    font-size: 1rem;
    color: var(--fg);
  }
  .ca-rule {
    font: 600 0.76rem var(--lp-mono);
    letter-spacing: 0.04em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .ca-cross-value {
    font: 600 1.25rem/1.2 var(--lp-display);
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
    white-space: normal;
  }
  .ca-lab {
    border: 1px dashed var(--hair);
    border-radius: 6px;
    background: var(--card);
    padding: 0.9rem 1.1rem;
  }
  .ca-lab-summary {
    display: grid;
    gap: 0.2rem;
    min-height: 44px;
    min-width: 44px;
    cursor: pointer;
    list-style: none;
    padding: 0.25rem 0;
  }
  .ca-lab-summary::-webkit-details-marker {
    display: none;
  }
  .ca-lab-eyebrow {
    font: 700 0.75rem/1.3 var(--lp-mono);
    text-transform: uppercase;
    letter-spacing: 0.06em;
    color: var(--accent-text);
  }
  .ca-lab-summary strong {
    font-size: 1.05rem;
    color: var(--fg);
  }
  .ca-lab-note {
    font-size: 0.86rem;
    line-height: 1.45;
    color: var(--fg-2);
  }
  .ca-lab-body {
    display: grid;
    gap: 2rem;
    margin-top: 1.25rem;
    padding-top: 1.25rem;
    border-top: 1px solid var(--card-hair);
  }
  .ca-recent {
    margin: 1.5rem 0;
    display: grid;
    gap: 0.75rem;
  }
  .ca-recent-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 0.5rem 1rem;
  }
  .ca-recent-head h3 {
    margin: 0;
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
  .ca-pre {
    margin: 0 0 1.25rem;
    padding: 0.75rem 1rem;
    overflow-x: auto;
    background: var(--card);
    border-left: 3px solid var(--card-hair);
    font: 0.85rem/1.6 var(--lp-mono);
  }
  .ca-citation {
    max-width: 48rem;
    margin: 0;
    font-size: 0.94rem;
    overflow-wrap: anywhere;
  }
</style>
