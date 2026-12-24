<script lang="ts">
  import { tPublic as t, publicI18n } from '../../../lib/i18n/store.svelte';
  import { coverageSummary, type CoverageSummary } from '../../../lib/coverage/summary';
  import PublicLink from '../PublicLink.svelte';

  let summary = $state<CoverageSummary | null>(null);

  $effect(() => {
    let live = true;
    void import('virtual:coverage-census').then(
      (m) => { if (live) summary = coverageSummary(m.default); },
      () => {},
    );
    return () => { live = false; };
  });

  const format = (n: number) => new Intl.NumberFormat(publicI18n.locale).format(n);
  const stats = $derived(summary ? [
    { n: summary.languages, label: t('landing.mapCovLanguages') },
    { n: summary.codes, label: t('landing.mapCovCodes') },
    { n: summary.places, label: t('landing.mapCovPlaces') },
  ] : []);
</script>

<aside class="cov-link" aria-labelledby="cov-link-title" data-testid="community-coverage">
  <div class="cov-text">
    <h2 id="cov-link-title">{t('landing.mapCoverageH')}</h2>
    <p>{t('landing.mapCoverageP')}</p>
    <PublicLink to="/coverage" class="btn btn-primary cov-cta">{t('landing.mapCoverageCta')} →</PublicLink>
  </div>
  {#if stats.length}
    <dl class="cov-stats">
      {#each stats as s (s.label)}
        <div><dt>{s.label}</dt><dd>{format(s.n)}</dd></div>
      {/each}
    </dl>
  {/if}
</aside>

<style>
  .cov-link {
    display: grid;
    grid-template-columns: minmax(0, 1.3fr) minmax(0, 1fr);
    gap: 1.5rem 3rem;
    align-items: center;
    margin-top: 1rem;
    padding: clamp(1.25rem, 3vw, 2rem);
    background: var(--card);
    border: 1px solid var(--hair);
    border-top: 3px solid var(--lp-accent);
  }
  .cov-text h2 {
    margin: 0 0 0.5rem;
    font-size: clamp(1.25rem, 2.2vw, 1.6rem);
    line-height: 1.2;
    color: var(--fg);
  }
  .cov-text p { margin: 0 0 1.1rem; max-width: 56ch; color: var(--fg-2); }
  .cov-stats {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1rem;
    margin: 0;
  }
  .cov-stats div {
    display: flex;
    flex-direction: column;
    justify-content: flex-start;
    gap: 0.3rem;
    padding-left: 0.9rem;
    border-left: 1px solid var(--hair);
  }
  .cov-stats dd {
    order: -1;
    margin: 0;
    font-family: var(--lp-mono);
    font-size: clamp(1.8rem, 3.4vw, 2.6rem);
    font-weight: 500;
    line-height: 1;
    color: var(--fg);
    font-variant-numeric: tabular-nums;
  }
  .cov-stats dt {
    font-family: var(--lp-mono);
    font-size: 0.72rem;
    letter-spacing: 0.05em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  @media (max-width: 760px) {
    .cov-link { grid-template-columns: 1fr; }
  }
</style>
