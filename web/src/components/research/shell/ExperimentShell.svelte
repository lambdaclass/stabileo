<script lang="ts">
  /**
   * The page of one runnable paper: a header, then two panes. Left, the article (our words: what
   * the paper shows, the model, how we reproduced it, the comparison, limitations, Cite this).
   * Right, sticky, the app: Stabileo's viewer, the controls, the step player, the plots. On narrow
   * screens the app comes first and the article follows. Badges come from the catalogue, whose
   * statuses CI derives from evidence files.
   */
  import { bibliography } from '../catalogue';
  import type { Snippet } from 'svelte';
  import catalog from '../../../../../research/papers.json';
  import PublicLink from '../../landing/PublicLink.svelte';
  import { fieldName, rs } from '../i18n';
  import { paperTextLocale } from '../text-locale';
  import { comparisonPasses, provideExperiment, type ExperimentActions, type Check, type PublishedRow } from './context';
  import VerificationSummary from './VerificationSummary.svelte';
  import ComparisonTable from './ComparisonTable.svelte';
  import { BUILD_COMMIT } from '../../../lib/build-info';
  import { paperHead } from '../head.svelte';

  type Props = {
    paperId: string;
    citationAuthors?: string;
    name: string;
    lead: string;
    /** Passed / total of the validation checks, when the experiment has them. */
    checks?: { passed: number; total: number } | null;
    /** What the experiment is checked against; defaults from `checks` and the catalogue. */
    verification?: { reference: Check; published?: Check } | null;
    publishedLabel?: string;
    referenceLabel?: string | null;
    /** The rows of published_comparison.json, shown as the paper against Stabileo. */
    comparison?: PublishedRow[] | null;
    /** Translated row names by row id; rows without one show the JSON's English name. */
    comparisonNames?: Record<string, string>;
    actions: ExperimentActions;
    /** Where the implementation lives, for Cite this and the source link. */
    sourcePath: string;
    article: Snippet;
    app: Snippet;
    /** One column with the app first and not sticky (e.g. while an embedded editor is shown). */
    wide?: boolean;
    compactHeader?: boolean;
    locale?: string;
    /** Keep the title above the experiment and put detailed context in the article. */
    introInArticle?: boolean;
    /** Replaces "reproduction of" in Cite this when the page does not reproduce the paper. */
    citationRelation?: string;
  };
  let { paperId, citationAuthors, name, lead, checks = null, verification = null, referenceLabel = null, publishedLabel, comparison = null, comparisonNames = {}, actions, sourcePath, article, app, wide = false, locale, citationRelation, compactHeader = false, introInArticle = true }: Props = $props();
  provideExperiment(actions);

  const entry = catalog.papers.find((p) => p.id === paperId)!;
  const paper = { ...entry, crossref: bibliography(entry) };
  const commit = BUILD_COMMIT;
  const s = $derived(rs());
  const authors = $derived(citationAuthors ?? paper.crossref.authors.join(', '));
  $effect(() => {
    paperHead.current = { paperId, name, lead };
  });

</script>

