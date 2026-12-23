<script lang="ts">
  import { tPublic as t, publicI18n } from '../../lib/i18n/store.svelte';
  import { coverageSummary, type CoverageSummary } from '../../lib/coverage/summary';
  import Eyebrow from './Eyebrow.svelte';
  import PublicLink from './PublicLink.svelte';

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
    { n: summary.codes, label: t('landing.mapCovCodes') },
    { n: summary.places, label: t('landing.mapCovPlaces') },
    { n: summary.languages, label: t('landing.mapCovLanguages') },
  ] : []);

  const programs: { name: string; how: 'both' | 'files' | 'live' }[] = [
    { name: 'SAP2000', how: 'both' },
    { name: 'ETABS', how: 'both' },
    { name: 'STAAD.Pro', how: 'both' },
    { name: 'Revit', how: 'both' },
    { name: 'Tekla Structures', how: 'both' },
    { name: 'IDEA StatiCa', how: 'files' },
    { name: 'RFEM · SCIA · FEM-Design (SAF)', how: 'files' },
    { name: 'IFC 4', how: 'files' },
    { name: 'Excel', how: 'files' },
    { name: 'DXF', how: 'files' },
  ];
</script>

<section class="sec sec--paper connect" data-section="connect" id="connect" aria-labelledby="connect-title">
  <div class="wrap">
    <div class="cn-head">
      <div>
        <Eyebrow n="E" label={t('landing.connEb')} />
        <h2 id="connect-title" class="display">{t('landing.connH')} <em>{t('landing.connH2')}</em></h2>
      </div>
      <p class="lead">{t('landing.connP')}</p>
    </div>

    <div class="cn-grid">
      <article class="cn-card">
        <h3>{t('landing.connCodesH')}</h3>
        <p>{t('landing.connCodesP')}</p>
        {#if stats.length}
          <dl class="cn-stats">
            {#each stats as s (s.label)}
              <div><dt>{s.label}</dt><dd>{format(s.n)}</dd></div>
            {/each}
          </dl>
        {/if}
        <PublicLink to="/coverage" class="link-arrow">{t('landing.mapCoverageCta')}</PublicLink>
      </article>

      <article class="cn-card">
        <h3>{t('landing.connIntH')} <span class="badge badge-dev">{t('landing.badgeBeta')}</span></h3>
        <p>{t('landing.connIntP')}</p>
        <ul class="cn-programs">
          {#each programs as p (p.name)}
            <li>
              <span class="cn-name">{p.name}</span>
              <span class="cn-how">
                {#if p.how !== 'live'}<span class="cn-tag">{t('landing.connFiles')}</span>{/if}
                {#if p.how !== 'files'}<span class="cn-tag cn-tag--live">{t('landing.connLive')}</span>{/if}
              </span>
            </li>
          {/each}
        </ul>
        <PublicLink to="/integrations" class="link-arrow">{t('landing.connAll')}</PublicLink>
      </article>
    </div>
  </div>
</section>

<style>
  .cn-head {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: 1.25rem 3.5rem;
    align-items: end;
  }
  .cn-head h2 { margin: 0; font-size: clamp(2.1rem, 4.4vw, 3.6rem); line-height: 1.03; letter-spacing: -0.025em; }
  .cn-head .lead { margin: 0; }
  .cn-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) minmax(0, 1.25fr);
    gap: 0.9rem;
    margin-top: clamp(2rem, 4vw, 3rem);
  }
  .cn-card {
    display: flex;
    flex-direction: column;
    gap: 0.4rem;
    padding: clamp(1.25rem, 2.5vw, 1.9rem);
    border: 1px solid var(--card-hair);
    border-radius: 16px;
    background: var(--card);
  }
  .cn-card h3 { display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; margin: 0; font-size: 1.3rem; }
  .cn-card > p { margin: 0 0 1rem; color: var(--fg-2); font-size: 0.92rem; max-width: 52ch; }
  .cn-stats { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1rem; margin: 0 0 1.5rem; }
  .cn-stats div { display: flex; flex-direction: column; gap: 0.35rem; padding-left: 0.9rem; border-left: 1px solid var(--hair); }
  .cn-stats dd { order: -1; margin: 0; font-family: var(--lp-mono); font-size: clamp(2rem, 3.6vw, 2.9rem); line-height: 1; color: var(--fg); font-variant-numeric: tabular-nums; }
  .cn-stats dt { font-family: var(--lp-mono); font-size: 0.7rem; letter-spacing: 0.05em; text-transform: uppercase; color: var(--fg-2); }
  .cn-programs {
    list-style: none;
    margin: 0 0 1.25rem;
    padding: 0;
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 0.45rem;
  }
  .cn-programs li {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 0.6rem;
    padding: 0.55rem 0.75rem;
    border: 1px solid var(--card-hair);
    border-radius: 10px;
    background: var(--bg);
  }
  .cn-name { font-weight: 600; font-size: 0.86rem; color: var(--fg); }
  .cn-how { display: flex; gap: 0.3rem; flex: none; }
  .cn-tag { padding: 0.1rem 0.45rem; border: 1px solid var(--card-hair); border-radius: 999px; font-family: var(--lp-mono); font-size: 0.62rem; letter-spacing: 0.04em; text-transform: uppercase; color: var(--fg-2); }
  .cn-tag--live { color: var(--dev); border-color: color-mix(in srgb, var(--dev) 40%, transparent); }
  @media (max-width: 900px) {
    .cn-head, .cn-grid { grid-template-columns: 1fr; }
  }
  @media (max-width: 560px) {
    .cn-programs { grid-template-columns: 1fr; }
  }
</style>
