<script lang="ts">
  import { tPublic as t, publicI18n } from '../../lib/i18n/store.svelte';
  import { applyPageMeta, breadcrumbs, restorePageMeta } from '../../lib/page-meta';
  import LandingPricing from './LandingPricing.svelte';
  import OfferPrices from './OfferPrices.svelte';
  import { OFFER_PUBLISHED } from '../../lib/offer/published';
  import { offerCopy } from '../../lib/offer/i18n';
  import { REPO_URL } from './landing-utils';
  import LandingFooter from './LandingFooter.svelte';
  import './landing.css';

  const copy = $derived(offerCopy[publicI18n.locale] ?? offerCopy.en);
  const HELP: Record<string, string> = { issues: `${REPO_URL}/issues`, repo: REPO_URL };
  const help = $derived(
    t('landing.pricingCommunity').split(/\[([^\]]+)\]/).map((part, i) => {
      const [to, label] = i % 2 ? part.split('|') : [];
      return { text: label ?? part, href: to && HELP[to] };
    }),
  );

  $effect(() => {
    applyPageMeta({
      title: OFFER_PUBLISHED ? copy.metaTitle : t('landing.pricesMetaTitle'),
      description: OFFER_PUBLISHED ? copy.metaDescription : t('landing.pricesMetaDescription'),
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
  {#if OFFER_PUBLISHED}<OfferPrices />{/if}
  <section class="sec sec--ink help" aria-label={t('landing.footProject')}>
    <div class="wrap">
      <p data-testid="help">{#each help as { text, href }}{#if href}<a {href} target="_blank" rel="noreferrer">{text}</a>{:else}{text}{/if}{/each}</p>
    </div>
  </section>
  <LandingFooter />
</div>

<style>
  .landing .help { padding: 0 0 3rem; }
  .help p { margin: 0; border-top: 1px solid var(--hair); padding-top: 1.5rem; max-width: 100%; color: var(--fg-2); line-height: 1.7; }
  .help a { color: var(--accent-text); text-decoration: underline; text-underline-offset: 0.22em; font-weight: 550; }
</style>