{#snippet introduction()}
      <p class="rs-cite">
        {s.afterAuthors} <span lang="en">{#if authors}{authors},{' '}{/if}“{paper.crossref.title}”{#if paper.crossref.venue}, <em>{paper.crossref.venue}</em>{/if} ({paper.crossref.year}),
        <a href="https://doi.org/{paper.doi}" rel="noreferrer" target="_blank">{"doi:"}{paper.doi}</a></span>.
      </p>
      <VerificationSummary
        reference={verification?.reference ?? (checks ? { kind: 'checks', passed: checks.passed, total: checks.total, href: '#checks' } : { kind: 'none', why: '' })}
        published={comparison ? { kind: 'checks', passed: comparison.filter(comparisonPasses).length, total: comparison.length, href: '#comparison' } : verification?.published ?? { kind: 'none', why: s.notComparedWhy }}
        {referenceLabel} {publishedLabel}
      />
      {#if comparison?.length}<div id="comparison"><ComparisonTable rows={comparison} names={comparisonNames} /></div>{/if}
      <p class="rs-lead" lang={locale ?? paperTextLocale(paperId)}>{lead}</p>
{/snippet}

<section class="sec sec--ink rs-shell">
  <div class="wrap rs-shell-wrap" class:rs-split={!wide}>
    <header class="rs-shell-head" class:rs-compact={compactHeader}>
      <p class="rs-crumb"><PublicLink to="/research">{s.research}</PublicLink> / {fieldName(paper.area)}</p>
      <h1 lang={locale ?? paperTextLocale(paperId)}>{name}</h1>
      {#if !introInArticle}{@render introduction()}{/if}
    </header>
    <div class="rs-shell-grid" class:rs-wide={wide}>
      <aside lang={locale} class="rs-shell-app" aria-label={s.theExperiment}>
        {@render app()}
      </aside>
      <article class="rs-shell-article rs-prose" lang={locale ?? paperTextLocale(paperId)}>
        {#if introInArticle}{@render introduction()}{/if}
        {@render article()}
        <h2 id="cite">{s.citeThis}</h2>
        <p class="rs-citebox">
          {s.citationTitle}{name}{citationRelation ?? s.reproductionOf} {authors} ({paper.crossref.year}{"), doi:"}{paper.doi}{s.implementationLabel} <a href="https://github.com/lambdaclass/stabileo/tree/{commit}/{sourcePath}" rel="noreferrer" target="_blank">{sourcePath} {s.atCommit} {commit}</a>{s.engineCitation}
        </p>
      </article>
    </div>
  </div>
</section>

<style>
  .rs-shell {
    padding-top: clamp(4.5rem, 8vw, 6rem);
    padding-bottom: 3rem;
  }
  .rs-shell-wrap {
    --lp-gut: clamp(1rem, 3vw, 2.5rem);
    max-width: 96rem;
  }
  .rs-shell-head {
    max-width: 60rem;
    margin-bottom: 1.5rem;
  }
  .rs-shell-head h1 {
    font-family: var(--lp-display);
    font-size: clamp(2rem, 4.5vw, 3rem);
    line-height: 1.1;
    margin: 0.25rem 0 0.75rem;
    color: var(--fg);
  }
  @media (max-width: 700px) {
    .rs-compact .rs-cite { display: none; }
  }
  @media (max-height: 30rem) {
    .rs-shell:has(.rs-compact) { padding-top: 1rem; }
    .rs-shell-head.rs-compact { margin-bottom: 0.5rem; }
    .rs-shell-head.rs-compact h1 { font-size: 1.5rem; margin: 0.15rem 0 0.25rem; max-width: none; }
  }
  .rs-crumb,
  .rs-cite {
    color: var(--fg-2);
    font-size: 0.95rem;
  }
  .rs-crumb :global(a),
  .rs-cite a,
  .rs-citebox a {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .rs-lead {
    color: var(--fg);
    font-size: 1.05rem;
  }
  /* Below 70rem the experiment comes first, right after the lead, and the article follows. */
  .rs-shell-grid {
    display: flex;
    flex-direction: column;
    gap: 2rem;
  }
  .rs-shell-app {
    order: -1;
  }
  .rs-shell-article,
  .rs-shell-app {
    min-width: 0;
  }
  @media (min-width: 70rem) {
    .rs-split {
      display: grid;
      grid-template-columns: minmax(30rem, 38rem) minmax(28rem, 1fr);
      grid-template-rows: auto 1fr;
      column-gap: 3rem;
      align-items: start;
    }
    /* The grid box carries no role or ARIA; its children become the wrap's grid items. Anything
       besides the head, article and app spans both columns below them instead of being auto-placed
       into the app's column. */
    .rs-split .rs-shell-grid { display: contents; }
    .rs-split > *,
    .rs-split .rs-shell-grid > * { grid-column: 1 / -1; grid-row: auto; }
    .rs-split .rs-shell-head { grid-column: 1; grid-row: 1; }
    .rs-split .rs-shell-article { grid-column: 1; grid-row: 2; }
    .rs-split .rs-shell-app { grid-column: 2; grid-row: 1 / span 2; }
    /* The research page scrolls inside `.landing.research`, which already starts below the nav,
       so the sticky offset is measured from there and the pane ends inside the window. The pane
       scrolls on its own when its controls do not fit; the shadows say there is more. */
    .rs-shell-app {
      order: 0;
      position: sticky;
      top: 0.75rem;
      height: calc(100dvh - var(--lp-nav-h, 3.6rem) - 1.5rem);
      overflow-x: hidden;
      overflow-y: auto;
      scrollbar-width: thin;
      scrollbar-gutter: stable;
      padding-right: 0.25rem;
      background:
        linear-gradient(var(--bg), transparent) top / 100% 1.25rem no-repeat local,
        linear-gradient(transparent, var(--bg)) bottom / 100% 1.25rem no-repeat local,
        linear-gradient(rgba(0, 0, 0, 0.16), transparent) top / 100% 0.5rem no-repeat scroll,
        linear-gradient(transparent, rgba(0, 0, 0, 0.16)) bottom / 100% 0.5rem no-repeat scroll;
    }
    /* Without tabs the controls sit below the model: keep the model in view while they scroll. */
    .rs-shell-grid:not(.rs-wide) .rs-shell-app:not(:has([role='tablist'])) :global(.rs-viewer-host) {
      position: sticky;
      top: 0;
      z-index: 2;
      background: var(--bg);
    }
    .rs-shell-grid.rs-wide {
      display: flex;
      flex-direction: column;
    }
    .rs-wide .rs-shell-app {
      order: -1;
      position: static;
      height: auto;
      overflow: visible;
    }
  }
  :global(.research .mobile-sticky) {
    display: none;
  }
  .rs-shell-article {
    overflow-wrap: anywhere;
    max-width: var(--rs-measure);
  }
  .rs-shell-article :global(a) {
    color: inherit;
    text-decoration: underline;
    text-underline-offset: 2px;
  }
  .rs-citebox {
    font: var(--rs-small)/1.6 var(--st-sans);
    color: var(--fg-2);
    border: 1px solid var(--hair);
    border-radius: 4px;
    padding: 0.75rem 1rem;
  }
</style>
