<script lang="ts">
  import { tPublic as t, tpPublic as tp, publicI18n } from '../../../lib/i18n/store.svelte';
  import { applyPageMeta, breadcrumbs, restorePageMeta } from '../../../lib/page-meta';
  import { countryLabel, loadCommunity, type Community } from '../../../lib/community';
  import Eyebrow from '../Eyebrow.svelte';
  import LandingFooter from '../LandingFooter.svelte';
  import OpenEditorButton from '../OpenEditorButton.svelte';
  import CommunityGrowthChart from './CommunityGrowthChart.svelte';
  import CommunityMap from './CommunityMap.svelte';
  import CoverageLink from './CoverageLink.svelte';
  import '../landing.css';

  const DBIP = { href: 'https://db-ip.com', text: 'IP Geolocation by DB-IP' };

  let data = $state<Community | null>(null);
  let settled = $state(false);

  $effect(() => {
    applyPageMeta({
      title: t('landing.mapMetaTitle'),
      description: t('landing.mapMetaDescription'),
      locale: publicI18n.locale,
      path: '/map',
      graph: [breadcrumbs(publicI18n.locale, [['Stabileo', '/'], [t('landing.mapH'), '/map']])],
    });
    return () => restorePageMeta();
  });

  $effect(() => {
    let live = true;
    void loadCommunity().then((value) => {
      if (!live) return;
      data = value;
      settled = true;
    });
    return () => { live = false; };
  });

  const format = (n: number) => new Intl.NumberFormat(publicI18n.locale).format(n);
</script>

<div class="landing community-site">
  <main class="sec sec--paper community" data-section="community" aria-labelledby="community-title">
    <div class="wrap">
      <Eyebrow n="" label={t('landing.mapEyebrow')} />
      <h1 id="community-title" class="display">{t('landing.mapH')}</h1>

      {#if data}
        <p class="lead" data-testid="community-lead">
          {data.countries.length > 1
            ? tp('landing.mapLead', { accounts: format(data.accounts), countries: format(data.countries.length) })
            : tp('landing.mapLeadUsers', { accounts: format(data.accounts) })}
        </p>

        {#if data.growth.length >= 2}
          <CommunityGrowthChart points={data.growth} variant="full" />
        {/if}

        {#if data.countries.length}
          <div class="community-map">
            <CommunityMap countries={data.countries} cities={data.cities} />
          </div>
          <CoverageLink />

          <h2 class="community-h">{t('landing.mapCountries')}</h2>
          <ol class="community-list" data-testid="community-countries">
            {#each data.countries as c (c.country)}
              <li><span>{countryLabel(c.country, publicI18n.locale)}</span><span class="community-n">{format(c.count)}</span></li>
            {/each}
          </ol>
          <p class="community-note">{t('landing.mapNote')}</p>
          <p class="community-credit"><a href={DBIP.href} rel="noopener">{DBIP.text}</a></p>
        {:else}
          <p class="community-note" role="status" data-testid="community-no-places">{t('landing.mapUnavailable')}</p>
          <CoverageLink />
        {/if}
      {:else if settled}
        <p class="lead" role="status" data-testid="community-unavailable">{t('landing.mapUnavailable')}</p>
        <CoverageLink />
      {:else}
        <p class="lead" aria-busy="true">{t('landing.mapLoading')}</p>
      {/if}

      <p class="community-cta"><OpenEditorButton class="btn btn-primary btn-lg">{t('landing.heroCtaPrimary')}</OpenEditorButton></p>
    </div>
  </main>
  <LandingFooter />
</div>

<style>
  .landing .community {
    min-height: 100vh;
    padding-top: clamp(2rem, 4.5vw, 3.5rem);
    padding-bottom: clamp(3rem, 6vw, 5rem);
  }
  .landing .community h1 { max-width: 28ch; margin-bottom: 0.75rem; }
  .landing .community .lead { margin-bottom: 0; }
  .community-map {
    margin-top: 1.75rem;
    padding: clamp(0.75rem, 2vw, 1.5rem);
    background: var(--card);
    border: 1px solid var(--hair);
  }
  .community-h {
    margin: 2.5rem 0 0.75rem;
    font-family: var(--lp-mono);
    font-size: 0.75rem;
    font-weight: 500;
    letter-spacing: 0.08em;
    text-transform: uppercase;
    color: var(--fg-2);
  }
  .community-list {
    list-style: none;
    margin: 0;
    padding: 0;
    columns: 4 12rem;
    column-gap: 2rem;
  }
  .community-list li {
    display: flex;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.35rem 0;
    border-bottom: 1px solid var(--hair);
    break-inside: avoid;
    color: var(--fg);
  }
  .community-n { font-family: var(--lp-mono); color: var(--fg-2); font-variant-numeric: tabular-nums; }
  .community-note { max-width: 70ch; margin-top: 1.75rem; font-size: 0.9rem; color: var(--fg-2); }
  .community-credit { margin-top: 0.5rem; font-family: var(--lp-mono); font-size: 0.72rem; }
  .community-credit a { color: var(--fg-2); }
  .community-cta { margin-top: 2rem; }
</style>
