<script lang="ts">
  import { tPublic as t, tpPublic as tp, publicI18n } from '../../../lib/i18n/store.svelte';
  import { loadCommunity, type Community } from '../../../lib/community';
  import PublicLink from '../PublicLink.svelte';
  import CommunityGrowthChart from './CommunityGrowthChart.svelte';

  let data = $state<Community | null>(null);
  let settled = $state(false);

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

{#if !settled || data}
  <div class="hero-community" data-testid="landing-community">
    {#if data}
      <PublicLink to="/map" class="hero-community-link">
        <span class="hero-community-row">
          <span class="hero-community-n" data-testid="landing-community-count">{format(data.accounts)}</span>
          <span class="hero-community-text">
            {data.countries.length > 1 ? tp('landing.communityCountries', { countries: format(data.countries.length) }) : t('landing.communityUsers')}
          </span>
          <span class="hero-community-map">{t('landing.communityMap')}</span>
        </span>
        {#if data.growth.length >= 2}
          <CommunityGrowthChart points={data.growth} variant="compact" />
        {/if}
      </PublicLink>
    {/if}
  </div>
{/if}
