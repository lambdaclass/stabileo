<script lang="ts">
  import { tPublic as t, publicI18n } from '../../lib/i18n/store.svelte';
  import { applyPageMeta, breadcrumbs, restorePageMeta } from '../../lib/page-meta';
  import LandingPricing from './LandingPricing.svelte';
  import { OFFER_PUBLISHED } from '../../lib/site-offer';
  import LandingFooter from './LandingFooter.svelte';
  import './landing.css';

  $effect(() => {
    applyPageMeta({
      title: t('landing.pricesMetaTitle'),
      description: t('landing.pricesMetaDescription'),
      locale: publicI18n.locale,
      path: '/prices',
      graph: [breadcrumbs(publicI18n.locale, [['Stabileo', '/'], [t('landing.navPricing'), '/prices']])],
    });
    return () => restorePageMeta();
  });
</script>

<!-- svelte-ignore a11y_no_noninteractive_tabindex -->
<div class="landing prices-site" tabindex="0">
  <LandingPricing />
  {#if OFFER_PUBLISHED}{#await import('../billing/OfferPrices.svelte') then { default: OfferPrices }}<OfferPrices />{/await}{/if}
  <LandingFooter />
</div>
